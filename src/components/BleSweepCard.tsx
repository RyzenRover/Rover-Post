import { useState } from 'react'
import type { BleSweep, Checkpoint, KnownBleDevice, ShiftStatus } from '../types'
import { BLE_HONEST_NOTE, detectBleCapability, type BleCapability } from '../lib/ble'
import { formatClock } from '../lib/format'

interface BleSweepCardProps {
  checkpoint: Checkpoint
  baseline: KnownBleDevice[]
  sweeps: BleSweep[]
  shiftStatus: ShiftStatus
  busy: boolean
  onSimulatedSweep: (checkpointId: string) => void
  onRealSweep: (checkpointId: string) => void
  onFileIncident: (sweepId: string, hashedId: string) => void
}

export function BleSweepCard({
  checkpoint,
  baseline,
  sweeps,
  shiftStatus,
  busy,
  onSimulatedSweep,
  onRealSweep,
  onFileIncident,
}: BleSweepCardProps) {
  const [capability] = useState<BleCapability>(() => detectBleCapability())
  const latest = sweeps.find((sweep) => sweep.checkpointId === checkpoint.id) ?? null
  const canSweep = shiftStatus === 'active'

  return (
    <div className="mt-4 rounded-xl border border-line bg-ink p-3" data-testid={`ble-sweep-${checkpoint.id}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mute">
        Bluetooth Low Energy (BLE) sweep
      </p>
      <p className="mt-1 text-sm text-paper">
        Sweep this checkpoint for unknown trackers or hidden listening devices.
      </p>
      <p className="mt-2 text-xs text-mute" data-testid={`ble-mode-${checkpoint.id}`}>
        Mode: {latest ? (latest.mode === 'simulated' ? 'Simulated sweep' : 'Real Web Bluetooth scan') : 'Simulated sweep by default'}
        {` · ${capability.summary}`}
      </p>
      <p className="mt-2 text-xs text-mute">{BLE_HONEST_NOTE}</p>

      <div className="mt-3">
        <p className="text-[11px] uppercase tracking-[0.14em] text-mute">Known-device baseline</p>
        <ul className="mt-1 space-y-1">
          {baseline.map((device) => (
            <li key={device.hashedId} className="font-mono text-[11px] text-cyan">
              {device.name} · {device.hashedId} · {device.note}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          data-testid={`ble-simulated-${checkpoint.id}`}
          disabled={!canSweep || busy}
          onClick={() => onSimulatedSweep(checkpoint.id)}
          className="min-h-12 rounded-xl border border-amber bg-amber/10 px-3 text-sm font-semibold text-amber disabled:border-line disabled:text-mute"
        >
          {busy ? 'Sweep running…' : 'Run simulated sweep'}
        </button>
        {capability?.leScan ? (
          <button
            type="button"
            data-testid={`ble-real-${checkpoint.id}`}
            disabled={!canSweep || busy}
            onClick={() => onRealSweep(checkpoint.id)}
            className="min-h-12 rounded-xl border border-cyan bg-cyan/10 px-3 text-sm font-semibold text-cyan disabled:border-line disabled:text-mute"
          >
            Run real Bluetooth scan
          </button>
        ) : null}
      </div>
      {!canSweep ? (
        <p className="mt-2 text-xs text-amber">Set shift status to Active to run a sweep.</p>
      ) : null}

      {latest ? (
        <div className="mt-3 space-y-2" data-testid={`ble-results-${checkpoint.id}`}>
          <p className="text-xs text-mute">
            Last sweep · {latest.mode === 'simulated' ? 'Simulated' : 'Real scan'} · {formatClock(latest.timestamp)}
          </p>
          <p className="text-xs text-paper">{latest.modeNote}</p>
          {latest.devices.map((device) => (
            <article
              key={`${latest.id}-${device.hashedId}`}
              className={`rounded-lg border p-3 ${
                device.flagged ? 'border-crit/50 bg-crit/10' : 'border-line bg-panel'
              }`}
              data-testid={device.flagged ? `ble-flagged-${checkpoint.id}` : undefined}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-paper">{device.name}</p>
                <p className={`text-[11px] uppercase tracking-wide ${device.flagged ? 'text-crit' : 'text-ok'}`}>
                  {device.flagged ? `Flagged · ${device.suspicionScore}` : `Baseline · ${device.suspicionScore}`}
                </p>
              </div>
              <p className="mt-1 font-mono text-[11px] text-cyan">Hashed ID {device.hashedId}</p>
              <p className="mt-1 text-xs text-mute">
                Received signal strength indicator (RSSI) {device.rssi} dBm · {device.proximity}
              </p>
              <p className="mt-1 text-xs text-mute">Advertised: {device.advertised}</p>
              <p className="mt-1 text-xs text-mute">Manufacturer: {device.manufacturer}</p>
              <ul className="mt-2 space-y-1">
                {device.reasons.map((reason) => (
                  <li key={reason} className="text-xs text-paper">
                    {reason}
                  </li>
                ))}
              </ul>
              {device.flagged && !latest.incidentId ? (
                <button
                  type="button"
                  data-testid={`ble-file-incident-${checkpoint.id}`}
                  onClick={() => onFileIncident(latest.id, device.hashedId)}
                  className="mt-3 min-h-11 w-full rounded-lg border border-crit px-3 text-sm font-semibold text-crit"
                >
                  File incident for this finding
                </button>
              ) : null}
              {latest.incidentId ? (
                <p className="mt-2 text-xs text-amber">Incident {latest.incidentId} filed from this sweep.</p>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}
    </div>
  )
}
