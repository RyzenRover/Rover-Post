import type {
  KnownSignal,
  SignalCategory,
  SignalObservation,
  SignalSweep,
  SweepMode,
} from '../types'
import { sha256Hex } from './hash'
import { detectBleCapability, hashDeviceId, proximityFromRssi, runRealLeScan } from './ble'

export { detectBleCapability, runRealLeScan }

export const SIGNAL_HONEST_NOTE =
  'This signal sweep is a patrol aid, not a replacement for professional technical surveillance countermeasures (TSCM). Some devices record without transmitting at all. Many listening devices use Wi-Fi, cellular, radio frequency (RF), or no radio, and phones randomize Bluetooth addresses, so a clean sweep does not prove a room is clean. Browsers cannot scan Wi-Fi, cellular, or raw RF. Real identifiers are shortened or hashed and stay in this browser.'

const CAMERA_NAME = /cam|ipc|nvr|hidden/i
const CELLULAR_BUG = /gsm|lte|sim/i

export const KNOWN_SIGNALS: KnownSignal[] = [
  { checkpointId: 'cp-lobby', category: 'ble', name: 'NLC Lobby Beacon', hashedId: 'edcaadc9001e', note: 'Approved lobby wayfinding beacon' },
  { checkpointId: 'cp-lobby', category: 'ble', name: 'NLC Visitor Kiosk', hashedId: '4b212dfb9acf', note: 'Approved visitor check-in kiosk' },
  { checkpointId: 'cp-lobby', category: 'wifi', name: 'NLC-LOBBY', hashedId: 'cf789429e44d', note: 'Approved lobby access point' },
  { checkpointId: 'cp-server', category: 'ble', name: 'NLC Server Door Sensor', hashedId: 'db7f17e9a30a', note: 'Approved door contact sensor' },
  { checkpointId: 'cp-server', category: 'ble', name: 'NLC Rack Monitor', hashedId: '87879026b198', note: 'Approved rack environment monitor' },
  { checkpointId: 'cp-server', category: 'wifi', name: 'NLC-SERVER', hashedId: '6330bb46fb32', note: 'Approved server-room access point' },
  { checkpointId: 'cp-server', category: 'rf', name: 'NLC Rack RF Sensor', hashedId: '46f745957b5e', note: 'Approved 2.4 GHz rack sensor' },
  { checkpointId: 'cp-dock', category: 'ble', name: 'NLC Dock Beacon', hashedId: '2386ad719ce9', note: 'Approved loading-dock beacon' },
  { checkpointId: 'cp-gate', category: 'ble', name: 'NLC Gate Sensor', hashedId: '2e7aa17d16b4', note: 'Approved perimeter gate sensor' },
  { checkpointId: 'cp-deck', category: 'ble', name: 'NLC Deck Beacon', hashedId: 'd4df7da20a88', note: 'Approved parking-deck beacon' },
]

export interface RawSignal {
  rawId: string
  category: SignalCategory
  name: string | null
  rssi: number
  band: string
  advertised: string
  manufacturer: string
}

export function categoryLabel(category: SignalCategory): string {
  if (category === 'ble') return 'Bluetooth Low Energy (BLE)'
  if (category === 'wifi') return 'Wi-Fi'
  if (category === 'cellular') return 'Cellular'
  return 'Radio frequency (RF)'
}

export function modeLabel(mode: SweepMode): string {
  if (mode === 'web_bluetooth') return 'Real Web Bluetooth scan'
  if (mode === 'imported') return 'Imported detector file'
  return 'Simulated sweep'
}

function knownFor(checkpointId: string, category: SignalCategory): KnownSignal[] {
  return KNOWN_SIGNALS.filter((item) => item.checkpointId === checkpointId && item.category === category)
}

