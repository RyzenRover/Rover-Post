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
    })
  }
  return alerts
}

interface FaultMark {
  timestamp: number
  zone: string
  sourceId: string
  label: string
}

function readerFaultCorrelationAlerts(state: AppState, now: number): DetectionAlert[] {
  const faults: FaultMark[] = []

  for (const badge of state.badgeEvents) {
    if (badge.reader_status === 'fault' || badge.reader_status === 'offline') {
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

  const followOns: Array<{ timestamp: number; zone: string; sourceId: string; label: string }> = []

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

  const bestByZone = new Map<
    string,
    { fault: FaultMark; follow: (typeof followOns)[number]; delta: number; related: Set<string> }
  >()

  for (const fault of faults) {
    for (const follow of followOns) {
      if (follow.zone !== fault.zone) continue
      const delta = follow.timestamp - fault.timestamp
      if (delta < 0 || delta > CORRELATION_MS) continue
      const current = bestByZone.get(fault.zone)
      if (!current) {
        bestByZone.set(fault.zone, {
          fault,
          follow,
          delta,
          related: new Set([fault.sourceId, follow.sourceId]),
        })
        continue
      }
      current.related.add(fault.sourceId)
      current.related.add(follow.sourceId)
      if (delta < current.delta) {
        current.fault = fault
        current.follow = follow
        current.delta = delta
      }
    }
  }

  return [...bestByZone.values()].map(({ fault, follow, delta, related }) => ({
    id: `ALT-corr-${fault.zone.replaceAll(' ', '-')}`,
    ruleId: 'RP-DET-003',
    ruleName: 'Door or forced-entry after badge-reader fault',
    severity: 'critical' as const,
    title: `Door event after reader fault at ${fault.zone}`,
    detail: `${follow.label} occurred ${Math.max(1, Math.round(delta / 60_000))} minutes after ${fault.label}. ${related.size} related signals in this zone.`,
    timestamp: new Date(follow.timestamp || now).toISOString(),
    zone: fault.zone,
    relatedEventIds: [...related],
  }))
}
