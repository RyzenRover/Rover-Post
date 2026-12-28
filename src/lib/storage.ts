import type { AppState } from '../types'
import { REQUIRED_SIEM_KEYS } from '../types'
import { createSeedState } from '../data/seed'

export const STORAGE_KEY = 'rover_post.v1'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCompleteEvent(value: unknown): boolean {
  if (!isRecord(value)) return false
  return REQUIRED_SIEM_KEYS.every((key) => key in value && value[key] !== undefined && value[key] !== null)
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
    return parsed as unknown as AppState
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
