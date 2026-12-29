import type { DemoRole, TabId } from '../types'

export const ROLE_TABS: Record<DemoRole, TabId[]> = {
  officer: ['patrol', 'incidents'],
  supervisor: ['patrol', 'incidents', 'timeline', 'detect'],
  soc: ['patrol', 'incidents', 'timeline', 'detect', 'siem'],
}

export const TAB_LABELS: Record<TabId, string> = {
  patrol: 'Patrol',
  incidents: 'Incidents',
  timeline: 'Timeline',
  detect: 'Detect',
  siem: 'SIEM',
}

export const MOBILE_TAB_LABELS: Record<TabId, string> = {
  patrol: 'Patrol',
  incidents: 'Incidents',
  timeline: 'Timeline',
  detect: 'Detect',
  siem: 'SIEM',
}

export function roleCanSee(role: DemoRole, tab: TabId): boolean {
  return ROLE_TABS[role].includes(tab)
}

export function defaultTabForRole(role: DemoRole): TabId {
  return ROLE_TABS[role][0] ?? 'patrol'
}

export function roleBlurb(role: DemoRole): string {
  if (role === 'officer') {
    return 'Officer view shows patrol check-ins and incident filing. Detection, timeline, and Security Information and Event Management (SIEM) tools stay with supervision and the Security Operations Center.'
  }
  if (role === 'supervisor') {
    return 'Supervisor view adds the correlated timeline and detection alerts so a shift lead can review patrol gaps and access-control events.'
  }
  return 'Security Operations Center analyst view shows every demo surface, including SIEM connectors, Open Cybersecurity Schema Framework (OCSF) mapping, hash-chain integrity, and webhook previews.'
}
