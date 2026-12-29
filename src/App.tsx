import { useEffect, useMemo, useState } from 'react'
import { DetectPanel } from './components/DetectPanel'
import { IncidentPanel } from './components/IncidentPanel'
import { KpiStrip } from './components/KpiStrip'
import { PatrolPanel } from './components/PatrolPanel'
import { RoleSwitcher } from './components/RoleSwitcher'
import { SiemPanel } from './components/SiemPanel'
import { TimelinePanel } from './components/TimelinePanel'
import { TopBar } from './components/TopBar'
import { blankCheckpoints, createSeedState } from './data/seed'
import { createSampleBadgeEvents } from './lib/badges'
import {
  detectBleCapability,
  observationsFromSignals,
  parseSignalFile,
  runRealBleSignalScan,
  runSimulatedSignalSweep,
} from './lib/signal'
import { runDetectionRules } from './lib/detect'
import {
  incidentId,
  incidentStatusKey,
  nowIso,
  shiftAction,
  toSiemSeverity,
} from './lib/format'
import { buildHashChain, chainsMatch, verifyHashChain } from './lib/hash'
import { computeKpis } from './lib/kpis'
import { defaultTabForRole, MOBILE_TAB_LABELS, ROLE_TABS, roleCanSee, TAB_LABELS } from './lib/roles'
import { buildSiemEvent, shiftSeverity, tagSeverity } from './lib/siem'
import { clearState, loadState, saveState, tamperStoredRecord } from './lib/storage'
import type {
  AppState,
  BadgeEvent,
  SignalSweep,
  CheckpointTag,
  DemoRole,
  IncidentCategory,
  IncidentStatus,
  IntegrityReport,
  Severity,
  ShiftStatus,
  SiemConnectorId,
  TabId,
} from './types'

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState())
  const [tab, setTab] = useState<TabId>('patrol')
  const [toast, setToast] = useState<string | null>(null)
  const [draftTags, setDraftTags] = useState<Record<string, CheckpointTag>>({})
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({})
  const [integrity, setIntegrity] = useState<IntegrityReport | null>(null)
  const [sweepBusyId, setSweepBusyId] = useState<string | null>(null)

  const alerts = useMemo(() => runDetectionRules(state), [state])
  const kpis = useMemo(() => computeKpis(state, alerts), [alerts, state])
  const visibleTabs = ROLE_TABS[state.role]
  const activeTab = roleCanSee(state.role, tab) ? tab : defaultTabForRole(state.role)

  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    if (state.tamperLocked) return
    let cancelled = false
    void buildHashChain(state.events).then((chain) => {
      if (cancelled) return
      setState((current) => {
        if (current.tamperLocked) return current
        if (chainsMatch(current.hashChain, chain)) return current
        return { ...current, hashChain: chain }
      })
    })
    return () => {
      cancelled = true
    }
  }, [state.events, state.tamperLocked])

  useEffect(() => {
    if (!state.tamperLocked) return
    void verifyHashChain(state.events, state.hashChain).then(setIntegrity)
  }, [state.events, state.hashChain, state.tamperLocked])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2200)
    return () => window.clearTimeout(timer)
  }, [toast])

  function showToast(message: string) {
    setToast(message)
  }

  function handleRoleChange(role: DemoRole) {
    setState((current) => ({ ...current, role }))
    setTab(defaultTabForRole(role))
    showToast(`Demo role set to ${role === 'soc' ? 'Security Operations Center analyst' : role}`)
  }

  function handleConnectorChange(connector: SiemConnectorId) {
    setState((current) => ({ ...current, connector }))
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
        tamperLocked: false,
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
        tamperLocked: false,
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
        tamperLocked: false,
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
        tamperLocked: false,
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
        tamperLocked: false,
        incidents: current.incidents.map((item) =>
          item.id === id ? { ...item, status } : item,
        ),
        events: [...current.events, event],
      }
    })
  }

  function handleImportBadges(badgeEvents: BadgeEvent[]) {
    setState((current) => ({ ...current, badgeEvents }))
  }

  function handleLoadSampleBadges() {
    setState((current) => ({ ...current, badgeEvents: createSampleBadgeEvents() }))
    showToast('Sample badge events loaded')
  }

  async function handleVerify() {
    const chain =
      state.hashChain.length === state.events.length
        ? state.hashChain
        : await buildHashChain(state.events)
    if (!state.tamperLocked && !chainsMatch(state.hashChain, chain)) {
      setState((current) => ({ ...current, hashChain: chain }))
    }
    const report = await verifyHashChain(state.events, state.tamperLocked ? state.hashChain : chain)
    setIntegrity(report)
    showToast(report.ok ? 'Integrity check passed' : 'Integrity check failed')
  }

  function handleSimulateTamper() {
    const changed = tamperStoredRecord()
    if (!changed) {
      showToast('Could not edit the stored record')
      return
    }
    setState(loadState())
    showToast('Stored record edited without rehashing')
  }

  async function recordSweep(
    checkpointId: string,
    mode: 'simulated' | 'web_bluetooth' | 'imported',
    imported?: Awaited<ReturnType<typeof parseSignalFile>>,
  ) {
    const checkpoint = state.checkpoints.find((item) => item.id === checkpointId)
    if (!checkpoint || state.shiftStatus !== 'active') return
    setSweepBusyId(checkpointId)
    try {
      const devices =
        mode === 'simulated'
          ? await runSimulatedSignalSweep(checkpointId, state.signalSweeps)
          : mode === 'web_bluetooth'
            ? await runRealBleSignalScan(checkpointId, state.signalSweeps)
            : await observationsFromSignals(imported ?? [], checkpointId, state.signalSweeps, 'imported')
      setState((current) => {
        const timestamp = nowIso()
        const flagged = devices.filter((device) => device.flagged)
        const modeNote =
          mode === 'simulated'
            ? 'Simulated signal sweep with synthetic findings for Bluetooth Low Energy, Wi-Fi, cellular, and radio frequency. No live radio scan was performed.'
            : mode === 'web_bluetooth'
              ? 'Real Web Bluetooth scan for Bluetooth Low Energy only. Wi-Fi, cellular, and radio frequency were not scanned by the browser. Identifiers were hashed in this browser.'
              : 'Imported readings from a handheld detector or companion phone app. Identifiers were hashed in this browser.'
        const event = buildSiemEvent({
          seq: current.nextEventSeq,
          timestamp,
          event_type: 'signal_sweep',
          severity: flagged.length ? 'high' : 'info',
          officer: current.officer,
          zone: checkpoint.zone,
          status: flagged.length ? 'flagged' : 'clear',
          details: {
            sweep_id: `SIG-SWEEP-${String(current.signalSweeps.length + 1).padStart(4, '0')}`,
            checkpoint_id: checkpoint.id,
            checkpoint_name: checkpoint.name,
            mode,
            mode_note: modeNote,
            device_count: devices.length,
            flagged_count: flagged.length,
            devices,
            officer_name: current.officer.name,
            post_id: current.officer.postId,
          },
        })
        const sweep: SignalSweep = {
          id: String(event.details.sweep_id),
          checkpointId: checkpoint.id,
          checkpointName: checkpoint.name,
          zone: checkpoint.zone,
          timestamp,
          mode,
          modeNote,
          devices,
          eventId: event.event_id,
          incidentId: null,
        }
        return {
          ...current,
          nextEventSeq: current.nextEventSeq + 1,
          tamperLocked: false,
          signalSweeps: [sweep, ...current.signalSweeps],
          events: [...current.events, event],
        }
      })
      showToast(
        mode === 'simulated'
          ? 'Simulated signal sweep complete'
          : mode === 'web_bluetooth'
            ? 'Real Bluetooth scan complete'
            : 'Imported signal readings',
      )
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Signal sweep failed.'
      showToast(message)
    } finally {
      setSweepBusyId(null)
    }
  }

  async function handleImportSweep(checkpointId: string, file: File) {
    try {
      const readings = await parseSignalFile(file.name, await file.text())
      await recordSweep(checkpointId, 'imported', readings)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not import signal file.'
      showToast(message)
    }
  }

  function handleFileSignalIncident(sweepId: string, hashedId: string, category: string) {
    setState((current) => {
      if (current.shiftStatus === 'off_duty') return current
      const sweep = current.signalSweeps.find((item) => item.id === sweepId)
      const device = sweep?.devices.find((item) => item.hashedId === hashedId && item.category === category)
      if (!sweep || !device || sweep.incidentId) return current
      const timestamp = nowIso()
      const id = incidentId(current.nextIncidentSeq)
      const narrative = `Signal sweep at ${sweep.checkpointName} flagged ${device.category} transmitter ${device.name} (${device.hashedId}). ${device.reasons.join('; ')}. Strength ${device.rssi}, ${device.proximity}, band ${device.band}. Produced by ${device.mode}.`
      const event = buildSiemEvent({
        seq: current.nextEventSeq,
        timestamp,
        event_type: 'incident_report',
        severity: 'high',
        officer: current.officer,
        zone: sweep.zone,
        status: 'open',
        details: {
          incident_id: id,
          category: 'Surveillance Device',
          severity: 'High',
          narrative,
          officer_name: current.officer.name,
          post_id: current.officer.postId,
          sweep_id: sweep.id,
          hashed_id: device.hashedId,
        },
      })
      return {
        ...current,
        nextIncidentSeq: current.nextIncidentSeq + 1,
        nextEventSeq: current.nextEventSeq + 1,
        tamperLocked: false,
        incidents: [
          {
            id,
            createdAt: timestamp,
            category: 'Surveillance Device',
            severity: 'High',
            zone: sweep.zone,
            narrative,
            status: 'Open',
            officerId: current.officer.badgeId,
            eventId: event.event_id,
          },
          ...current.incidents,
        ],
        signalSweeps: current.signalSweeps.map((item) =>
          item.id === sweepId ? { ...item, incidentId: id } : item,
        ),
        events: [...current.events, event],
      }
    })
    showToast('Surveillance incident filed')
  }

  function handleReset() {
    clearState()
    const seed = createSeedState()
    setState(seed)
    setDraftTags({})
    setDraftNotes({})
    setIntegrity(null)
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
        <RoleSwitcher role={state.role} onRoleChange={handleRoleChange} />
        <KpiStrip kpis={kpis} />

        {integrity && !integrity.ok ? (
          <p
            data-testid="integrity-banner"
            className="rounded-xl border border-crit/50 bg-crit/15 px-4 py-3 text-sm text-crit"
          >
            {integrity.message}
          </p>
        ) : null}

        <nav className="hidden gap-2 md:flex" aria-label="Dashboard sections">
          {visibleTabs.map((item) => (
            <button
              key={item}
              type="button"
              data-testid={`tab-${item}`}
              onClick={() => setTab(item)}
              className={`min-h-12 flex-1 rounded-xl border px-4 text-sm font-semibold uppercase tracking-wide ${
                activeTab === item
                  ? 'border-amber bg-amber/15 text-amber'
                  : 'border-line bg-panel text-mute'
              }`}
            >
              {TAB_LABELS[item]}
            </button>
          ))}
        </nav>

        {activeTab === 'patrol' ? (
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
            knownSignals={state.knownSignals}
            signalSweeps={state.signalSweeps}
            sweepBusyId={sweepBusyId}
            onSimulatedSweep={(checkpointId) => void recordSweep(checkpointId, 'simulated')}
            onRealSweep={(checkpointId) => {
              const capability = detectBleCapability()
              if (!capability.leScan) {
                showToast('Real Bluetooth scanning is not available. Simulated sweep remains the default.')
                return
              }
              void recordSweep(checkpointId, 'web_bluetooth')
            }}
            onImportSweep={(checkpointId, file) => void handleImportSweep(checkpointId, file)}
            onFileSignalIncident={handleFileSignalIncident}
            onToast={showToast}
          />
        ) : null}

        {activeTab === 'incidents' ? (
          <IncidentPanel
            incidents={state.incidents}
            nextId={incidentId(state.nextIncidentSeq)}
            shiftStatus={state.shiftStatus}
            onSubmit={handleIncidentSubmit}
            onStatusChange={handleIncidentStatus}
          />
        ) : null}

        {activeTab === 'timeline' ? (
          <TimelinePanel
            events={state.events}
            incidents={state.incidents}
            badgeEvents={state.badgeEvents}
            onImport={handleImportBadges}
            onLoadSample={handleLoadSampleBadges}
            onToast={showToast}
          />
        ) : null}

        {activeTab === 'detect' ? (
          <DetectPanel
            alerts={alerts}
            showWebhooks={state.role === 'soc'}
            onToast={showToast}
          />
        ) : null}

        {activeTab === 'siem' ? (
          <SiemPanel
            events={state.events}
            incidents={state.incidents}
            hashChain={state.hashChain}
            connector={state.connector}
            integrity={integrity}
            tamperLocked={state.tamperLocked}
            onConnectorChange={handleConnectorChange}
            onVerify={() => void handleVerify()}
            onSimulateTamper={handleSimulateTamper}
            onToast={showToast}
          />
        ) : null}

        <footer className="flex flex-wrap items-center justify-between gap-2 pb-4 text-xs text-mute">
          <p>Fictional sample data for Northline Campus. Stored in this browser only.</p>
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
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 px-2 py-2 backdrop-blur md:hidden"
        aria-label="Mobile sections"
      >
        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${visibleTabs.length}, minmax(0, 1fr))` }}
        >
          {visibleTabs.map((item) => (
            <button
              key={item}
              type="button"
              data-testid={`mobile-tab-${item}`}
              onClick={() => setTab(item)}
              aria-label={TAB_LABELS[item]}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 text-[10px] font-semibold uppercase leading-none tracking-normal ${
                activeTab === item
                  ? 'border-amber bg-amber/15 text-amber'
                  : 'border-line bg-panel text-mute'
              }`}
            >
              <TabIcon tab={item} />
              <span>{MOBILE_TAB_LABELS[item]}</span>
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

function TabIcon({ tab }: { tab: TabId }) {
  const common = 'h-4 w-4'
  if (tab === 'patrol') {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </svg>
    )
  }
  if (tab === 'incidents') {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 3 3 20h18L12 3z" />
        <path d="M12 9v5" />
        <path d="M12 17h.01" />
      </svg>
    )
  }
  if (tab === 'timeline') {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M5 5v14" />
        <circle cx="5" cy="8" r="1.5" fill="currentColor" />
        <circle cx="5" cy="16" r="1.5" fill="currentColor" />
        <path d="M10 8h9M10 16h9" />
      </svg>
    )
  }
  if (tab === 'detect') {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 3 4 7v6c0 5 3.5 7.5 8 9 4.5-1.5 8-4 8-9V7l-8-4z" />
      </svg>
    )
  }
  return (
    <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 19V5" />
      <path d="M4 19h16" />
      <path d="M8 15v-4" />
      <path d="M12 15V8" />
      <path d="M16 15v-6" />
    </svg>
  )
}
