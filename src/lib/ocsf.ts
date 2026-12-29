import type { BadgeEvent, DetectionAlert, SiemEvent, SiemSeverity } from '../types'

const OCSF_VERSION = '1.3.0'

const SEVERITY_ID: Record<SiemSeverity, number> = {
  info: 1,
  low: 2,
  medium: 3,
  high: 4,
  critical: 5,
}

const SEVERITY_NAME: Record<SiemSeverity, string> = {
  info: 'Informational',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
}

export interface OcsfRecord {
  metadata: {
    version: string
    product: { name: string; vendor_name: string; feature: { name: string } }
    log_name: string
    uid: string
  }
  class_uid: number
  class_name: string
  category_uid: number
  category_name: string
  activity_id: number
  activity_name: string
  type_uid: number
  type_name: string
  severity_id: number
  severity: string
  time: number
  message: string
  status: string
  actor: { user: { uid: string; name?: string } }
  device?: { name: string; type: string }
  location?: { desc: string; name: string }
  finding_info?: { uid: string; title: string; desc: string }
  unmapped: Record<string, unknown>
}

function epochMs(iso: string): number {
  const value = Date.parse(iso)
  return Number.isNaN(value) ? 0 : value
}

function officerName(event: SiemEvent): string | undefined {
  const name = event.details.officer_name
  return typeof name === 'string' ? name : undefined
}

export function eventToOcsf(event: SiemEvent): OcsfRecord {
  const mapping = classForEvent(event)
  return {
    metadata: {
      version: OCSF_VERSION,
      product: {
        name: 'Rover Post',
        vendor_name: 'Rover Post',
        feature: { name: 'Guard tour and incident reporting' },
      },
      log_name: 'rover_post',
      uid: event.event_id,
    },
    class_uid: mapping.class_uid,
    class_name: mapping.class_name,
    category_uid: mapping.category_uid,
    category_name: mapping.category_name,
    activity_id: mapping.activity_id,
    activity_name: mapping.activity_name,
    type_uid: mapping.class_uid * 100 + mapping.activity_id,
    type_name: `${mapping.class_name}: ${mapping.activity_name}`,
    severity_id: SEVERITY_ID[event.severity],
    severity: SEVERITY_NAME[event.severity],
    time: epochMs(event.timestamp),
    message: mapping.message,
    status: event.status,
    actor: {
      user: {
        uid: event.officer_id,
        name: officerName(event),
      },
    },
    device: {
      name: event.site,
      type: 'Physical security post',
    },
    location: {
      desc: event.zone,
      name: event.site,
    },
    finding_info: mapping.finding,
    unmapped: {
      source_system: event.source_system,
      event_type: event.event_type,
      zone: event.zone,
      details: event.details,
    },
  }
}

