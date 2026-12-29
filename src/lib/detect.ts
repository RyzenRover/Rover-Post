import type {
  AppState,
  DetectionAlert,
  DetectionRule,
  Incident,
  SiemEvent,
} from '../types'

export const DETECTION_RULES: DetectionRule[] = [
  {
    id: 'RP-DET-001',
    name: 'Missed or late patrol checkpoint',
    severity: 'high',
    summary:
      'Raises when a pending checkpoint is overdue after the previous stop, or when the tour has gone too long without the next scan.',
    logic:
      'IF a checkpoint is still pending AND the previous stop (or clock-in) was more than 20 minutes ago THEN alert late. IF more than 40 minutes ago THEN alert missed. Severity is high for missed and medium for late.',
  },
  {
    id: 'RP-DET-002',
    name: 'Checkpoints scanned too fast',
    severity: 'medium',
    summary:
      'Raises when two consecutive checkpoint check-ins are closer together than a walking patrol can realistically complete.',
    logic:
      'IF two checkpoint_checkin events on the same tour occur less than 45 seconds apart THEN alert. Unrealistic scan speed can mean a copied tag, a skipped walk, or a stuck reader.',
  },
  {
    id: 'RP-DET-003',
    name: 'Door or forced-entry after badge-reader fault',
    severity: 'critical',
    summary:
      'Raises when a door, forced-entry, or held-open event follows a badge-reader fault in the same zone within 15 minutes.',
    logic:
      'IF a badge reader_status is fault OR an Access Control incident mentions a reader fault AND a Forced Entry incident, Alarm Trigger, forced badge result, or Door Propped tag follows in the same zone within 15 minutes THEN alert critical.',
  },
  {
    id: 'RP-DET-004',
    name: 'Unknown persistent transmitter near sensitive area',
    severity: 'high',
    summary:
      'Raises when a signal sweep finds an unknown Bluetooth Low Energy, Wi-Fi, cellular, or radio frequency transmitter near a sensitive area and the same hashed identifier persists or appears at more than one checkpoint.',
    logic:
      'IF a signal_sweep at Server Room Door flags a transmitter that is not in the known-signal baseline AND the same category and hashed identifier were seen in an earlier sweep or at another checkpoint THEN alert high.',
  },
]

const LATE_MS = 20 * 60_000
const MISSED_MS = 40 * 60_000
const FAST_SCAN_MS = 45_000
const CORRELATION_MS = 15 * 60_000

function parseTime(iso: string): number {
  const value = Date.parse(iso)
  return Number.isNaN(value) ? 0 : value
}

function mentionsReaderFault(text: string): boolean {
  const needle = text.toLowerCase()
  return needle.includes('reader') && (needle.includes('fault') || needle.includes('timed out') || needle.includes('timeout') || needle.includes('delayed'))
}

function isDoorOrForced(incident: Incident): boolean {
  if (incident.category === 'Forced Entry' || incident.category === 'Alarm Trigger') return true
  const text = `${incident.category} ${incident.narrative}`.toLowerCase()
  return text.includes('forced') || text.includes('door ajar') || text.includes('held open') || text.includes('propped')
}

export function runDetectionRules(state: AppState, now = Date.now()): DetectionAlert[] {
  return [
    ...lateCheckpointAlerts(state, now),
    ...fastScanAlerts(state.events),
    ...readerFaultCorrelationAlerts(state, now),
    ...persistentSignalAlerts(state),
  ].sort((left, right) => parseTime(right.timestamp) - parseTime(left.timestamp))
}

function lateCheckpointAlerts(state: AppState, now: number): DetectionAlert[] {
  const alerts: DetectionAlert[] = []
  const ordered = [...state.checkpoints].sort((left, right) => left.order - right.order)
  const clockIn = [...state.shiftLog].reverse().find((entry) => entry.action === 'clock_in')
  let previousTime = clockIn ? parseTime(clockIn.timestamp) : now
  let previousLabel = 'clock-in'

  for (const checkpoint of ordered) {
    if (checkpoint.checkedInAt) {
      previousTime = parseTime(checkpoint.checkedInAt)
      previousLabel = checkpoint.name
      continue
    }
    const elapsed = now - previousTime
    if (elapsed < LATE_MS) break
    const missed = elapsed >= MISSED_MS
    alerts.push({
      id: `ALT-${checkpoint.id}-${missed ? 'missed' : 'late'}`,
      ruleId: 'RP-DET-001',
      ruleName: 'Missed or late patrol checkpoint',
      severity: missed ? 'high' : 'medium',
      title: missed ? `Missed checkpoint: ${checkpoint.name}` : `Late checkpoint: ${checkpoint.name}`,
      detail: `${checkpoint.name} is still pending ${Math.round(elapsed / 60_000)} minutes after ${previousLabel}.`,
      timestamp: new Date(previousTime + (missed ? MISSED_MS : LATE_MS)).toISOString(),
      zone: checkpoint.zone,
      relatedEventIds: checkpoint.eventId ? [checkpoint.eventId] : [],
      relatedEvents: checkpoint.eventId
        ? [`${checkpoint.eventId} · ${checkpoint.name} still pending`]
        : [`${checkpoint.name} still pending`],
    })
    break
  }
  return alerts
}

