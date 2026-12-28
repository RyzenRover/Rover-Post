import type { AppState } from '../types'
import { isSameLocalDay } from './format'

export interface Kpis {
  tourCompletion: number
  openIncidents: number
  highCriticalAlerts: number
  siemEventsToday: number
}

export function computeKpis(state: AppState): Kpis {
  const checked = state.checkpoints.filter((checkpoint) => checkpoint.checkedInAt).length
  const tourCompletion = Math.round((checked / state.checkpoints.length) * 100)
  const openIncidents = state.incidents.filter((incident) => incident.status !== 'Closed').length
  const highCriticalAlerts = state.incidents.filter(
    (incident) =>
      incident.status !== 'Closed' &&
      (incident.severity === 'High' || incident.severity === 'Critical'),
  ).length
  const siemEventsToday = state.events.filter((event) => isSameLocalDay(event.timestamp)).length

  return { tourCompletion, openIncidents, highCriticalAlerts, siemEventsToday }
}
