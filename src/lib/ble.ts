import type {
  BleObservation,
  BleProximity,
  BleSweep,
  KnownBleDevice,
  SweepMode,
} from '../types'
import { sha256Hex } from './hash'

export const BLE_HONEST_NOTE =
  'This Bluetooth Low Energy (BLE) sweep is a patrol aid, not a replacement for professional technical surveillance countermeasures (TSCM). Many listening devices use Wi-Fi, cellular, or no radio at all, and phones randomize Bluetooth addresses, so a clean sweep does not prove a room is clean. Real identifiers are shortened or hashed and stay in this browser.'

export const SENSITIVE_BLE_ZONES = ['Server Room Door'] as const

const TRACKER_PATTERN = 'TRK-FIND'

export const KNOWN_BLE_DEVICES: KnownBleDevice[] = [
  {
    checkpointId: 'cp-lobby',
    name: 'NLC Lobby Beacon',
    hashedId: 'edcaadc9001e',
    note: 'Approved lobby wayfinding beacon',
  },
  {
    checkpointId: 'cp-lobby',
    name: 'NLC Visitor Kiosk',
    hashedId: '4b212dfb9acf',
    note: 'Approved visitor check-in kiosk',
  },
  {
    checkpointId: 'cp-server',
    name: 'NLC Server Door Sensor',
    hashedId: 'db7f17e9a30a',
    note: 'Approved door contact sensor',
  },
  {
    checkpointId: 'cp-server',
    name: 'NLC Rack Monitor',
    hashedId: '87879026b198',
    note: 'Approved rack environment monitor',
  },
  {
    checkpointId: 'cp-dock',
    name: 'NLC Dock Beacon',
    hashedId: '2386ad719ce9',
    note: 'Approved loading-dock beacon',
  },
  {
    checkpointId: 'cp-gate',
    name: 'NLC Gate Sensor',
    hashedId: '2e7aa17d16b4',
    note: 'Approved perimeter gate sensor',
  },
  {
    checkpointId: 'cp-deck',
    name: 'NLC Deck Beacon',
    hashedId: 'd4df7da20a88',
    note: 'Approved parking-deck beacon',
  },
]

export interface RawBleDevice {
  rawId: string
  name: string | null
  rssi: number
  advertised: string
  manufacturer: string
}

export interface BleCapability {
  webBluetooth: boolean
  leScan: boolean
  requestDevice: boolean
  defaultMode: SweepMode
  summary: string
}

interface BluetoothNavigator {
  bluetooth?: {
    requestDevice?: (options: unknown) => Promise<unknown>
    requestLEScan?: (options: { acceptAllAdvertisements: boolean }) => Promise<{ stop: () => void }>
    addEventListener?: (type: string, listener: (event: Event) => void) => void
    removeEventListener?: (type: string, listener: (event: Event) => void) => void
  }
}

export function proximityFromRssi(rssi: number): BleProximity {
  if (rssi >= -60) return 'near'
  if (rssi >= -80) return 'medium'
  return 'far'
}

export async function hashDeviceId(rawId: string): Promise<string> {
  const digest = await sha256Hex(rawId)
  return digest.slice(0, 12)
}

export function detectBleCapability(): BleCapability {
  const bluetooth = (navigator as BluetoothNavigator).bluetooth
  const webBluetooth = Boolean(bluetooth)
  const leScan = typeof bluetooth?.requestLEScan === 'function'
  const requestDevice = typeof bluetooth?.requestDevice === 'function'
  if (leScan) {
    return {
      webBluetooth,
      leScan,
      requestDevice,
      defaultMode: 'simulated',
      summary:
        'Simulated sweep is the default. This browser also exposes experimental passive Bluetooth Low Energy scanning, which you can start with a real scan button.',
    }
  }
  if (requestDevice) {
    return {
      webBluetooth,
      leScan,
      requestDevice,
      defaultMode: 'simulated',
      summary:
        'Simulated sweep is running. Web Bluetooth is present, but this browser only offers a device chooser, not a passive room sweep.',
    }
  }
  return {
    webBluetooth,
    leScan,
    requestDevice,
    defaultMode: 'simulated',
    summary:
      'Simulated sweep is running. This browser does not expose Web Bluetooth scanning, which is common on iPhone Safari and many locked-down phones.',
  }
}

function knownForCheckpoint(checkpointId: string): KnownBleDevice[] {
  return KNOWN_BLE_DEVICES.filter((device) => device.checkpointId === checkpointId)
}

