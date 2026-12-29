import type { AppState, Checkpoint, Incident, Officer, SiemEvent } from '../types'
import { createSampleBadgeEvents } from '../lib/badges'
import { incidentId, minutesAgoIso } from '../lib/format'
import { buildSiemEvent, incidentReportEvent, tagSeverity } from '../lib/siem'

export const SAMPLE_OFFICER: Officer = {
  name: 'Ryzen Rover',
  badgeId: 'RP-4417',
  postId: 'POST-NLC-02',
  site: 'Northline Campus',
}

const ROUTE: Array<Pick<Checkpoint, 'id' | 'name' | 'zone' | 'order'>> = [
  { id: 'cp-lobby', name: 'Main Lobby', zone: 'Main Lobby', order: 1 },
  { id: 'cp-server', name: 'Server Room Door', zone: 'Server Room Door', order: 2 },
  { id: 'cp-dock', name: 'Loading Dock', zone: 'Loading Dock', order: 3 },
  { id: 'cp-gate', name: 'Perimeter Gate', zone: 'Perimeter Gate', order: 4 },
  { id: 'cp-deck', name: 'Parking Deck', zone: 'Parking Deck', order: 5 },
]

export function blankCheckpoints(): Checkpoint[] {
  return ROUTE.map((stop) => ({
    ...stop,
    checkedInAt: null,
    tag: null,
    note: '',
    eventId: null,
  }))
}