function fastScanAlerts(events: SiemEvent[]): DetectionAlert[] {
  const scans = events
    .filter((event) => event.event_type === 'checkpoint_checkin')
    .slice()
    .sort((left, right) => parseTime(left.timestamp) - parseTime(right.timestamp))
  const alerts: DetectionAlert[] = []
  for (let index = 1; index < scans.length; index += 1) {
    const previous = scans[index - 1]
    const current = scans[index]
    if (!previous || !current) continue
    const delta = parseTime(current.timestamp) - parseTime(previous.timestamp)
    if (delta < 0 || delta >= FAST_SCAN_MS) continue
    alerts.push({
      id: `ALT-fast-${previous.event_id}-${current.event_id}`,
      ruleId: 'RP-DET-002',
      ruleName: 'Checkpoints scanned too fast',
      severity: 'medium',
      title: 'Unrealistic checkpoint scan speed',
      detail: `${String(previous.details.checkpoint_name ?? previous.zone)} and ${String(current.details.checkpoint_name ?? current.zone)} were scanned ${Math.round(delta / 1000)} seconds apart.`,
      timestamp: current.timestamp,
      zone: current.zone,
      relatedEventIds: [previous.event_id, current.event_id],
      relatedEvents: [
        `${previous.event_id} · ${String(previous.details.checkpoint_name ?? previous.zone)}`,
        `${current.event_id} · ${String(current.details.checkpoint_name ?? current.zone)}`,
      ],
    })
  }
  return alerts
}

interface CorrelationMark {
  timestamp: number
  zone: string
  sourceId: string
  label: string
}

function readerFaultCorrelationAlerts(state: AppState, now: number): DetectionAlert[] {
  const faults: CorrelationMark[] = []

  for (const badge of state.badgeEvents) {
    if (
      (badge.reader_status === 'fault' || badge.reader_status === 'offline') &&
      badge.result !== 'forced' &&
      badge.result !== 'held_open'
    ) {
      faults.push({
        timestamp: parseTime(badge.timestamp),
        zone: badge.zone,
        sourceId: badge.id,
        label: `badge reader ${badge.reader_status} at ${badge.door}`,
      })
    }
  }

  for (const incident of state.incidents) {
    if (incident.category === 'Access Control' && mentionsReaderFault(incident.narrative)) {
      faults.push({
        timestamp: parseTime(incident.createdAt),
        zone: incident.zone,
        sourceId: incident.eventId,
        label: `reader-fault incident ${incident.id}`,
      })
    }
  }

  for (const event of state.events) {
    if (event.event_type !== 'checkpoint_checkin') continue
    const note = String(event.details.note ?? '')
    if (mentionsReaderFault(note)) {
      faults.push({
        timestamp: parseTime(event.timestamp),
        zone: event.zone,
        sourceId: event.event_id,
        label: `checkpoint note at ${event.zone}`,
      })
    }
  }

  const followOns: CorrelationMark[] = []

  for (const incident of state.incidents) {
    if (!isDoorOrForced(incident)) continue
    followOns.push({
      timestamp: parseTime(incident.createdAt),
      zone: incident.zone,
      sourceId: incident.eventId,
      label: `${incident.category} incident ${incident.id}`,
    })
  }

  for (const badge of state.badgeEvents) {
    if (badge.result === 'forced' || badge.result === 'held_open') {
      followOns.push({
        timestamp: parseTime(badge.timestamp),
        zone: badge.zone,
        sourceId: badge.id,
        label: `badge ${badge.result} at ${badge.door}`,
      })
    }
  }

  for (const checkpoint of state.checkpoints) {
    if (checkpoint.tag === 'Door Propped' && checkpoint.checkedInAt) {
      followOns.push({
        timestamp: parseTime(checkpoint.checkedInAt),
        zone: checkpoint.zone,
        sourceId: checkpoint.eventId ?? checkpoint.id,
        label: `Door Propped tag at ${checkpoint.name}`,
      })
    }
  }

  const grouped = new Map<
    string,
    { faults: CorrelationMark[]; follows: CorrelationMark[] }
  >()

  for (const fault of faults) {
    for (const follow of followOns) {
      if (follow.zone !== fault.zone) continue
      const delta = follow.timestamp - fault.timestamp
      if (delta < 0 || delta > CORRELATION_MS) continue
      const current = grouped.get(fault.zone) ?? { faults: [], follows: [] }
      if (!current.faults.some((item) => item.sourceId === fault.sourceId)) {
        current.faults.push(fault)
      }
      if (!current.follows.some((item) => item.sourceId === follow.sourceId)) {
        current.follows.push(follow)
      }
      grouped.set(fault.zone, current)
    }
  }

  return [...grouped.entries()].map(([zone, group]) => {
    const orderedFaults = group.faults.slice().sort((left, right) => left.timestamp - right.timestamp)
    const orderedFollows = group.follows.slice().sort((left, right) => left.timestamp - right.timestamp)
    const firstFault = orderedFaults[0]
    const firstFollow = orderedFollows[0]
    const delta = (firstFollow?.timestamp ?? now) - (firstFault?.timestamp ?? now)
    const related = [...orderedFaults, ...orderedFollows]
      .filter(
        (item, index, list) => list.findIndex((other) => other.sourceId === item.sourceId) === index,
      )
      .sort((left, right) => left.timestamp - right.timestamp)
    const minutes = Math.max(1, Math.round(delta / 60_000))
    return {
      id: `ALT-corr-${zone.replaceAll(' ', '-')}`,
      ruleId: 'RP-DET-003',
      ruleName: 'Door or forced-entry after badge-reader fault',
      severity: 'critical' as const,
      title: `Door event after reader fault at ${zone}`,
      detail: `A badge-reader fault at ${zone} was followed ${minutes} minute${minutes === 1 ? '' : 's'} later by a door or forced-entry event. Related events: ${related.map((item) => item.label).join('; ')}.`,
      timestamp: new Date(firstFollow?.timestamp || now).toISOString(),
      zone,
      relatedEventIds: related.map((item) => item.sourceId),
      relatedEvents: related.map((item) => `${item.sourceId} · ${item.label}`),
    }
  })
}

