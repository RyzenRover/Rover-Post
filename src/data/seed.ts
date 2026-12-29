import type { AppState, Checkpoint, Incident, Officer, SiemEvent, SignalSweep } from '../types'
import { createSampleBadgeEvents } from '../lib/badges'
import { KNOWN_SIGNALS, seedSignal } from '../lib/signal'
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

  const lobbySweepAt = minutesAgoIso(55)
  const serverSweepAt = minutesAgoIso(22)
  const lobbySweep = buildSeedSweep({
    id: 'SIG-SWEEP-0001',
    checkpointId: 'cp-lobby',
    checkpointName: 'Main Lobby',
    zone: 'Main Lobby',
    timestamp: lobbySweepAt,
    eventId: eventIdAt(eventSeq),
    devices: seedSweepDevices('cp-lobby', -48, []),
  })
  events.push(signalSweepEvent(eventSeq++, officer, lobbySweep))

  const serverSweep = buildSeedSweep({
    id: 'SIG-SWEEP-0002',
    checkpointId: 'cp-server',
    checkpointName: 'Server Room Door',
    zone: 'Server Room Door',
    timestamp: serverSweepAt,
    eventId: eventIdAt(eventSeq),
    devices: seedSweepDevices('cp-server', -46, [lobbySweep]),
  })
  events.push(signalSweepEvent(eventSeq++, officer, serverSweep))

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
    knownSignals: KNOWN_SIGNALS,
    signalSweeps: [serverSweep, lobbySweep],
  }
}

function seedSweepDevices(checkpointId: 'cp-lobby' | 'cp-server', rssi: number, history: SignalSweep[]) {
  const baseline =
    checkpointId === 'cp-lobby'
      ? [
          seedSignal('ble', 'NLC Lobby Beacon', -64, '2.4 GHz', 'Approved site signal', 'Northline Campus baseline', 'edcaadc9001e', checkpointId, history),
          seedSignal('wifi', 'NLC-LOBBY', -70, '2.4 GHz', 'Approved site signal', 'Northline Campus baseline', 'cf789429e44d', checkpointId, history),
        ]
      : [
          seedSignal('ble', 'NLC Server Door Sensor', -66, '2.4 GHz', 'Approved site signal', 'Northline Campus baseline', 'db7f17e9a30a', checkpointId, history),
          seedSignal('wifi', 'NLC-SERVER', -69, '2.4 GHz', 'Approved site signal', 'Northline Campus baseline', '6330bb46fb32', checkpointId, history),
          seedSignal('rf', 'NLC Rack RF Sensor', -72, '2.4 GHz', 'Approved site signal', 'Northline Campus baseline', '46f745957b5e', checkpointId, history),
        ]
  return [
    ...baseline,
    seedSignal('ble', null, rssi, '2.4 GHz', 'Find-my style beacon · pattern TRK-FIND', 'Pattern TRK-FIND', '0a79ae952e50', checkpointId, history),
    seedSignal('wifi', 'CAM-HIDDEN-02', rssi - 2, '2.4 GHz', 'Hidden SSID · camera-like device name', 'Unknown access point', '1b66189f8ef9', checkpointId, history),
    seedSignal('cellular', null, rssi - 4, 'GSM 900 / LTE 1800', 'SIM voice uplink consistent with a GSM or LTE bug', 'Unknown cellular module', '5b40de5b9399', checkpointId, history),
    seedSignal('rf', null, rssi - 1, '433 MHz', 'Narrowband burst', 'Unknown RF transmitter', 'd67eda7d5932', checkpointId, history),
  ]
}

function buildSeedSweep(input: {
  id: string
  checkpointId: string
  checkpointName: string
  zone: string
  timestamp: string
  eventId: string
  devices: SignalSweep['devices']
}): SignalSweep {
  return {
    id: input.id,
    checkpointId: input.checkpointId,
    checkpointName: input.checkpointName,
    zone: input.zone,
    timestamp: input.timestamp,
    mode: 'simulated',
    modeNote: 'Simulated signal sweep with synthetic findings. No live radio scan was performed.',
    devices: input.devices,
    eventId: input.eventId,
    incidentId: null,
  }
}

function signalSweepEvent(seq: number, officer: Officer, sweep: SignalSweep): SiemEvent {
  const flagged = sweep.devices.filter((device) => device.flagged)
  return buildSiemEvent({
    seq,
    timestamp: sweep.timestamp,
    event_type: 'signal_sweep',
    severity: flagged.length ? 'high' : 'info',
    officer,
    zone: sweep.zone,
    status: flagged.length ? 'flagged' : 'clear',
    details: {
      sweep_id: sweep.id,
      checkpoint_id: sweep.checkpointId,
      checkpoint_name: sweep.checkpointName,
      mode: sweep.mode,
      mode_note: sweep.modeNote,
      device_count: sweep.devices.length,
      flagged_count: flagged.length,
      devices: sweep.devices,
      officer_name: officer.name,
      post_id: officer.postId,
    },
  })
}

function eventIdAt(seq: number): string {
  return `RP-EVT-2026-${String(seq).padStart(6, '0')}`
}
