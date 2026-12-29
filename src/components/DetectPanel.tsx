import { useState } from 'react'
import type { DetectionAlert } from '../types'
import { DETECTION_RULES } from '../lib/detect'
import { copyText } from '../lib/format'
import { previewAlertWebhook, type WebhookTarget } from '../lib/webhooks'

interface DetectPanelProps {
  alerts: DetectionAlert[]
  showWebhooks: boolean
  onToast: (message: string) => void
}

const TARGETS: Array<{ id: WebhookTarget; label: string }> = [
  { id: 'teams', label: 'Microsoft Teams' },
  { id: 'slack', label: 'Slack' },
  { id: 'ticket', label: 'Generic ticketing webhook' },
]

export function DetectPanel({ alerts, showWebhooks, onToast }: DetectPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(alerts[0]?.id ?? null)
  const [target, setTarget] = useState<WebhookTarget>('teams')
  const selected = alerts.find((alert) => alert.id === selectedId) ?? alerts[0] ?? null
  const webhook = selected ? previewAlertWebhook(target, selected) : null

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-line bg-panel p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
          Local detection engine
        </p>
        <h2 className="text-lg font-semibold text-paper">Physical-security rules</h2>
        <p className="mt-2 text-sm text-mute">
          Rules run in this browser against the current patrol, incident, and badge stream. They
          raise alerts with severity; they do not leave the device.
        </p>
        <ul className="mt-3 space-y-3" data-testid="detection-rules">
          {DETECTION_RULES.map((rule) => (
            <li key={rule.id} className="rounded-xl border border-line bg-ink p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs text-amber">{rule.id}</p>
                <p className="text-[11px] uppercase tracking-wide text-mute">{rule.severity}</p>
              </div>
              <h3 className="mt-1 text-sm font-semibold text-paper">{rule.name}</h3>
              <p className="mt-1 text-sm text-mute">{rule.summary}</p>
              <p className="mt-2 font-mono text-xs leading-5 text-cyan">{rule.logic}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold text-paper">Alerts raised</h2>
          <p className="font-mono text-xs text-mute" data-testid="alert-count">
            {alerts.length} alerts
          </p>
        </div>
        {alerts.length === 0 ? (
          <p className="mt-3 text-sm text-mute">No detection rules are firing on the current stream.</p>
        ) : (
          <ul className="mt-3 space-y-2" data-testid="alert-list">
            {alerts.map((alert) => {
              const active = selected?.id === alert.id
              return (
                <li key={alert.id}>
                  <button
                    type="button"
                    data-testid={`alert-${alert.id}`}
                    onClick={() => setSelectedId(alert.id)}
                    className={`w-full rounded-xl border px-3 py-3 text-left ${
                      active ? 'border-amber bg-amber/10' : 'border-line bg-ink'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs text-amber">{alert.ruleId}</span>
                      <span className="text-[11px] uppercase tracking-wide text-crit">
                        {alert.severity}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-paper">{alert.title}</p>
                    <p className="mt-1 text-sm text-mute">{alert.detail}</p>
                    {alert.relatedEvents.length > 0 ? (
                      <ul className="mt-2 space-y-1" data-testid={`alert-related-${alert.id}`}>
                        {alert.relatedEvents.map((item) => (
                          <li key={item} className="font-mono text-[11px] text-cyan">
                            {item}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="mt-1 text-xs text-cyan">{alert.zone}</p>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {showWebhooks && selected && webhook ? (
        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
            Webhook and Application Programming Interface (API) preview
          </p>
          <h2 className="text-lg font-semibold text-paper">Alert notification payloads</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {TARGETS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`alert-webhook-${item.id}`}
                onClick={() => setTarget(item.id)}
                className={`min-h-12 rounded-xl border px-3 text-sm font-semibold ${
                  target === item.id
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
            data-testid="alert-webhook-payload"
            className="mt-3 max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-line bg-ink p-4 font-mono text-xs leading-5 text-cyan"
          >
            {webhook.payload}
          </pre>
          <button
            type="button"
            data-testid="copy-alert-webhook"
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