export function scoreSignal(
  raw: {
    category: SignalCategory
    name: string
    hashedId: string
    rssi: number
    band: string
    advertised: string
    manufacturer: string
    mode: SweepMode
  },
  checkpointId: string,
  history: SignalSweep[],
): SignalObservation {
  const known = knownFor(checkpointId, raw.category).some((item) => item.hashedId === raw.hashedId)
  const reasons: string[] = []
  let score = 0
  if (raw.name === 'Unnamed' || raw.name.startsWith('Hidden')) {
    reasons.push(raw.category === 'wifi' ? 'Hidden or unnamed Wi-Fi network' : 'No advertised name')
    score += 25
  }
  if (!known) {
    reasons.push("Not in this checkpoint's known-signal baseline")
    score += 30
  }
  const previous = history.flatMap((sweep) =>
    sweep.devices
      .filter((device) => device.hashedId === raw.hashedId && device.category === raw.category)
      .map((device) => ({ sweep, device })),
  )
  if (previous.some((item) => item.device.rssi >= -60 && Math.abs(item.device.rssi - raw.rssi) <= 5)) {
    reasons.push('Strong signal stayed about the same across sweeps')
    score += 20
  }
  if (raw.manufacturer.includes('TRK-FIND') || raw.advertised.includes('TRK-FIND')) {
    reasons.push('Advertisement matches a known tracker manufacturer pattern')
    score += 25
  }
  if (raw.category === 'wifi' && CAMERA_NAME.test(`${raw.name} ${raw.advertised}`)) {
    reasons.push('Wi-Fi name looks like a camera or hidden access point')
    score += 25
  }
  if (raw.category === 'cellular' && CELLULAR_BUG.test(`${raw.name} ${raw.advertised} ${raw.band}`)) {
    reasons.push('Cellular reading looks like a Global System for Mobile communications (GSM) or Long Term Evolution (LTE) bug using a subscriber identity module (SIM) card')
    score += 25
  }
  if (raw.category === 'rf' && !known) {
    reasons.push(`Unexpected radio frequency reading on ${raw.band}`)
    score += 15
  }
  const elsewhere = new Set(
    previous.filter((item) => item.sweep.checkpointId !== checkpointId).map((item) => item.sweep.checkpointId),
  )
  if (elsewhere.size > 0) {
    reasons.push('Same hashed identifier was seen at another checkpoint')
    score += 15
  }
  return {
    category: raw.category,
    name: raw.name,
    hashedId: raw.hashedId,
    rssi: raw.rssi,
    proximity: proximityFromRssi(raw.rssi),
    band: raw.band,
    advertised: raw.advertised,
    manufacturer: raw.manufacturer,
    mode: raw.mode,
    suspicionScore: Math.min(score, 100),
    reasons: known ? ['Matches the known-signal baseline for this checkpoint'] : reasons,
    flagged: !known && score >= 40,
    known,
  }
}

export async function observationsFromSignals(
  devices: RawSignal[],
  checkpointId: string,
  history: SignalSweep[],
  mode: SweepMode,
): Promise<SignalObservation[]> {
  const scored: SignalObservation[] = []
  for (const device of devices) {
    scored.push(
      scoreSignal(
        {
          category: device.category,
          name: device.name?.trim() ? device.name.trim() : 'Unnamed',
          hashedId: await hashDeviceId(device.rawId),
          rssi: device.rssi,
          band: device.band,
          advertised: device.advertised,
          manufacturer: device.manufacturer,
          mode,
        },
        checkpointId,
        history,
      ),
    )
  }
  return scored.sort((left, right) => right.suspicionScore - left.suspicionScore)
}

function knownRaw(checkpointId: string): RawSignal[] {
  const rawIds: Record<string, string> = {
    edcaadc9001e: 'nlc-lobby-beacon',
    '4b212dfb9acf': 'nlc-visitor-kiosk',
    cf789429e44d: 'nlc-wifi-lobby',
    db7f17e9a30a: 'nlc-server-door-sensor',
    '87879026b198': 'nlc-rack-monitor',
    '6330bb46fb32': 'nlc-wifi-server',
    '46f745957b5e': 'rf-2400-baseline',
    '2386ad719ce9': 'nlc-dock-beacon',
    '2e7aa17d16b4': 'nlc-gate-sensor',
    d4df7da20a88: 'nlc-deck-beacon',
  }
  return KNOWN_SIGNALS.filter((item) => item.checkpointId === checkpointId).map((item, index) => ({
    rawId: rawIds[item.hashedId] ?? item.hashedId,
    category: item.category,
    name: item.name,
    rssi: -68 - index * 3,
    band: item.category === 'wifi' ? '2.4 GHz' : item.category === 'rf' ? '2.4 GHz' : item.category === 'ble' ? '2.4 GHz' : 'n/a',
    advertised: 'Approved site signal',
    manufacturer: 'Northline Campus baseline',
  }))
}

export function simulatedRawSignals(checkpointId: string): RawSignal[] {
  const known = knownRaw(checkpointId)
  if (checkpointId !== 'cp-server' && checkpointId !== 'cp-lobby') return known
  const rssi = checkpointId === 'cp-server' ? -46 : -48
  return [
    ...known,
    {
      rawId: 'unknown-tracker-7f3a',
      category: 'ble',
      name: null,
      rssi,
      band: '2.4 GHz',
      advertised: 'Find-my style beacon · pattern TRK-FIND',
      manufacturer: 'Pattern TRK-FIND',
    },
    {
      rawId: 'hidden-cam-ap',
      category: 'wifi',
      name: 'CAM-HIDDEN-02',
      rssi: rssi - 2,
      band: '2.4 GHz',
      advertised: 'Hidden SSID · camera-like device name',
      manufacturer: 'Unknown access point',
    },
    {
      rawId: 'gsm-bug-sim',
      category: 'cellular',
      name: null,
      rssi: rssi - 4,
      band: 'GSM 900 / LTE 1800',
      advertised: 'SIM voice uplink consistent with a GSM or LTE bug',
      manufacturer: 'Unknown cellular module',
    },
    {
      rawId: 'rf-433-unknown',
      category: 'rf',
      name: null,
      rssi: rssi - 1,
      band: '433 MHz',
      advertised: 'Narrowband burst',
      manufacturer: 'Unknown RF transmitter',
    },
  ]
}

