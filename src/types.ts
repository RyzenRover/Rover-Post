export type ShiftStatus = 'active' | 'break' | 'off_duty'

export type CheckpointTag =
  | 'All Clear'
  | 'Anomaly Noted'
  | 'Door Propped'
  | 'Lighting Issue'

export type IncidentCategory =
  | 'Access Control'
  | 'Forced Entry'
  | 'Trespassing'
  | 'Safety Hazard'
  | 'Maintenance'
  | 'Alarm Trigger'
  | 'Medical'
  | 'Surveillance Device'

export type Severity = 'Low' | 'Medium' | 'High' | 'Critical'

export type IncidentStatus = 'Open' | 'Acknowledged' | 'Closed'

export type SiemSeverity = 'info' | 'low' | 'medium' | 'high' | 'critical'

export type EventType =
  | 'shift_toggle'
  | 'checkpoint_checkin'
  | 'incident_report'
  | 'incident_status'
  | 'ble_sweep'
  | 'signal_sweep'

export type TabId = 'patrol' | 'incidents' | 'timeline' | 'detect' | 'siem'

export type DemoRole = 'officer' | 'supervisor' | 'soc'

export type SiemConnectorId = 'splunk' | 'sentinel' | 'elastic' | 'syslog'

export type BadgeResult = 'granted' | 'denied' | 'forced' | 'held_open'

export type ReaderStatus = 'ok' | 'fault' | 'offline'

export type SweepMode = 'simulated' | 'web_bluetooth' | 'imported'

export type SignalCategory = 'ble' | 'wifi' | 'cellular' | 'rf'

export type BleProximity = 'near' | 'medium' | 'far'

export interface KnownSignal {
  checkpointId: string
  category: SignalCategory
  name: string
  hashedId: string
  note: string
}

export interface SignalObservation {
  category: SignalCategory
  name: string
  hashedId: string
  rssi: number
  proximity: BleProximity
  band: string
  advertised: string
  manufacturer: string
  mode: SweepMode
  suspicionScore: number
  reasons: string[]
  flagged: boolean
  known: boolean
}

export interface SignalSweep {
  id: string
  checkpointId: string
  checkpointName: string
  zone: string
  timestamp: string
  mode: SweepMode
  modeNote: string
  devices: SignalObservation[]
  eventId: string
  incidentId: string | null
}

export type KnownBleDevice = KnownSignal
export type BleObservation = SignalObservation
export type BleSweep = SignalSweep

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

export interface HashLink {
  event_id: string
  prev_hash: string
  event_hash: string
}

export interface BadgeEvent {
  id: string
  timestamp: string
  badge_id: string
  holder: string
  door: string
  zone: string
  result: BadgeResult
  reader_status: ReaderStatus
}

export interface DetectionRule {
  id: string
  name: string
  severity: SiemSeverity
  summary: string
  logic: string
}

export interface DetectionAlert {
  id: string
  ruleId: string
  ruleName: string
  severity: SiemSeverity
  title: string
  detail: string
  timestamp: string
  zone: string
  relatedEventIds: string[]
  relatedEvents: string[]
}

export interface IntegrityReport {
  ok: boolean
  checkedAt: string
  eventCount: number
  firstBrokenEventId: string | null
  message: string
}

export interface AppState {
  version: 2
  officer: Officer
  shiftStatus: ShiftStatus
  shiftLog: ShiftLogEntry[]
  checkpoints: Checkpoint[]
  incidents: Incident[]
  events: SiemEvent[]
  nextIncidentSeq: number
  nextEventSeq: number
  tourNumber: number
  badgeEvents: BadgeEvent[]
  hashChain: HashLink[]
  tamperLocked: boolean
  role: DemoRole
  connector: SiemConnectorId
  knownSignals: KnownSignal[]
  signalSweeps: SignalSweep[]
}

export const CHECKPOINT_TAGS: CheckpointTag[] = [
  'All Clear',
  'Anomaly Noted',
  'Door Propped',
  'Lighting Issue',
]

export const INCIDENT_CATEGORIES: IncidentCategory[] = [
  'Access Control',
  'Forced Entry',
  'Trespassing',
  'Safety Hazard',
  'Maintenance',
  'Alarm Trigger',
  'Medical',
  'Surveillance Device',
]

export const SEVERITIES: Severity[] = ['Low', 'Medium', 'High', 'Critical']

export const INCIDENT_STATUSES: IncidentStatus[] = ['Open', 'Acknowledged', 'Closed']

export const EVENT_TYPES: EventType[] = [
  'shift_toggle',
  'checkpoint_checkin',
  'incident_report',
  'incident_status',
  'ble_sweep',
  'signal_sweep',
]

export const SIGNAL_CATEGORIES: Array<{ id: SignalCategory; label: string }> = [
  { id: 'ble', label: 'Bluetooth Low Energy (BLE)' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'cellular', label: 'Cellular' },
  { id: 'rf', label: 'Radio frequency (RF)' },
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

export const DEMO_ROLES: Array<{ id: DemoRole; label: string }> = [
  { id: 'officer', label: 'Officer' },
  { id: 'supervisor', label: 'Supervisor' },
  { id: 'soc', label: 'Security Operations Center analyst' },
]

export const SIEM_CONNECTORS: Array<{ id: SiemConnectorId; label: string }> = [
  { id: 'splunk', label: 'Splunk HTTP Event Collector' },
  { id: 'sentinel', label: 'Microsoft Sentinel (Log Analytics)' },
  { id: 'elastic', label: 'Elastic' },
  { id: 'syslog', label: 'Syslog in Common Event Format' },
]

export const GENESIS_HASH = '0'.repeat(64)
