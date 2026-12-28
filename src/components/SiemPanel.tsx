import { useMemo, useState } from 'react'
import type { EventType, SiemEvent, SiemSeverity } from '../types'
import { EVENT_TYPES, SIEM_SEVERITIES } from '../types'
import { copyText, downloadText, stampForFile } from '../lib/format'
import { eventsToJson, eventsToNdjson } from '../lib/siem'

interface SiemPanelProps {
  events: SiemEvent[]
  onToast: (message: string) => void
}

export function SiemPanel({ events, onToast }: SiemPanelProps) {
  const [severity, setSeverity] = useState<'all' | SiemSeverity>('all')
  const [eventType, setEventType] = useState<'all' | EventType>('all')
  const [selectedId, setSelectedId] = useState<string | null>(
    events[events.length - 1]?.event_id ?? null,
  )

  const filtered = useMemo(() => {
    return events
      .filter((event) => (severity === 'all' ? true : event.severity === severity))
      .filter((event) => (eventType === 'all' ? true : event.event_type === eventType))
      .slice()
      .reverse()
  }, [eventType, events, severity])

  const selected =
    filtered.find((event) => event.event_id === selectedId) ?? filtered[0] ?? null

  async function handleCopy() {
    if (!selected) return
    await copyText(JSON.stringify(selected, null, 2))
    onToast(`Copied ${selected.event_id}`)
  }

  function handleExportJson() {
    downloadText(
      `rover-post-siem-${stampForFile()}.json`,
      eventsToJson(filtered),
      'application/json',
    )
    onToast(`Exported ${filtered.length} events as JSON`)
  }

  function handleExportNdjson() {
    downloadText(
      `rover-post-siem-${stampForFile()}.ndjson`,
      eventsToNdjson(filtered),
      'application/x-ndjson',
    )
    onToast(`Exported ${filtered.length} events as NDJSON`)
  }

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
              SOC / GSOC telemetry
            </p>
            <h2 className="text-lg font-semibold text-paper">SIEM-ready event stream</h2>
          </div>
          <p className="font-mono text-xs text-mute" data-testid="siem-count">
            {filtered.length} events
          </p>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <select
            data-testid="siem-filter-severity"
            value={severity}
            onChange={(event) => setSeverity(event.target.value as 'all' | SiemSeverity)}
            className="min-h-12 rounded-lg border border-line bg-ink px-3 text-sm text-paper"
          >
            <option value="all">All severities</option>
            {SIEM_SEVERITIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            data-testid="siem-filter-type"
            value={eventType}
            onChange={(event) => setEventType(event.target.value as 'all' | EventType)}
            className="min-h-12 rounded-lg border border-line bg-ink px-3 text-sm text-paper"
          >
            <option value="all">All event types</option>
            {EVENT_TYPES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <button
            type="button"
            data-testid="copy-event"
            disabled={!selected}
            onClick={() => void handleCopy()}
            className="min-h-12 rounded-xl border border-cyan bg-cyan/10 px-3 text-sm font-semibold text-cyan disabled:border-line disabled:text-mute"
          >
            Copy event
          </button>
          <button
            type="button"
            data-testid="export-json"
            onClick={handleExportJson}
            className="min-h-12 rounded-xl border border-amber bg-amber/10 px-3 text-sm font-semibold text-amber"
          >
            Export .json
          </button>
          <button
            type="button"
            data-testid="export-ndjson"
            onClick={handleExportNdjson}
            className="min-h-12 rounded-xl border border-ok bg-ok/10 px-3 text-sm font-semibold text-ok"
          >
            Export .ndjson
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ol className="space-y-2" data-testid="siem-event-list">
          {filtered.map((event) => {
            const active = selected?.event_id === event.event_id
            return (
              <li key={event.event_id}>
                <button
                  type="button"
                  data-testid={`siem-event-${event.event_id}`}
                  onClick={() => setSelectedId(event.event_id)}
                  className={`w-full rounded-xl border px-3 py-3 text-left ${
                    active ? 'border-amber bg-amber/10' : 'border-line bg-panel'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-amber">{event.event_id}</span>
                    <span className="text-[11px] uppercase tracking-wide text-mute">
                      {event.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-paper">{event.event_type}</p>
                  <p className="mt-1 font-mono text-[11px] text-mute">{event.timestamp}</p>
                  <p className="text-xs text-mute">
                    {event.zone} · {event.status}
                  </p>
                </button>
              </li>
            )
          })}
        </ol>

        <pre
          data-testid="siem-event-json"
          className="overflow-x-auto rounded-xl border border-line bg-panel p-4 font-mono text-xs leading-5 text-cyan"
        >
          {selected ? JSON.stringify(selected, null, 2) : 'No events match the current filters.'}
        </pre>
      </div>
    </section>
  )
}