export function createSeedState(): AppState {
  const officer = SAMPLE_OFFICER
  const clockInAt = minutesAgoIso(96)
  const priorLobbyAt = minutesAgoIso(91)
  const priorServerAt = new Date(Date.parse(priorLobbyAt) + 18_000).toISOString()
  const lobbyAt = minutesAgoIso(82)
  const serverAt = minutesAgoIso(61)
  const readerFaultAt = minutesAgoIso(40)
  const forcedEntryAt = minutesAgoIso(38)
  const incidentTimes = [
    minutesAgoIso(74),
    minutesAgoIso(58),
    minutesAgoIso(47),
    minutesAgoIso(33),
    minutesAgoIso(19),
  ]

  let eventSeq = 1
  const events: SiemEvent[] = []

  const clockIn = buildSiemEvent({
    seq: eventSeq++,
    timestamp: clockInAt,
    event_type: 'shift_toggle',
    severity: 'info',
    officer,
    zone: 'Post Desk',
    status: 'active',
    details: {
      previous_status: 'off_duty',
      new_status: 'active',
      action: 'clock_in',
      officer_name: officer.name,
      post_id: officer.postId,
    },
  })
  events.push(clockIn)

  events.push(
    buildSiemEvent({
      seq: eventSeq++,
      timestamp: priorLobbyAt,
      event_type: 'checkpoint_checkin',
      severity: tagSeverity('All Clear'),
      officer,
      zone: 'Main Lobby',
      status: 'checked_in',
      details: {
        checkpoint_id: 'cp-lobby',
        checkpoint_name: 'Main Lobby',
        tag: 'All Clear',
        note: 'Prior tour scan used only for detection history.',
        tour_number: 0,
        officer_name: officer.name,
        post_id: officer.postId,
      },
    }),
  )
  events.push(
    buildSiemEvent({
      seq: eventSeq++,
      timestamp: priorServerAt,
      event_type: 'checkpoint_checkin',
      severity: tagSeverity('All Clear'),
      officer,
      zone: 'Server Room Door',
      status: 'checked_in',
      details: {
        checkpoint_id: 'cp-server',
        checkpoint_name: 'Server Room Door',
        tag: 'All Clear',
        note: 'Prior tour scan recorded 18 seconds after Main Lobby.',
        tour_number: 0,
        officer_name: officer.name,
        post_id: officer.postId,
      },
    }),
  )

  const checkpoints = blankCheckpoints()
  checkpoints[0] = {
    ...checkpoints[0],
    checkedInAt: lobbyAt,
    tag: 'All Clear',
    note: 'Lobby desk staffed. Visitor log current.',
    eventId: eventIdAt(eventSeq),
  }
  events.push(
    buildSiemEvent({
      seq: eventSeq++,
      timestamp: lobbyAt,
      event_type: 'checkpoint_checkin',
      severity: tagSeverity('All Clear'),
      officer,
      zone: 'Main Lobby',
      status: 'checked_in',
      details: {
        checkpoint_id: 'cp-lobby',
        checkpoint_name: 'Main Lobby',
        tag: 'All Clear',
        note: 'Lobby desk staffed. Visitor log current.',
        tour_number: 1,
        officer_name: officer.name,
        post_id: officer.postId,
      },
    }),
  )

  checkpoints[1] = {
    ...checkpoints[1],
    checkedInAt: serverAt,
    tag: 'Anomaly Noted',
    note: 'Badge reader delayed twice; door stayed locked.',
    eventId: eventIdAt(eventSeq),
  }
  events.push(
    buildSiemEvent({
      seq: eventSeq++,
      timestamp: serverAt,
      event_type: 'checkpoint_checkin',
      severity: tagSeverity('Anomaly Noted'),
      officer,
      zone: 'Server Room Door',
      status: 'checked_in',
      details: {
        checkpoint_id: 'cp-server',
        checkpoint_name: 'Server Room Door',
        tag: 'Anomaly Noted',
        note: 'Badge reader delayed twice; door stayed locked.',
        tour_number: 1,
        officer_name: officer.name,
        post_id: officer.postId,
      },
    }),
  )

  const incidents: Incident[] = [
    {
      id: incidentId(142),
      createdAt: incidentTimes[0],
      category: 'Access Control',
      severity: 'High',
      zone: 'Server Room Door',
      narrative:
        'Badge reader at Server Room Door timed out on two consecutive swipes. Door remained secured; facilities ticket opened.',
      status: 'Open',
      officerId: officer.badgeId,
      eventId: '',
    },
    {
      id: incidentId(143),
      createdAt: incidentTimes[1],
      category: 'Safety Hazard',
      severity: 'Medium',
      zone: 'Loading Dock',
      narrative:
        'Wet floor along the Loading Dock apron after overnight wash. Cone placed and the lane marked until dry.',
      status: 'Open',
      officerId: officer.badgeId,
      eventId: '',
    },
    {
      id: incidentId(144),
      createdAt: incidentTimes[2],
      category: 'Maintenance',
      severity: 'Low',
      zone: 'Parking Deck',
      narrative:
        'Level 2 lamp over stall 18 is out. Area still usable; lighting ticket logged for day crew.',
      status: 'Closed',
      officerId: officer.badgeId,
      eventId: '',
    },
    {
      id: incidentId(145),
      createdAt: incidentTimes[3],
      category: 'Alarm Trigger',
      severity: 'Critical',
      zone: 'Perimeter Gate',
      narrative:
        'Perimeter Gate contact alarm pulsed for 11 seconds, then restored. No forced entry found on visual check.',
      status: 'Open',
      officerId: officer.badgeId,
      eventId: '',
    },
    {
      id: incidentId(146),
      createdAt: incidentTimes[4],
      category: 'Trespassing',
      severity: 'High',
      zone: 'Parking Deck',
      narrative:
        'Unbadged person observed on Parking Deck Level 1. Escorted to Visitor Vestibule; identity check in progress.',
      status: 'Acknowledged',
      officerId: officer.badgeId,
      eventId: '',
    },
    {
      id: incidentId(147),
      createdAt: readerFaultAt,
      category: 'Access Control',
      severity: 'High',
      zone: 'Server Room Door',
      narrative:
        'Badge reader fault at Server Room Door: valid staff badge denied twice and the reader stayed offline.',
      status: 'Open',
      officerId: officer.badgeId,
      eventId: '',
    },
    {
      id: incidentId(148),
      createdAt: forcedEntryAt,
      category: 'Forced Entry',
      severity: 'Critical',
      zone: 'Server Room Door',
      narrative:
        'Forced Entry at Server Room Door two minutes after the reader fault. Door found ajar; room visually cleared.',
      status: 'Open',
      officerId: officer.badgeId,
      eventId: '',
    },
  ]

  for (const incident of incidents.slice(0, 5)) {
    incident.eventId = eventIdAt(eventSeq)
    events.push(incidentReportEvent(eventSeq++, officer, { ...incident, status: 'Open' }))
  }

  const closedAt = minutesAgoIso(41)
  events.push(
    buildSiemEvent({
      seq: eventSeq++,
      timestamp: closedAt,
      event_type: 'incident_status',
      severity: 'low',
      officer,
      zone: 'Parking Deck',
      status: 'closed',
      details: {
        incident_id: incidentId(144),
        previous_status: 'open',
        new_status: 'closed',
        category: 'Maintenance',
        officer_name: officer.name,
        post_id: officer.postId,
      },
    }),
  )

  const ackAt = minutesAgoIso(12)
  events.push(
    buildSiemEvent({
      seq: eventSeq++,
      timestamp: ackAt,
      event_type: 'incident_status',
      severity: 'high',
      officer,
      zone: 'Parking Deck',
      status: 'acknowledged',
      details: {
        incident_id: incidentId(146),
        previous_status: 'open',
        new_status: 'acknowledged',
        category: 'Trespassing',
        officer_name: officer.name,
        post_id: officer.postId,
      },
    }),
  )

  for (const incident of incidents.slice(5)) {
    incident.eventId = eventIdAt(eventSeq)
    events.push(incidentReportEvent(eventSeq++, officer, { ...incident, status: 'Open' }))
  }

  return {
    version: 2,
    officer,
    shiftStatus: 'active',
    shiftLog: [
      {
        id: 'shift-seed-1',
        timestamp: clockInAt,
        previousStatus: 'off_duty',
        newStatus: 'active',
        action: 'clock_in',
      },
    ],
    checkpoints,
    incidents,
    events,
    nextIncidentSeq: 149,
    nextEventSeq: eventSeq,
    tourNumber: 1,
    badgeEvents: createSampleBadgeEvents(),
    hashChain: [],
    tamperLocked: false,
    role: 'soc',
    connector: 'splunk',
  }
}

function eventIdAt(seq: number): string {
  return `RP-EVT-2026-${String(seq).padStart(6, '0')}`
}
