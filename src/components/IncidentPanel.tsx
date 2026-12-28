import { useMemo, useState } from 'react'
import type {
  Incident,
  IncidentCategory,
  IncidentStatus,
  Severity,
  ShiftStatus,
} from '../types'
import { INCIDENT_CATEGORIES, INCIDENT_STATUSES, SEVERITIES, ZONES } from '../types'
import { formatClock } from '../lib/format'

interface IncidentPanelProps {
  incidents: Incident[]
  nextId: string
  shiftStatus: ShiftStatus
  onSubmit: (input: {
    category: IncidentCategory
    severity: Severity
    zone: string
    narrative: string
  }) => void
  onStatusChange: (id: string, status: IncidentStatus) => void
}

export function IncidentPanel({
  incidents,
  nextId,
  shiftStatus,
  onSubmit,
  onStatusChange,
}: IncidentPanelProps) {
  const [category, setCategory] = useState<IncidentCategory>('Access Control')
  const [severity, setSeverity] = useState<Severity>('Medium')
  const [zone, setZone] = useState<string>('Main Lobby')
  const [narrative, setNarrative] = useState('')
  const [filterCategory, setFilterCategory] = useState<'All' | IncidentCategory>('All')
  const [filterSeverity, setFilterSeverity] = useState<'All' | Severity>('All')
  const [filterStatus, setFilterStatus] = useState<'All' | IncidentStatus>('All')
  const [query, setQuery] = useState('')
  const canFile = shiftStatus !== 'off_duty'

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return incidents.filter((incident) => {
      if (filterCategory !== 'All' && incident.category !== filterCategory) return false
      if (filterSeverity !== 'All' && incident.severity !== filterSeverity) return false
      if (filterStatus !== 'All' && incident.status !== filterStatus) return false
      if (!needle) return true
      return (
        incident.id.toLowerCase().includes(needle) ||
        incident.narrative.toLowerCase().includes(needle) ||
        incident.zone.toLowerCase().includes(needle) ||
        incident.category.toLowerCase().includes(needle)
      )
    })
  }, [filterCategory, filterSeverity, filterStatus, incidents, query])

  return (
    <section className="space-y-4">
      <form
        className="rounded-xl border border-line bg-panel p-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!canFile || narrative.trim().length < 8) return
          onSubmit({ category, severity, zone, narrative: narrative.trim() })
          setNarrative('')
        }}
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
              Incident report
            </p>
            <h2 className="text-lg font-semibold text-paper">File a new incident</h2>
          </div>
          <p className="font-mono text-sm text-amber" data-testid="next-incident-id">
            {nextId}
          </p>
        </div>

        {!canFile ? (
          <p className="mt-3 rounded-lg border border-amber/40 bg-amber/10 px-3 py-2 text-sm text-amber">
            Clock in before filing an incident.
          </p>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="text-xs uppercase tracking-[0.14em] text-mute">
            Category
            <select
              data-testid="incident-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as IncidentCategory)}
              className="mt-1 min-h-12 w-full rounded-lg border border-line bg-ink px-3 text-sm text-paper"
            >
              {INCIDENT_CATEGORIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="text-xs uppercase tracking-[0.14em] text-mute">
            Severity
            <select
              data-testid="incident-severity"
              value={severity}
              onChange={(event) => setSeverity(event.target.value as Severity)}
              className="mt-1 min-h-12 w-full rounded-lg border border-line bg-ink px-3 text-sm text-paper"
            >
              {SEVERITIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="text-xs uppercase tracking-[0.14em] text-mute">
            Zone
            <select
              data-testid="incident-zone"
              value={zone}
              onChange={(event) => setZone(event.target.value)}
              className="mt-1 min-h-12 w-full rounded-lg border border-line bg-ink px-3 text-sm text-paper"
            >
              {ZONES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-3 block text-xs uppercase tracking-[0.14em] text-mute">
          Narrative
          <textarea
            data-testid="incident-narrative"
            value={narrative}
            onChange={(event) => setNarrative(event.target.value)}
            rows={3}
            placeholder="What happened, where, and what you did."
            className="mt-1 w-full rounded-lg border border-line bg-ink px-3 py-3 text-sm text-paper placeholder:text-mute/70"
          />
        </label>

        <button
          type="submit"
          data-testid="incident-submit"
          disabled={!canFile || narrative.trim().length < 8}
          className="mt-3 min-h-14 w-full rounded-xl bg-amber text-base font-bold uppercase tracking-wide text-ink disabled:cursor-not-allowed disabled:bg-line disabled:text-mute"
        >
          Submit incident
        </button>
      </form>

      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold text-paper">Live incident feed</h2>
          <p className="font-mono text-xs text-mute" data-testid="incident-feed-count">
            {filtered.length} shown
          </p>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select
            data-testid="incident-filter-category"
            value={filterCategory}
            onChange={(event) =>
              setFilterCategory(event.target.value as 'All' | IncidentCategory)
            }
            className="min-h-12 rounded-lg border border-line bg-ink px-3 text-sm text-paper"
          >
            <option>All</option>
            {INCIDENT_CATEGORIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            data-testid="incident-filter-severity"
            value={filterSeverity}
            onChange={(event) => setFilterSeverity(event.target.value as 'All' | Severity)}
            className="min-h-12 rounded-lg border border-line bg-ink px-3 text-sm text-paper"
          >
            <option>All</option>
            {SEVERITIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            data-testid="incident-filter-status"
            value={filterStatus}
            onChange={(event) =>
              setFilterStatus(event.target.value as 'All' | IncidentStatus)
            }
            className="min-h-12 rounded-lg border border-line bg-ink px-3 text-sm text-paper"
          >
            <option>All</option>
            {INCIDENT_STATUSES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <input
            data-testid="incident-filter-query"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search ID, zone, narrative"
            className="min-h-12 rounded-lg border border-line bg-ink px-3 text-sm text-paper placeholder:text-mute/70"
          />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm" data-testid="incident-table">
            <thead className="text-[11px] uppercase tracking-[0.14em] text-mute">
              <tr className="border-b border-line">
                <th className="px-2 py-2 font-semibold">ID</th>
                <th className="px-2 py-2 font-semibold">Time</th>
                <th className="px-2 py-2 font-semibold">Category</th>
                <th className="px-2 py-2 font-semibold">Severity</th>
                <th className="px-2 py-2 font-semibold">Zone</th>
                <th className="px-2 py-2 font-semibold">Status</th>
                <th className="px-2 py-2 font-semibold">Narrative</th>
                <th className="px-2 py-2 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((incident) => (
                <tr
                  key={incident.id}
                  className="border-b border-line/70 align-top"
                  data-testid={`incident-row-${incident.id}`}
                >
                  <td className="px-2 py-3 font-mono text-amber">{incident.id}</td>
                  <td className="px-2 py-3 font-mono text-xs text-mute">
                    {formatClock(incident.createdAt)}
                  </td>
                  <td className="px-2 py-3">{incident.category}</td>
                  <td className="px-2 py-3">
                    <SeverityPill severity={incident.severity} />
                  </td>
                  <td className="px-2 py-3">{incident.zone}</td>
                  <td className="px-2 py-3">{incident.status}</td>
                  <td className="max-w-xs px-2 py-3 text-mute">{incident.narrative}</td>
                  <td className="px-2 py-3">
                    {incident.status !== 'Closed' ? (
                      <div className="flex flex-col gap-2">
                        {incident.status === 'Open' ? (
                          <button
                            type="button"
                            data-testid={`ack-${incident.id}`}
                            onClick={() => onStatusChange(incident.id, 'Acknowledged')}
                            className="min-h-11 rounded-lg border border-cyan px-3 text-xs font-semibold text-cyan"
                          >
                            Ack
                          </button>
                        ) : null}
                        <button
                          type="button"
                          data-testid={`close-${incident.id}`}
                          onClick={() => onStatusChange(incident.id, 'Closed')}
                          className="min-h-11 rounded-lg border border-ok px-3 text-xs font-semibold text-ok"
                        >
                          Close
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-mute">Closed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

function SeverityPill({ severity }: { severity: Severity }) {
  const tone =
    severity === 'Critical'
      ? 'border-crit/50 bg-crit/15 text-crit'
      : severity === 'High'
        ? 'border-bad/50 bg-bad/15 text-bad'
        : severity === 'Medium'
          ? 'border-amber/50 bg-amber/15 text-amber'
          : 'border-line bg-panel-2 text-mute'
  return (
    <span className={`inline-flex rounded-full border px-2 py-1 text-xs font-semibold ${tone}`}>
      {severity}
    </span>
  )
}
