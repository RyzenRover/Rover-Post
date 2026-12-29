import type { AppState, DemoRole, HashLink, SiemConnectorId, SiemEvent } from '../types'
import { REQUIRED_SIEM_KEYS } from '../types'
import { createSampleBadgeEvents } from './badges'
import { createSeedState } from '../data/seed'

export const STORAGE_KEY = 'rover_post.v1'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCompleteEvent(value: unknown): boolean {
  if (!isRecord(value)) return false
  return REQUIRED_SIEM_KEYS.every((key) => key in value && value[key] !== undefined && value[key] !== null)
}

function isRole(value: unknown): value is DemoRole {
  return value === 'officer' || value === 'supervisor' || value === 'soc'
}

function isConnector(value: unknown): value is SiemConnectorId {
  return value === 'splunk' || value === 'sentinel' || value === 'elastic' || value === 'syslog'
}

function isHashLink(value: unknown): value is HashLink {
  return (
    isRecord(value) &&
    typeof value.event_id === 'string' &&
    typeof value.prev_hash === 'string' &&
    typeof value.event_hash === 'string'
  )
}

function migrate(parsed: Record<string, unknown>): AppState | null {
  if (!Array.isArray(parsed.events) || !parsed.events.every(isCompleteEvent)) return null
  const seed = createSeedState()
  const events = parsed.events as SiemEvent[]

  if (parsed.version === 2) {
    return {
      ...seed,
      ...(parsed as unknown as AppState),
      version: 2,
      events,
      badgeEvents: Array.isArray(parsed.badgeEvents) ? (parsed.badgeEvents as AppState['badgeEvents']) : seed.badgeEvents,
      hashChain: Array.isArray(parsed.hashChain) && parsed.hashChain.every(isHashLink) ? parsed.hashChain : [],
      tamperLocked: parsed.tamperLocked === true,
      role: isRole(parsed.role) ? parsed.role : 'soc',
      connector: isConnector(parsed.connector) ? parsed.connector : 'splunk',
      knownSignals: Array.isArray(parsed.knownSignals)
        ? (parsed.knownSignals as AppState['knownSignals'])
        : seed.knownSignals,
      signalSweeps: Array.isArray(parsed.signalSweeps)
        ? (parsed.signalSweeps as AppState['signalSweeps'])
        : seed.signalSweeps,
    }
  }

  if (parsed.version === 1) {
    return {
      ...seed,
      officer: (parsed.officer as AppState['officer']) ?? seed.officer,
      shiftStatus: (parsed.shiftStatus as AppState['shiftStatus']) ?? seed.shiftStatus,
      shiftLog: Array.isArray(parsed.shiftLog) ? (parsed.shiftLog as AppState['shiftLog']) : seed.shiftLog,
      checkpoints: Array.isArray(parsed.checkpoints)
        ? (parsed.checkpoints as AppState['checkpoints'])
        : seed.checkpoints,
      incidents: Array.isArray(parsed.incidents) ? (parsed.incidents as AppState['incidents']) : seed.incidents,
      events,
      nextIncidentSeq: typeof parsed.nextIncidentSeq === 'number' ? parsed.nextIncidentSeq : seed.nextIncidentSeq,
      nextEventSeq: typeof parsed.nextEventSeq === 'number' ? parsed.nextEventSeq : seed.nextEventSeq,
      tourNumber: typeof parsed.tourNumber === 'number' ? parsed.tourNumber : seed.tourNumber,
      badgeEvents: createSampleBadgeEvents(),
      hashChain: [],
      tamperLocked: false,
      role: 'soc',
      connector: 'splunk',
    }
  }

  return null
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createSeedState()
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return createSeedState()
    return migrate(parsed) ?? createSeedState()
  } catch {
    return createSeedState()
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

export function clearState(): void {
  localStorage.removeItem(STORAGE_KEY)
}

export function tamperStoredRecord(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return false
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || !Array.isArray(parsed.events) || parsed.events.length === 0) return false
    const events = parsed.events as SiemEvent[]
    const target = events[0]
    if (!target) return false
    events[0] = {
      ...target,
      details: {
        ...target.details,
        tamper_demo: 'stored record edited without updating the hash chain',
      },
    }
    parsed.events = events
    parsed.tamperLocked = true
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed))
    return true
  } catch {
    return false
  }
}
