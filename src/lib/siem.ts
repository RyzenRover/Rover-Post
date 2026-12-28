import type {
  CheckpointTag,
  EventType,
  Incident,
  Officer,
  ShiftStatus,
  SiemEvent,
  SiemSeverity,
} from '../types'
import { REQUIRED_SIEM_KEYS } from '../types'
import { eventId, incidentStatusKey, toSiemSeverity } from './format'

export function tagSeverity(tag: CheckpointTag | null): SiemSeverity {
  if (tag === 'Door Propped') return 'high'
  if (tag === 'Anomaly Noted' || tag === 'Lighting Issue') return 'medium'
  return 'low'
}

export function shiftSeverity(status: ShiftStatus): SiemSeverity {
  if (status === 'off_duty') return 'low'
  if (status === 'break') return 'info'
  return 'info'
}

export function buildSiemEvent(input: {
  seq: number
  timestamp: string
  event_type: EventType
  severity: SiemSeverity
  officer: Officer
  zone: string
  status: string
  details: Record<string, unknown>
}): SiemEvent {
  const event: SiemEvent = {
    timestamp: input.timestamp,
    event_id: eventId(input.seq),
    source_system: 'rover_post',
    event_type: input.event_type,
    severity: input.severity,
    officer_id: input.officer.badgeId,
    site: input.officer.site,
    zone: input.zone,
    status: input.status,
    details: input.details,
  }
  assertCompleteEvent(event)
  return event
}

export function assertCompleteEvent(event: SiemEvent): void {
  for (const key of REQUIRED_SIEM_KEYS) {
    if (!(key in event) || event[key] === undefined || event[key] === null) {
      throw new Error(`SIEM event missing required field: ${key}`)
    }
  }
  if (event.source_system !== 'rover_post') {
    throw new Error('source_system must be rover_post')
  }
}

export function eventsToJson(events: SiemEvent[]): string {
  events.forEach(assertCompleteEvent)
  return `${JSON.stringify(events, null, 2)}\n`
}

export function eventsToNdjson(events: SiemEvent[]): string {
  events.forEach(assertCompleteEvent)
  return events.map((event) => JSON.stringify(event)).join('\n') + (events.length ? '\n' : '')
}

export function incidentReportEvent(
  seq: number,
  officer: Officer,
  incident: Incident,
): SiemEvent {
  return buildSiemEvent({
    seq,
    timestamp: incident.createdAt,
    event_type: 'incident_report',
    severity: toSiemSeverity(incident.severity),
    officer,
    zone: incident.zone,
    status: incidentStatusKey(incident.status),
    details: {
      incident_id: incident.id,
      category: incident.category,
      severity: incident.severity,
      narrative: incident.narrative,
      officer_name: officer.name,
      post_id: officer.postId,
    },
  })
}

