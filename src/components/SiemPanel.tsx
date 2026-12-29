import { useMemo, useState } from 'react'
import type {
  EventType,
  HashLink,
  Incident,
  IntegrityReport,
  SiemConnectorId,
  SiemEvent,
  SiemSeverity,
} from '../types'
import { EVENT_TYPES, SIEM_CONNECTORS, SIEM_SEVERITIES } from '../types'
import { connectorExportBody, previewConnector } from '../lib/connectors'
import { copyText, downloadText, stampForFile } from '../lib/format'
import { eventToOcsf } from '../lib/ocsf'
import { eventsToJson, eventsToNdjson } from '../lib/siem'
import { previewIncidentWebhook, type WebhookTarget } from '../lib/webhooks'
import { IntegrityPanel } from './IntegrityPanel'

interface SiemPanelProps {
  events: SiemEvent[]
  incidents: Incident[]
  hashChain: HashLink[]
  connector: SiemConnectorId
  integrity: IntegrityReport | null
  tamperLocked: boolean
  onConnectorChange: (connector: SiemConnectorId) => void
  onVerify: () => void
  onSimulateTamper: () => void
  onToast: (message: string) => void
}

const TARGETS: Array<{ id: WebhookTarget; label: string }> = [
  { id: 'teams', label: 'Microsoft Teams' },
  { id: 'slack', label: 'Slack' },
  { id: 'ticket', label: 'Generic ticketing webhook' },
]

export function SiemPanel({
  events,
  incidents,
  hashChain,
  connector,
  integrity,
  tamperLocked,
  onConnectorChange,
  onVerify,
  onSimulateTamper,
  onToast,
}: SiemPanelProps) {
  const [severity, setSeverity] = useState<'all' | SiemSeverity>('all')
  const [eventType, setEventType] = useState<'all' | EventType>('all')
  const [view, setView] = useState<'native' | 'ocsf'>('native')
  const [webhookTarget, setWebhookTarget] = useState<WebhookTarget>('teams')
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
  const preview = previewConnector(connector, filtered.slice().reverse())
  const selectedIncident =
    selected?.event_type === 'incident_report'
      ? incidents.find((incident) => incident.eventId === selected.event_id) ??
        incidents.find((incident) => incident.id === selected.details.incident_id) ??
        null
      : incidents.find((incident) => incident.status !== 'Closed') ?? incidents[0] ?? null
  const webhook = selectedIncident ? previewIncidentWebhook(webhookTarget, selectedIncident) : null

  async function handleCopy() {
    if (!selected) return
    const payload = view === 'ocsf' ? eventToOcsf(selected) : selected
    await copyText(JSON.stringify(payload, null, 2))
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
    <section className="min-w-0 space-y-4 overflow-x-hidden">
      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
              Security Operations Center telemetry
            </p>
            <h2 className="text-lg font-semibold text-paper">
              Security Information and Event Management (SIEM) event stream
            </h2>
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
            Export newline-delimited JSON
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-panel p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
          SIEM connectors
        </p>
        <h2 className="text-lg font-semibold text-paper">Preview the outbound request</h2>
        <p className="mt-2 text-sm text-mute">
          Choose Splunk HTTP Event Collector, Microsoft Sentinel (Log Analytics), Elastic, or
          syslog in Common Event Format. The demo shows the payload that would be sent.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SIEM_CONNECTORS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`connector-${item.id}`}
              onClick={() => onConnectorChange(item.id)}
              className={`min-h-12 rounded-xl border px-3 text-left text-sm font-semibold ${
                connector === item.id
                  ? 'border-amber bg-amber/15 text-amber'
                  : 'border-line bg-ink text-mute'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-mute">{preview.note}</p>
        <p className="mt-2 break-all font-mono text-xs text-paper">{preview.transport}</p>
        <pre
          data-testid="connector-preview"
          className="mt-3 max-h-80 max-w-full overflow-auto whitespace-pre-wrap break-all rounded-xl border border-line bg-ink p-4 font-mono text-xs leading-5 text-cyan"
        >
          {preview.request}
        </pre>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            data-testid="copy-connector"
            onClick={() => {
              void copyText(preview.request).then(() => onToast(`Copied ${preview.title} request`))
            }}
            className="min-h-12 rounded-xl border border-cyan bg-cyan/10 px-3 text-sm font-semibold text-cyan"
          >
            Copy request
          </button>
          <button
            type="button"
            data-testid="download-connector"
            onClick={() => {
              downloadText(preview.filename, connectorExportBody(connector, filtered.slice().reverse()), preview.mime)
              onToast(`Downloaded ${preview.title} payload`)
            }}
            className="min-h-12 rounded-xl border border-amber bg-amber/10 px-3 text-sm font-semibold text-amber"
          >
            Download payload
          </button>
        </div>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ol className="min-w-0 space-y-2" data-testid="siem-event-list">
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

        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="view-native"
              onClick={() => setView('native')}
              className={`min-h-12 rounded-xl border px-3 text-sm font-semibold ${
                view === 'native' ? 'border-amber bg-amber/15 text-amber' : 'border-line bg-panel text-mute'
              }`}
            >
              Native event
            </button>
            <button
              type="button"
              data-testid="view-ocsf"
              onClick={() => setView('ocsf')}
              className={`min-h-12 rounded-xl border px-3 text-sm font-semibold ${
                view === 'ocsf' ? 'border-amber bg-amber/15 text-amber' : 'border-line bg-panel text-mute'
              }`}
            >
              Open Cybersecurity Schema Framework (OCSF)
            </button>
          </div>
          <pre
            data-testid="siem-event-json"
            className="max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-line bg-panel p-4 font-mono text-xs leading-5 text-cyan"
          >
            {selected
              ? JSON.stringify(view === 'ocsf' ? eventToOcsf(selected) : selected, null, 2)
              : 'No events match the current filters.'}
          </pre>
        </div>
      </div>

      <IntegrityPanel
        events={events}
        hashChain={hashChain}
        report={integrity}
        tamperLocked={tamperLocked}
        onVerify={onVerify}
        onSimulateTamper={onSimulateTamper}
      />

      {selectedIncident && webhook ? (
        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
            Webhook and Application Programming Interface (API) preview
          </p>
          <h2 className="text-lg font-semibold text-paper">
            Incident payload for {selectedIncident.id}
          </h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {TARGETS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`incident-webhook-${item.id}`}
                onClick={() => setWebhookTarget(item.id)}
                className={`min-h-12 rounded-xl border px-3 text-sm font-semibold ${
                  webhookTarget === item.id
                    ? 'border-amber bg-amber/15 text-amber'
                    : 'border-line bg-ink text-mute'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-mute">{webhook.note}</p>
          <pre
            data-testid="incident-webhook-payload"
            className="mt-3 max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-line bg-ink p-4 font-mono text-xs leading-5 text-cyan"
          >
            {webhook.payload}
          </pre>
          <button
            type="button"
            data-testid="copy-incident-webhook"
            onClick={() => {
              void copyText(webhook.payload).then(() => onToast(`Copied ${webhook.title} payload`))
            }}
            className="mt-3 min-h-12 w-full rounded-xl border border-cyan bg-cyan/10 px-3 text-sm font-semibold text-cyan"
          >
            Copy payload
          </button>
        </div>
      ) : null}
    </section>
  )
}
