import type { AppState, DetectionAlert } from '../types'
import { isSameLocalDay } from './format'

export interface Kpis {
  tourCompletion: number
  openIncidents: number
  highCriticalAlerts: number
  siemEventsToday: number
}

export function computeKpis(state: AppState, alerts: DetectionAlert[] = []): Kpis {
  const checked = state.checkpoints.filter((checkpoint) => checkpoint.checkedInAt).length
  const tourCompletion = Math.round((checked / state.checkpoints.length) * 100)
  const openIncidents = state.incidents.filter((incident) => incident.status !== 'Closed').length
  const incidentAlerts = state.incidents.filter(
    (incident) =>
      incident.status !== 'Closed' &&
      (incident.severity === 'High' || incident.severity === 'Critical'),
  ).length
  const detectionAlerts = alerts.filter(
    (alert) => alert.severity === 'high' || alert.severity === 'critical',
  ).length
  const highCriticalAlerts = incidentAlerts + detectionAlerts
  const siemEventsToday = state.events.filter((event) => isSameLocalDay(event.timestamp)).length

  return { tourCompletion, openIncidents, highCriticalAlerts, siemEventsToday }
}