function persistentSignalAlerts(state: AppState): DetectionAlert[] {
  const matches: Array<{
    category: string
    name: string
    hashedId: string
    score: number
    reasons: string[]
    sweepEventId: string
    sweepLabel: string
    timestamp: string
    zone: string
    checkpointName: string
    related: string[]
  }> = []
  const seen = new Set<string>()
  for (const sweep of state.signalSweeps) {
    if (sweep.zone !== 'Server Room Door') continue
    for (const device of sweep.devices) {
      if (!device.flagged || device.known) continue
      const key = `${device.category}:${device.hashedId}`
      if (seen.has(key)) continue
      const earlier = state.signalSweeps.filter(
        (item) =>
          item.id !== sweep.id &&
          item.devices.some(
            (other) => other.hashedId === device.hashedId && other.category === device.category,
          ),
      )
      const persistent = earlier.some((item) => item.checkpointId === sweep.checkpointId)
      const elsewhere = earlier.some((item) => item.checkpointId !== sweep.checkpointId)
      if (!persistent && !elsewhere) continue
      seen.add(key)
      matches.push({
        category: device.category,
        name: device.name,
        hashedId: device.hashedId,
        score: device.suspicionScore,
        reasons: device.reasons,
        sweepEventId: sweep.eventId,
        sweepLabel: `${sweep.eventId} · ${sweep.mode} sweep at ${sweep.checkpointName}`,
        timestamp: sweep.timestamp,
        zone: sweep.zone,
        checkpointName: sweep.checkpointName,
        related: earlier.map((item) => `${item.eventId} · ${item.mode} sweep at ${item.checkpointName}`),
      })
    }
  }
  if (matches.length === 0) return []
  const first = matches[0]
  if (!first) return []
  return [
    {
      id: 'ALT-signal-Server-Room-Door',
      ruleId: 'RP-DET-004',
      ruleName: 'Unknown persistent transmitter near sensitive area',
      severity: 'high',
      title: `Unknown persistent transmitter near ${first.zone}`,
      detail: `${matches.length} unknown transmitter${matches.length === 1 ? '' : 's'} persisted near ${first.checkpointName}: ${matches.map((item) => `${item.category} ${item.name} (${item.hashedId})`).join('; ')}.`,
      timestamp: first.timestamp,
      zone: first.zone,
      relatedEventIds: [...new Set(matches.flatMap((item) => [item.sweepEventId]))],
      relatedEvents: [
        ...matches.map(
          (item) => `${item.category} · ${item.name} · ${item.hashedId} · score ${item.score}`,
        ),
        first.sweepLabel,
        ...first.related,
      ],
    },
  ]
}