export function scoreObservation(
  raw: { name: string; hashedId: string; rssi: number; advertised: string; manufacturer: string },
  checkpointId: string,
  history: BleSweep[],
): BleObservation {
  const known = knownForCheckpoint(checkpointId).some((device) => device.hashedId === raw.hashedId)
  const reasons: string[] = []
  let score = 0
  if (raw.name === 'Unnamed') {
    reasons.push('No advertised name')
    score += 25
  }
  if (!known) {
    reasons.push("Not in this checkpoint's known-device baseline")
    score += 30
  }
  const previous = history.flatMap((sweep) =>
    sweep.devices
      .filter((device) => device.hashedId === raw.hashedId)
      .map((device) => ({ sweep, device })),
  )
  const stableStrong = previous.some(
    (item) => item.device.rssi >= -60 && Math.abs(item.device.rssi - raw.rssi) <= 5,
  )
  if (stableStrong) {
    reasons.push('Strong signal stayed about the same across sweeps')
    score += 20
  }
  if (raw.manufacturer.includes(TRACKER_PATTERN) || raw.advertised.includes(TRACKER_PATTERN)) {
    reasons.push('Advertisement matches a known tracker manufacturer pattern')
    score += 25
  }
  const otherCheckpoints = new Set(
    previous.filter((item) => item.sweep.checkpointId !== checkpointId).map((item) => item.sweep.checkpointId),
  )
  if (otherCheckpoints.size > 0) {
    reasons.push('Same hashed identifier was seen at another checkpoint')
    score += 15
  }
  const flagged = !known && score >= 40
  return {
    name: raw.name,
    hashedId: raw.hashedId,
    rssi: raw.rssi,
    proximity: proximityFromRssi(raw.rssi),
    advertised: raw.advertised,
    manufacturer: raw.manufacturer,
    suspicionScore: Math.min(score, 100),
    reasons: known ? ['Matches the known-device baseline for this checkpoint'] : reasons,
    flagged,
    known,
  }
}

export async function observationsFromRaw(
  devices: RawBleDevice[],
  checkpointId: string,
  history: BleSweep[],
): Promise<BleObservation[]> {
  const scored: BleObservation[] = []
  for (const device of devices) {
    const hashedId = await hashDeviceId(device.rawId)
    scored.push(
      scoreObservation(
        {
          name: device.name?.trim() ? device.name.trim() : 'Unnamed',
          hashedId,
          rssi: device.rssi,
          advertised: device.advertised,
          manufacturer: device.manufacturer,
        },
        checkpointId,
        history,
      ),
    )
  }
  return scored.sort((left, right) => right.suspicionScore - left.suspicionScore)
}

export function simulatedRawDevices(checkpointId: string): RawBleDevice[] {
  const known = knownForCheckpoint(checkpointId).map((device, index) => ({
    rawId: rawIdForKnown(device.hashedId),
    name: device.name,
    rssi: -68 - index * 4,
    advertised: 'Approved site device',
    manufacturer: 'Northline Campus baseline',
  }))
  if (checkpointId === 'cp-server') {
    return [
      ...known,
      {
        rawId: 'unknown-tracker-7f3a',
        name: null,
        rssi: -47,
        advertised: 'Find-my style beacon · pattern TRK-FIND',
        manufacturer: 'Pattern TRK-FIND',
      },
    ]
  }
  if (checkpointId === 'cp-lobby') {
    return [
      ...known,
      {
        rawId: 'unknown-tracker-7f3a',
        name: null,
        rssi: -48,
        advertised: 'Find-my style beacon · pattern TRK-FIND',
        manufacturer: 'Pattern TRK-FIND',
      },
    ]
  }
  return known
}

function rawIdForKnown(hashedId: string): string {
  const match = [
    ['edcaadc9001e', 'nlc-lobby-beacon'],
    ['4b212dfb9acf', 'nlc-visitor-kiosk'],
    ['db7f17e9a30a', 'nlc-server-door-sensor'],
    ['87879026b198', 'nlc-rack-monitor'],
    ['2386ad719ce9', 'nlc-dock-beacon'],
    ['2e7aa17d16b4', 'nlc-gate-sensor'],
    ['d4df7da20a88', 'nlc-deck-beacon'],
  ].find((item) => item[0] === hashedId)
  return match?.[1] ?? hashedId
}

export async function runSimulatedSweep(
  checkpointId: string,
  history: BleSweep[],
): Promise<BleObservation[]> {
  return observationsFromRaw(simulatedRawDevices(checkpointId), checkpointId, history)
}

export async function runRealLeScan(durationMs = 4000): Promise<RawBleDevice[]> {
  const bluetooth = (navigator as BluetoothNavigator).bluetooth
  if (!bluetooth?.requestLEScan) {
    throw new Error('Passive Bluetooth Low Energy scanning is not available in this browser.')
  }
  const found = new Map<string, RawBleDevice>()
  const onAdvert = (event: Event) => {
    const advert = event as Event & {
      device?: { id?: string; name?: string }
      rssi?: number
      uuids?: string[]
      manufacturerData?: Map<number, DataView>
    }
    const rawId = advert.device?.id
    if (!rawId) return
    const manufacturer = advert.manufacturerData
      ? [...advert.manufacturerData.keys()].map((key) => `company-${key}`).join(', ')
      : 'None advertised'
    found.set(rawId, {
      rawId,
      name: advert.device?.name ?? null,
      rssi: typeof advert.rssi === 'number' ? advert.rssi : -90,
      advertised: advert.uuids?.length ? advert.uuids.join(', ') : 'No service data advertised',
      manufacturer,
    })
  }
  bluetooth.addEventListener?.('advertisementreceived', onAdvert)
  const scan = await bluetooth.requestLEScan({ acceptAllAdvertisements: true })
  await new Promise((resolve) => window.setTimeout(resolve, durationMs))
  scan.stop()
  bluetooth.removeEventListener?.('advertisementreceived', onAdvert)
  return [...found.values()]
}

export function seedObservation(
  _rawId: string,
  name: string | null,
  rssi: number,
  advertised: string,
  manufacturer: string,
  hashedId: string,
  checkpointId: string,
  history: BleSweep[],
): BleObservation {
  return scoreObservation(
    {
      name: name?.trim() ? name : 'Unnamed',
      hashedId,
      rssi,
      advertised,
      manufacturer,
    },
    checkpointId,
    history,
  )
}
