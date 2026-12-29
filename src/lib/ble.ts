import type { BleProximity, SweepMode } from '../types'
import { sha256Hex } from './hash'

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
        'Simulated sweep is the default. This browser also exposes experimental passive Bluetooth Low Energy scanning, which you can start with a real scan button. Wi-Fi, cellular, and radio frequency still need a simulated or imported sweep.',
    }
  }
  if (requestDevice) {
    return {
      webBluetooth,
      leScan,
      requestDevice,
      defaultMode: 'simulated',
      summary:
        'Simulated sweep is running. Web Bluetooth is present, but this browser only offers a device chooser, not a passive room sweep. Wi-Fi, cellular, and radio frequency cannot be scanned by the browser.',
    }
  }
  return {
    webBluetooth,
    leScan,
    requestDevice,
    defaultMode: 'simulated',
    summary:
      'Simulated sweep is running. This browser does not expose Web Bluetooth scanning, which is common on iPhone Safari and many locked-down phones. Wi-Fi, cellular, and radio frequency cannot be scanned by the browser.',
  }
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
