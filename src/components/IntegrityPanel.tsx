import type { HashLink, IntegrityReport, SiemEvent } from '../types'
import { shortHash } from '../lib/hash'

interface IntegrityPanelProps {
  events: SiemEvent[]
  hashChain: HashLink[]
  report: IntegrityReport | null
  tamperLocked: boolean
  onVerify: () => void
  onSimulateTamper: () => void
}

export function IntegrityPanel({
  events,
  hashChain,
  report,
  tamperLocked,
  onVerify,
  onSimulateTamper,
}: IntegrityPanelProps) {
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
        Tamper-evident log
      </p>
      <h2 className="text-lg font-semibold text-paper">
        Secure Hash Algorithm 256-bit (SHA-256) chain
      </h2>
      <p className="mt-2 text-sm text-mute">
        Each event is chained to the previous digest with Web Crypto. Verify integrity recomputes
        the chain. Editing a stored record without updating the hashes fails the check.
      </p>
      {tamperLocked ? (
        <p
          data-testid="tamper-banner"
          className="mt-3 rounded-lg border border-crit/50 bg-crit/15 px-3 py-2 text-sm text-crit"
        >
          A stored record was edited. The hash chain no longer matches the event log.
        </p>
      ) : null}
      {report ? (
        <p
          data-testid="integrity-result"
          className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
            report.ok
              ? 'border-ok/40 bg-ok/10 text-ok'
              : 'border-crit/50 bg-crit/15 text-crit'
          }`}
        >
          {report.message}
        </p>
      ) : null}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          data-testid="verify-integrity"
          onClick={onVerify}
          className="min-h-12 rounded-xl border border-ok bg-ok/10 px-3 text-sm font-semibold text-ok"
        >
          Verify integrity
        </button>
        <button
          type="button"
          data-testid="simulate-tamper"
          onClick={onSimulateTamper}
          className="min-h-12 rounded-xl border border-crit bg-crit/10 px-3 text-sm font-semibold text-crit"
        >
          Simulate stored-record edit
        </button>
      </div>
      <ol className="mt-3 max-h-72 space-y-2 overflow-y-auto" data-testid="hash-chain">
        {hashChain.map((link) => {
          const event = events.find((item) => item.event_id === link.event_id)
          const broken = report?.firstBrokenEventId === link.event_id
          return (
            <li
              key={link.event_id}
              className={`rounded-lg border px-3 py-2 ${
                broken ? 'border-crit bg-crit/10' : 'border-line bg-ink'
              }`}
            >
              <p className="font-mono text-xs text-amber">{link.event_id}</p>
              <p className="mt-1 font-mono text-[11px] text-mute">
                prev {shortHash(link.prev_hash)}
              </p>
              <p className="font-mono text-[11px] text-cyan">hash {shortHash(link.event_hash)}</p>
              {event ? <p className="mt-1 text-xs text-mute">{event.event_type}</p> : null}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
