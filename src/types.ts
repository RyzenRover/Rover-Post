export type ShiftStatus = 'active' | 'break' | 'off_duty'

export type CheckpointTag =
  | 'All Clear'
  | 'Anomaly Noted'
  | 'Door Propped'
  | 'Lighting Issue'

export type IncidentCategory =
  | 'Access Control'
  | 'Trespassing'
  | 'Safety Hazard'
  | 'Maintenance'
  | 'Alarm Trigger'
  | 'Medical'

export type Severity = 'Low' | 'Medium' | 'High' | 'Critical'

export type IncidentStatus = 'Open' | 'Acknowledged' | 'Closed'

export type SiemSeverity = 'info' | 'low' | 'medium' | 'high' | 'critical'

export type EventType =
  | 'shift_toggle'
  | 'checkpoint_checkin'
  | 'incident_report'
  | 'incident_status'

export type TabId = 'patrol' | 'incidents' | 'siem'

export interface Officer {
  name: string
  badgeId: string
  postId: string
  site: string
}

export interface ShiftLogEntry {
  id: string
  timestamp: string
  previousStatus: ShiftStatus
  newStatus: ShiftStatus
  action: 'clock_in' | 'clock_out' | 'break_start' | 'break_end' | 'status_change'
}

export interface Checkpoint {
  id: string
  name: string
  zone: string
  order: number
  checkedInAt: string | null
  tag: CheckpointTag | null
  note: string
  eventId: string | null
}

export interface Incident {
  id: string
  createdAt: string
  category: IncidentCategory
  severity: Severity
  zone: string
  narrative: string
  status: IncidentStatus
  officerId: string
  eventId: string
}

export interface SiemEvent {
  timestamp: string
  event_id: string
  source_system: 'rover_post'
  event_type: EventType
  severity: SiemSeverity
  officer_id: string
  site: string
  zone: string
  status: string
  details: Record<string, unknown>
}

export interface AppState {
  version: 1
  officer: Officer
  shiftStatus: ShiftStatus
  shiftLog: ShiftLogEntry[]
  checkpoints: Checkpoint[]
  incidents: Incident[]
  events: SiemEvent[]
  nextIncidentSeq: number
  nextEventSeq: number
  tourNumber: number
}

export const CHECKPOINT_TAGS: CheckpointTag[] = [
  'All Clear',
  'Anomaly Noted',
  'Door Propped',
  'Lighting Issue',
]

export const INCIDENT_CATEGORIES: IncidentCategory[] = [
  'Access Control',
  'Trespassing',
  'Safety Hazard',
  'Maintenance',
  'Alarm Trigger',
  'Medical',
]

export const SEVERITIES: Severity[] = ['Low', 'Medium', 'High', 'Critical']

export const INCIDENT_STATUSES: IncidentStatus[] = ['Open', 'Acknowledged', 'Closed']

export const EVENT_TYPES: EventType[] = [
  'shift_toggle',
  'checkpoint_checkin',
  'incident_report',
  'incident_status',
]

export const SIEM_SEVERITIES: SiemSeverity[] = [
  'info',
  'low',
  'medium',
  'high',
  'critical',
]

export const ZONES = [
  'Main Lobby',
  'Server Room Door',
  'Loading Dock',
  'Perimeter Gate',
  'Parking Deck',
  'East Stairwell',
  'Visitor Vestibule',
  'Post Desk',
] as const

export const REQUIRED_SIEM_KEYS = [
  'timestamp',
  'event_id',
  'source_system',
  'event_type',
  'severity',
  'officer_id',
  'site',
  'zone',
  'status',
  'details',
] as const