export async function runSimulatedSignalSweep(
  checkpointId: string,
  history: SignalSweep[],
): Promise<SignalObservation[]> {
  return observationsFromSignals(simulatedRawSignals(checkpointId), checkpointId, history, 'simulated')
}

export async function runRealBleSignalScan(
  checkpointId: string,
  history: SignalSweep[],
): Promise<SignalObservation[]> {
  const raw = await runRealLeScan()
  return observationsFromSignals(
    raw.map((device) => ({
      rawId: device.rawId,
      category: 'ble' as const,
      name: device.name,
      rssi: device.rssi,
      band: '2.4 GHz',
      advertised: device.advertised,
      manufacturer: device.manufacturer,
    })),
    checkpointId,
    history,
    'web_bluetooth',
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function asCategory(value: unknown): SignalCategory | null {
  return value === 'ble' || value === 'wifi' || value === 'cellular' || value === 'rf' ? value : null
}

export async function parseSignalFile(filename: string, text: string): Promise<RawSignal[]> {
  const trimmed = text.trim()
  const rows = filename.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')
    ? parseJsonRows(trimmed)
    : parseCsvRows(trimmed)
  if (rows.length === 0) throw new Error('Signal file has no readings.')
  return rows
}

function parseJsonRows(text: string): RawSignal[] {
  const parsed: unknown = JSON.parse(text)
  const rows = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.readings)
      ? parsed.readings
      : null
  if (!rows) throw new Error('JSON signal file must be an array of readings.')
  return rows.map((row, index) => normalizeRow(row, index))
}

function splitCsvLine(line: string): string[] {
  return line.split(',').map((cell) => cell.trim())
}

function parseCsvRows(text: string): RawSignal[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  if (lines.length < 2) throw new Error('CSV signal file needs a header and at least one row.')
  const header = splitCsvLine(lines[0] ?? '').map((cell) => cell.toLowerCase())
  return lines.slice(1).map((line, index) => {
    const cells = splitCsvLine(line)
    const row: Record<string, string> = {}
    header.forEach((key, cellIndex) => {
      row[key] = cells[cellIndex] ?? ''
    })
    return normalizeRow(row, index)
  })
}

function normalizeRow(value: unknown, index: number): RawSignal {
  if (!isRecord(value)) throw new Error(`Signal row ${index + 1} is invalid.`)
  const category = asCategory(value.category)
  const identifier = typeof value.identifier === 'string' ? value.identifier : typeof value.rawId === 'string' ? value.rawId : ''
  const strength = Number(value.strength ?? value.rssi)
  if (!category || !identifier || Number.isNaN(strength)) {
    throw new Error(`Signal row ${index + 1} needs category, identifier, and strength.`)
  }
  return {
    rawId: identifier,
    category,
    name: typeof value.name === 'string' && value.name ? value.name : null,
    rssi: strength,
    band: typeof value.band === 'string' && value.band ? value.band : 'Unknown band',
    advertised: typeof value.advertised === 'string' ? value.advertised : 'No advertisement recorded',
    manufacturer: typeof value.manufacturer === 'string' ? value.manufacturer : 'Unknown',
  }
}

export function sampleSignalJson(): string {
  return `${JSON.stringify(
    simulatedRawSignals('cp-server').filter((item) => item.manufacturer !== 'Northline Campus baseline'),
    null,
    2,
  )}\n`
}

export function sampleSignalCsv(): string {
  const header = 'checkpoint_id,category,name,identifier,strength,band,advertised,manufacturer'
  const rows = simulatedRawSignals('cp-server')
    .filter((item) => item.manufacturer !== 'Northline Campus baseline')
    .map((item) =>
      ['cp-server', item.category, item.name ?? 'Unnamed', item.rawId, String(item.rssi), item.band, item.advertised, item.manufacturer].join(','),
    )
  return `${[header, ...rows].join('\n')}\n`
}

export function seedSignal(
  category: SignalCategory,
  name: string | null,
  rssi: number,
  band: string,
  advertised: string,
  manufacturer: string,
  hashedId: string,
  checkpointId: string,
  history: SignalSweep[],
): SignalObservation {
  return scoreSignal(
    {
      category,
      name: name?.trim() ? name : 'Unnamed',
      hashedId,
      rssi,
      band,
      advertised,
      manufacturer,
      mode: 'simulated',
    },
    checkpointId,
    history,
  )
}

export async function hashImportedId(rawId: string): Promise<string> {
  return (await sha256Hex(rawId)).slice(0, 12)
}
