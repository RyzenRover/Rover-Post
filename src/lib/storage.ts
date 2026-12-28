import type { AppState, SiemEvent } from '../types'
import { REQUIRED_SIEM_KEYS } from '../types'
import { SAMPLE_OFFICER, createSeedState } from '../data/seed'

export const STORAGE_KEY = 'rover_post.v1'
const LEGACY_OFFICER_NAME = 'Mara Ellison'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCompleteEvent(value: unknown): boolean {
  if (!isRecord(value)) return false
  return REQUIRED_SIEM_KEYS.every((key) => key in value && value[key] !== undefined && value[key] !== null)
}

function renameOfficer(state: AppState): AppState {
  if (state.officer.name !== LEGACY_OFFICER_NAME) return state
  return {
    ...state,
    officer: { ...state.officer, name: SAMPLE_OFFICER.name },
    events: state.events.map((event) => renameEventOfficer(event)),
  }
}

function renameEventOfficer(event: SiemEvent): SiemEvent {
  if (event.details.officer_name !== LEGACY_OFFICER_NAME) return event
  return {
    ...event,
    details: {
      ...event.details,
      officer_name: SAMPLE_OFFICER.name,
    },
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return createSeedState()
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || parsed.version !== 1) return createSeedState()
    if (!Array.isArray(parsed.events) || !parsed.events.every(isCompleteEvent)) {
      return createSeedState()
    }
    return renameOfficer(parsed as unknown as AppState)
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
