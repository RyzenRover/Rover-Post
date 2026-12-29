import { useRef, useState } from 'react'
import type { Checkpoint, KnownSignal, ShiftStatus, SignalSweep } from '../types'
import { SIGNAL_CATEGORIES } from '../types'
import type { BleCapability } from '../lib/ble'
import {
  SIGNAL_HONEST_NOTE,
  categoryLabel,
  detectBleCapability,
  modeLabel,
  sampleSignalCsv,
  sampleSignalJson,
} from '../lib/signal'
import { downloadText, formatClock, stampForFile } from '../lib/format'

interface SignalSweepCardProps {
  checkpoint: Checkpoint
  baseline: KnownSignal[]
  sweeps: SignalSweep[]
  shiftStatus: ShiftStatus
  busy: boolean
  onSimulatedSweep: (checkpointId: string) => void
  onRealSweep: (checkpointId: string) => void
  onImport: (checkpointId: string, file: File) => void
  onFileIncident: (sweepId: string, hashedId: string, category: string) => void
  onToast: (message: string) => void
}

export function SignalSweepCard({
  checkpoint,
  baseline,
  sweeps,
  shiftStatus,
  busy,
  onSimulatedSweep,
  onRealSweep,
  onImport,
  onFileIncident,
  onToast,
}: SignalSweepCardProps) {
  const [capability] = useState<BleCapability>(() => detectBleCapability())
  const fileRef = useRef<HTMLInputElement>(null)
  const latest = sweeps.find((sweep) => sweep.checkpointId === checkpoint.id) ?? null
  const canSweep = shiftStatus === 'active'
  const flaggedCategories = new Set(latest?.devices.filter((device) => device.flagged).map((device) => device.category))

  return (
    <div className="mt-4 rounded-xl border border-line bg-ink p-3" data-testid={`signal-sweep-${checkpoint.id}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mute">Signal sweep</p>
      <p className="mt-1 text-sm text-paper">
        Sweep Bluetooth Low Energy (BLE), Wi-Fi, cellular, and radio frequency (RF) signals at this checkpoint.
      </p>
      <p className="mt-2 text-xs text-mute" data-testid={`signal-mode-${checkpoint.id}`}>
        Mode: {latest ? modeLabel(latest.mode) : 'Simulated sweep by default'} · {capability.summary}
      </p>
      <p className="mt-2 text-xs text-mute">{SIGNAL_HONEST_NOTE}</p>

      <div className="mt-3">
        <p className="text-[11px] uppercase tracking-[0.14em] text-mute">Known-signal baseline</p>
        <ul className="mt-1 space-y-1">
          {baseline.map((device) => (
            <li key={`${device.category}-${device.hashedId}`} className="font-mono text-[11px] text-cyan">
              {categoryLabel(device.category)} · {device.name} · {device.hashedId}
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          data-testid={`signal-simulated-${checkpoint.id}`}
          disabled={!canSweep || busy}
          onClick={() => onSimulatedSweep(checkpoint.id)}
          className="min-h-12 rounded-xl border border-amber bg-amber/10 px-3 text-sm font-semibold text-amber disabled:border-line disabled:text-mute"
        >
          {busy ? 'Sweep running…' : 'Run simulated signal sweep'}
        </button>
        {capability.leScan ? (
          <button
            type="button"
            data-testid={`signal-real-${checkpoint.id}`}
            disabled={!canSweep || busy}
            onClick={() => onRealSweep(checkpoint.id)}
            className="min-h-12 rounded-xl border border-cyan bg-cyan/10 px-3 text-sm font-semibold text-cyan disabled:border-line disabled:text-mute"
          >
            Run real Bluetooth scan
          </button>
        ) : null}
        <button
          type="button"
          data-testid={`signal-import-${checkpoint.id}`}
          disabled={!canSweep || busy}
          onClick={() => fileRef.current?.click()}
          className="min-h-12 rounded-xl border border-line bg-panel px-3 text-sm font-semibold text-paper disabled:text-mute"
        >
          Import CSV or JSON readings
        </button>
        <button
          type="button"
          data-testid={`signal-sample-${checkpoint.id}`}
          onClick={() => {
            downloadText(`rover-post-signals-${stampForFile()}.csv`, sampleSignalCsv(), 'text/csv')
            downloadText(`rover-post-signals-${stampForFile()}.json`, sampleSignalJson(), 'application/json')
            onToast('Downloaded sample signal files')
          }}
          className="min-h-12 rounded-xl border border-ok bg-ok/10 px-3 text-sm font-semibold text-ok"
        >
          Download sample files
        </button>
        <input
          ref={fileRef}
          data-testid={`signal-file-${checkpoint.id}`}
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onImport(checkpoint.id, file)
            event.target.value = ''
          }}
        />
      </div>
      {!canSweep ? (
        <p className="mt-2 text-xs text-amber">Set shift status to Active to run a sweep.</p>
      ) : null}

      {latest ? (
        <div className="mt-3 space-y-2" data-testid={`signal-results-${checkpoint.id}`}>
          <p className="text-xs text-mute">
            Last sweep · {modeLabel(latest.mode)} · {formatClock(latest.timestamp)}
          </p>
          <p className="text-xs text-paper">{latest.modeNote}</p>
          <p className="text-xs text-mute">
            Flagged categories: {flaggedCategories.size ? [...flaggedCategories].map((item) => categoryLabel(item)).join(', ') : 'none'}
          </p>
          {latest.devices.some((device) => device.flagged) ? (
            <section className="space-y-2" data-testid={`signal-flagged-summary-${checkpoint.id}`}>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-crit">Flagged findings</h4>
              {latest.devices.filter((device) => device.flagged).map((device) => (
                <article
                  key={`flag-${latest.id}-${device.category}-${device.hashedId}`}
                  className="rounded-lg border border-crit/50 bg-crit/10 p-3"
                  data-testid={`signal-flagged-${checkpoint.id}-${device.category}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-paper">
                      {categoryLabel(device.category)} · {device.name}
                    </p>
                    <p className="text-[11px] uppercase tracking-wide text-crit">Flagged · {device.suspicionScore}</p>
                  </div>
                  <p className="mt-1 text-[11px] text-mute">Produced by {modeLabel(device.mode)}</p>
                  <p className="mt-1 font-mono text-[11px] text-cyan">Hashed ID {device.hashedId}</p>
                  <p className="mt-1 text-xs text-mute">
                    Strength {device.rssi} · {device.proximity} · band {device.band}
                  </p>
                  <p className="mt-1 text-xs text-mute">{device.reasons.join(' · ')}</p>
                  {!latest.incidentId ? (
                    <button
                      type="button"
                      data-testid={`signal-file-incident-${checkpoint.id}`}
                      onClick={() => onFileIncident(latest.id, device.hashedId, device.category)}
                      className="mt-3 min-h-11 w-full rounded-lg border border-crit px-3 text-sm font-semibold text-crit"
                    >
                      File incident for this finding
                    </button>
                  ) : (
                    <p className="mt-2 text-xs text-amber">Incident {latest.incidentId} filed from this sweep.</p>
                  )}
                </article>
              ))}
            </section>
          ) : null}
          {SIGNAL_CATEGORIES.map((category) => {
            const devices = latest.devices.filter((device) => device.category === category.id)
            if (devices.length === 0) return null
            return (
              <section key={category.id} className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-amber">{category.label}</h4>
                {devices.map((device) => (
                  <article
                    key={`${latest.id}-${device.category}-${device.hashedId}`}
                    className={`rounded-lg border p-3 ${
                      device.flagged ? 'border-crit/50 bg-crit/10' : 'border-line bg-panel'
                    }`}
                    data-testid={`signal-device-${checkpoint.id}-${device.category}-${device.hashedId}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-paper">{device.name}</p>
                      <p className={`text-[11px] uppercase tracking-wide ${device.flagged ? 'text-crit' : 'text-ok'}`}>
                        {device.flagged ? `Flagged · ${device.suspicionScore}` : `Baseline · ${device.suspicionScore}`}
                      </p>
                    </div>
                    <p className="mt-1 text-[11px] text-mute">Produced by {modeLabel(device.mode)}</p>
                    <p className="mt-1 font-mono text-[11px] text-cyan">Hashed ID {device.hashedId}</p>
                    <p className="mt-1 text-xs text-mute">
                      Strength {device.rssi} · {device.proximity} · band {device.band}
                    </p>
                    {device.category === 'ble' ? (
                      <p className="mt-1 text-xs text-mute">
                        Received signal strength indicator (RSSI) {device.rssi} dBm
                      </p>
                    ) : null}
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
                        data-testid={`signal-file-incident-${checkpoint.id}`}
                        onClick={() => onFileIncident(latest.id, device.hashedId, device.category)}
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
              </section>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
