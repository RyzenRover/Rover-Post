import { useMemo, useRef, useState } from 'react'
import type { BadgeEvent, Incident, SiemEvent } from '../types'
import { parseBadgeFile, sampleBadgeCsv, sampleBadgeJson } from '../lib/badges'
import { downloadText, formatClock, stampForFile } from '../lib/format'

interface TimelinePanelProps {
  events: SiemEvent[]
  incidents: Incident[]
  badgeEvents: BadgeEvent[]
  onImport: (events: BadgeEvent[]) => void
  onLoadSample: () => void
  onToast: (message: string) => void
}

type TimelineKind = 'patrol' | 'incident' | 'badge' | 'shift' | 'ble'

interface TimelineItem {
  id: string
  timestamp: string
  kind: TimelineKind
  title: string
  detail: string
  zone: string
}

export function TimelinePanel({
  events,
  incidents,
  badgeEvents,
  onImport,
  onLoadSample,
  onToast,
}: TimelinePanelProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [kind, setKind] = useState<'all' | TimelineKind>('all')

  const items = useMemo(() => {
    const rows: TimelineItem[] = []
    for (const event of events) {
      if (event.event_type === 'checkpoint_checkin') {
        rows.push({
          id: event.event_id,
          timestamp: event.timestamp,
          kind: 'patrol',
          title: `Patrol check-in · ${String(event.details.checkpoint_name ?? event.zone)}`,
          detail: String(event.details.note ?? event.status),
          zone: event.zone,
        })
      } else if (event.event_type === 'ble_sweep' || event.event_type === 'signal_sweep') {
        rows.push({
          id: event.event_id,
          timestamp: event.timestamp,
          kind: 'ble',
          title: `Signal sweep · ${String(event.details.checkpoint_name ?? event.zone)}`,
          detail: `${String(event.details.mode ?? 'simulated')} · ${String(event.details.flagged_count ?? 0)} flagged`,
          zone: event.zone,
        })
      } else if (event.event_type === 'shift_toggle') {
        rows.push({
          id: event.event_id,
          timestamp: event.timestamp,
          kind: 'shift',
          title: `Shift · ${event.status.replace('_', ' ')}`,
          detail: String(event.details.action ?? 'status_change'),
          zone: event.zone,
        })
      }
    }
    for (const incident of incidents) {
      rows.push({
        id: incident.id,
        timestamp: incident.createdAt,
        kind: 'incident',
        title: `${incident.id} · ${incident.category}`,
        detail: incident.narrative,
        zone: incident.zone,
      })
    }
    for (const badge of badgeEvents) {
      rows.push({
        id: badge.id,
        timestamp: badge.timestamp,
        kind: 'badge',
        title: `Badge ${badge.badge_id} · ${badge.result}`,
        detail: `${badge.holder} at ${badge.door} · reader ${badge.reader_status}`,
        zone: badge.zone,
      })
    }
    return rows
      .filter((item) => (kind === 'all' ? true : item.kind === kind))
      .sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp))
  }, [badgeEvents, events, incidents, kind])

  async function handleFile(file: File) {
    try {
      const text = await file.text()
      const parsed = parseBadgeFile(file.name, text)
      onImport(parsed)
      setError(null)
      onToast(`Imported ${parsed.length} badge events`)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not import badge file.'
      setError(message)
    }
  }

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-line bg-panel p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
          Access-control correlation
        </p>
        <h2 className="text-lg font-semibold text-paper">Patrol, incident, and badge timeline</h2>
        <p className="mt-2 text-sm text-mute">
          Import synthetic badge events as comma-separated values (CSV) or JavaScript Object
          Notation (JSON). Holders are fictional passes, not real people or sites.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            data-testid="load-sample-badges"
            onClick={onLoadSample}
            className="min-h-12 rounded-xl border border-amber bg-amber/10 px-3 text-sm font-semibold text-amber"
          >
            Load sample badges
          </button>
          <button
            type="button"
            data-testid="download-sample-csv"
            onClick={() => {
              downloadText(`rover-post-badges-${stampForFile()}.csv`, sampleBadgeCsv(), 'text/csv')
              onToast('Downloaded sample CSV')
            }}
            className="min-h-12 rounded-xl border border-cyan bg-cyan/10 px-3 text-sm font-semibold text-cyan"
          >
            Download sample CSV
          </button>
          <button
            type="button"
            data-testid="download-sample-json"
            onClick={() => {
              downloadText(
                `rover-post-badges-${stampForFile()}.json`,
                sampleBadgeJson(),
                'application/json',
              )
              onToast('Downloaded sample JSON')
            }}
            className="min-h-12 rounded-xl border border-ok bg-ok/10 px-3 text-sm font-semibold text-ok"
          >
            Download sample JSON
          </button>
          <button
            type="button"
            data-testid="import-badges"
            onClick={() => fileRef.current?.click()}
            className="min-h-12 rounded-xl border border-line bg-panel-2 px-3 text-sm font-semibold text-paper"
          >
            Import CSV or JSON
          </button>
          <input
            ref={fileRef}
            data-testid="badge-file-input"
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void handleFile(file)
              event.target.value = ''
            }}
          />
        </div>
        {error ? (
          <p className="mt-3 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">
            {error}
          </p>
        ) : null}
        <div className="mt-3">
          <select
            data-testid="timeline-filter"
            value={kind}
            onChange={(event) => setKind(event.target.value as 'all' | TimelineKind)}
            className="min-h-12 w-full rounded-lg border border-line bg-ink px-3 text-sm text-paper sm:max-w-xs"
          >
            <option value="all">All timeline items</option>
            <option value="patrol">Patrol check-ins</option>
            <option value="incident">Incidents</option>
            <option value="badge">Badge events</option>
            <option value="shift">Shift changes</option>
            <option value="ble">Signal sweeps</option>
          </select>
        </div>
      </div>

      <ol className="space-y-2" data-testid="timeline-list">
        {items.map((item) => (
          <li
            key={`${item.kind}-${item.id}`}
            className="rounded-xl border border-line bg-panel p-3"
            data-testid={`timeline-${item.id}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-amber">
                {item.kind}
              </span>
              <span className="font-mono text-[11px] text-mute">{formatClock(item.timestamp)}</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-paper">{item.title}</p>
            <p className="mt-1 text-sm text-mute">{item.detail}</p>
            <p className="mt-1 text-xs text-cyan">{item.zone}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
