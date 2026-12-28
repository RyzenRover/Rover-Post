import { useEffect, useMemo, useState } from 'react'
import { IncidentPanel } from './components/IncidentPanel'
import { KpiStrip } from './components/KpiStrip'
import { PatrolPanel } from './components/PatrolPanel'
import { SiemPanel } from './components/SiemPanel'
import { TopBar } from './components/TopBar'
import { blankCheckpoints, createSeedState } from './data/seed'
import {
  incidentId,
  incidentStatusKey,
  nowIso,
  shiftAction,
  toSiemSeverity,
} from './lib/format'
import { computeKpis } from './lib/kpis'
import { buildSiemEvent, shiftSeverity, tagSeverity } from './lib/siem'
import { clearState, loadState, saveState } from './lib/storage'
import type {
  AppState,
  CheckpointTag,
  IncidentCategory,
  IncidentStatus,
  Severity,
  ShiftStatus,
  TabId,
} from './types'

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'patrol', label: 'Patrol' },
  { id: 'incidents', label: 'Incidents' },
  { id: 'siem', label: 'SIEM' },
]

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState())
  const [tab, setTab] = useState<TabId>('patrol')
  const [toast, setToast] = useState<string | null>(null)
  const [draftTags, setDraftTags] = useState<Record<string, CheckpointTag>>({})
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({})

  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const kpis = useMemo(() => computeKpis(state), [state])

  function showToast(message: string) {
    setToast(message)
  }

  function handleShiftChange(next: ShiftStatus) {
    setState((current) => {
      if (current.shiftStatus === next) return current
      const timestamp = nowIso()
      const action = shiftAction(current.shiftStatus, next)
      const event = buildSiemEvent({
        seq: current.nextEventSeq,
        timestamp,
        event_type: 'shift_toggle',
        severity: shiftSeverity(next),
        officer: current.officer,
        zone: 'Post Desk',
        status: next,
        details: {
          previous_status: current.shiftStatus,
          new_status: next,
          action,
          officer_name: current.officer.name,
          post_id: current.officer.postId,
        },
      })
      return {
        ...current,
        shiftStatus: next,
        nextEventSeq: current.nextEventSeq + 1,
        shiftLog: [
          {
            id: event.event_id,
            timestamp,
            previousStatus: current.shiftStatus,
            newStatus: next,
            action,
          },
          ...current.shiftLog,
        ],
        events: [...current.events, event],
      }
    })
    showToast(`Shift set to ${next.replace('_', ' ')}`)
  }

  function handleCheckIn(checkpointId: string) {
    setState((current) => {
      if (current.shiftStatus !== 'active') return current
      const checkpoint = current.checkpoints.find((item) => item.id === checkpointId)
      if (!checkpoint || checkpoint.checkedInAt) return current
      const timestamp = nowIso()
      const tag = draftTags[checkpointId] ?? 'All Clear'
      const note = (draftNotes[checkpointId] ?? '').trim()
      const event = buildSiemEvent({
        seq: current.nextEventSeq,
        timestamp,
        event_type: 'checkpoint_checkin',
        severity: tagSeverity(tag),
        officer: current.officer,
        zone: checkpoint.zone,
        status: 'checked_in',
        details: {
          checkpoint_id: checkpoint.id,
          checkpoint_name: checkpoint.name,
          tag,
          note,
          tour_number: current.tourNumber,
          officer_name: current.officer.name,
          post_id: current.officer.postId,
        },
      })
      return {
        ...current,
        nextEventSeq: current.nextEventSeq + 1,
        checkpoints: current.checkpoints.map((item) =>
          item.id === checkpointId
            ? { ...item, checkedInAt: timestamp, tag, note, eventId: event.event_id }
            : item,
        ),
        events: [...current.events, event],
      }
    })
    showToast('Checkpoint checked in')
  }

  function handleUpdateChecked(checkpointId: string, tag: CheckpointTag, note: string) {
    setState((current) => {
      const checkpoint = current.checkpoints.find((item) => item.id === checkpointId)
      if (!checkpoint?.checkedInAt || !checkpoint.eventId) return current
      return {
        ...current,
        checkpoints: current.checkpoints.map((item) =>
          item.id === checkpointId ? { ...item, tag, note } : item,
        ),
        events: current.events.map((event) =>
          event.event_id === checkpoint.eventId
            ? {
                ...event,
                severity: tagSeverity(tag),
                details: {
                  ...event.details,
                  tag,
                  note,
                },
              }
            : event,
        ),
      }
    })
  }

  function handleNextTour() {
    setState((current) => ({
      ...current,
      tourNumber: current.tourNumber + 1,
      checkpoints: blankCheckpoints(),
    }))
    setDraftTags({})
    setDraftNotes({})
    showToast('Next tour started')
  }

  function handleIncidentSubmit(input: {
    category: IncidentCategory
    severity: Severity
    zone: string
    narrative: string
  }) {
    setState((current) => {
      if (current.shiftStatus === 'off_duty') return current
      const timestamp = nowIso()
      const id = incidentId(current.nextIncidentSeq)
      const event = buildSiemEvent({
        seq: current.nextEventSeq,
        timestamp,
        event_type: 'incident_report',
        severity: toSiemSeverity(input.severity),
        officer: current.officer,
        zone: input.zone,
        status: 'open',
        details: {
          incident_id: id,
          category: input.category,
          severity: input.severity,
          narrative: input.narrative,
          officer_name: current.officer.name,
          post_id: current.officer.postId,
        },
      })
      return {
        ...current,
        nextIncidentSeq: current.nextIncidentSeq + 1,
        nextEventSeq: current.nextEventSeq + 1,
        incidents: [
          {
            id,
            createdAt: timestamp,
            category: input.category,
            severity: input.severity,
            zone: input.zone,
            narrative: input.narrative,
            status: 'Open',
            officerId: current.officer.badgeId,
            eventId: event.event_id,
          },
          ...current.incidents,
        ],
        events: [...current.events, event],
      }
    })
    showToast('Incident submitted')
  }

  function handleIncidentStatus(id: string, status: IncidentStatus) {
    setState((current) => {
      const incident = current.incidents.find((item) => item.id === id)
      if (!incident || incident.status === status) return current
      const timestamp = nowIso()
      const event = buildSiemEvent({
        seq: current.nextEventSeq,
        timestamp,
        event_type: 'incident_status',
        severity: toSiemSeverity(incident.severity),
        officer: current.officer,
        zone: incident.zone,
        status: incidentStatusKey(status),
        details: {
          incident_id: incident.id,
          previous_status: incidentStatusKey(incident.status),
          new_status: incidentStatusKey(status),
          category: incident.category,
          officer_name: current.officer.name,
          post_id: current.officer.postId,
        },
      })
      return {
        ...current,
        nextEventSeq: current.nextEventSeq + 1,
        incidents: current.incidents.map((item) =>
          item.id === id ? { ...item, status } : item,
        ),
        events: [...current.events, event],
      }
    })
  }

  function handleReset() {
    clearState()
    const seed = createSeedState()
    setState(seed)
    setDraftTags({})
    setDraftNotes({})
    setTab('patrol')
    showToast('Sample shift restored')
  }

  return (
    <div className="min-h-svh pb-24 md:pb-8">
      <TopBar
        officer={state.officer}
        shiftStatus={state.shiftStatus}
        shiftLog={state.shiftLog}
        onShiftChange={handleShiftChange}
      />

      <main className="mx-auto flex max-w-7xl flex-col gap-4 px-3 py-4 sm:px-5">
        <KpiStrip kpis={kpis} />

        <nav className="hidden gap-2 md:flex" aria-label="Dashboard sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`min-h-12 flex-1 rounded-xl border px-4 text-sm font-semibold uppercase tracking-wide ${
                tab === item.id
                  ? 'border-amber bg-amber/15 text-amber'
                  : 'border-line bg-panel text-mute'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {tab === 'patrol' ? (
          <PatrolPanel
            checkpoints={state.checkpoints}
            tourNumber={state.tourNumber}
            shiftStatus={state.shiftStatus}
            draftTags={draftTags}
            draftNotes={draftNotes}
            onDraftTag={(id, tag) => setDraftTags((current) => ({ ...current, [id]: tag }))}
            onDraftNote={(id, note) => setDraftNotes((current) => ({ ...current, [id]: note }))}
            onCheckIn={handleCheckIn}
            onUpdateChecked={handleUpdateChecked}
            onNextTour={handleNextTour}
          />
        ) : null}

        {tab === 'incidents' ? (
          <IncidentPanel
            incidents={state.incidents}
            nextId={incidentId(state.nextIncidentSeq)}
            shiftStatus={state.shiftStatus}
            onSubmit={handleIncidentSubmit}
            onStatusChange={handleIncidentStatus}
          />
        ) : null}

        {tab === 'siem' ? <SiemPanel events={state.events} onToast={showToast} /> : null}

        <footer className="flex flex-wrap items-center justify-between gap-2 pb-4 text-xs text-mute">
          <p>Synthetic sample data for Northline Campus. Stored in this browser only.</p>
          <button
            type="button"
            data-testid="reset-sample"
            onClick={handleReset}
            className="min-h-11 rounded-lg border border-line px-3 text-xs font-semibold text-mute"
          >
            Restore sample shift
          </button>
        </footer>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 px-3 py-2 backdrop-blur md:hidden"
        aria-label="Mobile sections"
      >
        <div className="grid grid-cols-3 gap-2">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`mobile-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`min-h-12 rounded-xl border text-sm font-semibold uppercase tracking-wide ${
                tab === item.id
                  ? 'border-amber bg-amber/15 text-amber'
                  : 'border-line bg-panel text-mute'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </nav>

      {toast ? (
        <div
          data-testid="toast"
          className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber/40 bg-panel px-4 py-2 text-sm text-paper shadow-lg md:bottom-6"
        >
          {toast}
        </div>
      ) : null}
    </div>
  )
}