function classForEvent(event: SiemEvent): {
  class_uid: number
  class_name: string
  category_uid: number
  category_name: string
  activity_id: number
  activity_name: string
  message: string
  finding?: { uid: string; title: string; desc: string }
} {
  if (event.event_type === 'checkpoint_checkin') {
    const checkpoint = String(event.details.checkpoint_name ?? event.zone)
    return {
      class_uid: 3002,
      class_name: 'Authentication',
      category_uid: 3,
      category_name: 'Identity & Access Management',
      activity_id: 1,
      activity_name: 'Logon',
      message: `Officer ${event.officer_id} checked in at ${checkpoint}`,
    }
  }

  if (event.event_type === 'shift_toggle') {
    return {
      class_uid: 3002,
      class_name: 'Authentication',
      category_uid: 3,
      category_name: 'Identity & Access Management',
      activity_id: event.status === 'off_duty' ? 2 : 1,
      activity_name: event.status === 'off_duty' ? 'Logoff' : 'Logon',
      message: `Shift status changed to ${event.status}`,
    }
  }

  if (event.event_type === 'ble_sweep' || event.event_type === 'signal_sweep') {
    const flagged = Number(event.details.flagged_count ?? 0)
    const checkpoint = String(event.details.checkpoint_name ?? event.zone)
    if (flagged > 0) {
      return {
        class_uid: 2004,
        class_name: 'Detection Finding',
        category_uid: 2,
        category_name: 'Findings',
        activity_id: 1,
        activity_name: 'Create',
        message: `Signal sweep at ${checkpoint} flagged ${flagged} transmitter${flagged === 1 ? '' : 's'}`,
        finding: {
          uid: String(event.details.sweep_id ?? event.event_id),
          title: `Signal sweep at ${checkpoint}`,
          desc: String(event.details.mode_note ?? 'Signal sweep'),
        },
      }
    }
    return {
      class_uid: 5001,
      class_name: 'Device Inventory Info',
      category_uid: 5,
      category_name: 'Discovery',
      activity_id: 1,
      activity_name: 'Log',
      message: `Signal sweep at ${checkpoint} found no unexpected transmitters`,
    }
  }

  if (event.event_type === 'incident_status') {
    const incidentId = String(event.details.incident_id ?? event.event_id)
    return {
      class_uid: 2005,
      class_name: 'Incident Finding',
      category_uid: 2,
      category_name: 'Findings',
      activity_id: 2,
      activity_name: 'Update',
      message: `Incident ${incidentId} status is ${event.status}`,
      finding: {
        uid: incidentId,
        title: `Incident ${incidentId}`,
        desc: `Status changed to ${event.status}`,
      },
    }
  }

  const incidentId = String(event.details.incident_id ?? event.event_id)
  const narrative = String(event.details.narrative ?? 'Incident reported')
  return {
    class_uid: 2004,
    class_name: 'Detection Finding',
    category_uid: 2,
    category_name: 'Findings',
    activity_id: 1,
    activity_name: 'Create',
    message: narrative,
    finding: {
      uid: incidentId,
      title: String(event.details.category ?? 'Incident'),
      desc: narrative,
    },
  }
}

export function badgeToOcsf(badge: BadgeEvent): OcsfRecord {
  const failed = badge.result !== 'granted' || badge.reader_status !== 'ok'
  return {
    metadata: {
      version: OCSF_VERSION,
      product: {
        name: 'Rover Post',
        vendor_name: 'Rover Post',
        feature: { name: 'Access-control correlation' },
      },
      log_name: 'rover_post_badge',
      uid: badge.id,
    },
    class_uid: 3002,
    class_name: 'Authentication',
    category_uid: 3,
    category_name: 'Identity & Access Management',
    activity_id: 1,
    activity_name: 'Logon',
    type_uid: 300201,
    type_name: 'Authentication: Logon',
    severity_id: failed ? 4 : 1,
    severity: failed ? 'High' : 'Informational',
    time: epochMs(badge.timestamp),
    message: `Badge ${badge.badge_id} ${badge.result} at ${badge.door}`,
    status: badge.result,
    actor: { user: { uid: badge.badge_id, name: badge.holder } },
    device: { name: badge.door, type: 'Badge reader' },
    location: { desc: badge.zone, name: badge.zone },
    unmapped: {
      reader_status: badge.reader_status,
      result: badge.result,
    },
  }
}

export function alertToOcsf(alert: DetectionAlert): OcsfRecord {
  return {
    metadata: {
      version: OCSF_VERSION,
      product: {
        name: 'Rover Post',
        vendor_name: 'Rover Post',
        feature: { name: 'Physical-security detection' },
      },
      log_name: 'rover_post_detect',
      uid: alert.id,
    },
    class_uid: 2004,
    class_name: 'Detection Finding',
    category_uid: 2,
    category_name: 'Findings',
    activity_id: 1,
    activity_name: 'Create',
    type_uid: 200401,
    type_name: 'Detection Finding: Create',
    severity_id: SEVERITY_ID[alert.severity],
    severity: SEVERITY_NAME[alert.severity],
    time: epochMs(alert.timestamp),
    message: alert.detail,
    status: 'open',
    actor: { user: { uid: 'rover_post_detect' } },
    location: { desc: alert.zone, name: alert.zone },
    finding_info: {
      uid: alert.id,
      title: alert.title,
      desc: alert.detail,
    },
    unmapped: {
      rule_id: alert.ruleId,
      related_event_ids: alert.relatedEventIds,
    },
  }
}

export function eventsToOcsfJson(events: SiemEvent[]): string {
  return `${JSON.stringify(events.map(eventToOcsf), null, 2)}\n`
}
