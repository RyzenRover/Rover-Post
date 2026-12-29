import type { Officer, ShiftLogEntry, ShiftStatus } from '../types'
import { formatClock, shiftLabel } from '../lib/format'

interface TopBarProps {
  officer: Officer
  shiftStatus: ShiftStatus
  shiftLog: ShiftLogEntry[]
  onShiftChange: (status: ShiftStatus) => void
}

const STATUSES: ShiftStatus[] = ['active', 'break', 'off_duty']

export function TopBar({
  officer,
  shiftStatus,
  shiftLog,
  onShiftChange,
}: TopBarProps) {
  const latest = shiftLog[0]

  return (
    <header className="z-30 border-b border-line bg-ink/95 backdrop-blur md:sticky md:top-0">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-3 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="Rover Post"
              data-testid="app-logo"
              className="h-12 w-12 shrink-0 rounded-lg border border-line bg-ink object-cover sm:h-14 sm:w-14"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-amber">
                Rover Post
              </p>
              <h1 className="truncate text-xl font-semibold text-paper sm:text-2xl">
                {officer.name}
              </h1>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-mute">
                <span className="whitespace-nowrap">
                  Badge <span className="font-mono text-paper">{officer.badgeId}</span>
                </span>
                <span className="text-line">|</span>
                <span className="whitespace-nowrap">
                  Post <span className="font-mono text-paper">{officer.postId}</span>
                </span>
                <span className="text-line">|</span>
                <span className="whitespace-nowrap text-paper">{officer.site}</span>
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-line bg-panel px-3 py-2 text-right">
            <p className="text-[11px] uppercase tracking-[0.18em] text-mute">Shift</p>
            <p
              className={`text-sm font-semibold ${
                shiftStatus === 'active'
                  ? 'text-ok'
                  : shiftStatus === 'break'
                    ? 'text-amber'
                    : 'text-mute'
              }`}
              data-testid="shift-status-label"
            >
              {shiftLabel(shiftStatus)}
            </p>
          </div>
        </div>

        <div
          className="grid grid-cols-3 gap-2"
          role="group"
          aria-label="Shift status"
        >
          {STATUSES.map((status) => {
            const selected = shiftStatus === status
            return (
              <button
                key={status}
                type="button"
                data-testid={`shift-${status.replace('_', '-')}`}
                onClick={() => onShiftChange(status)}
                className={`min-h-12 rounded-xl border px-2 text-sm font-semibold uppercase tracking-wide transition ${
                  selected
                    ? status === 'active'
                      ? 'border-ok bg-ok/15 text-ok'
                      : status === 'break'
                        ? 'border-amber bg-amber/15 text-amber'
                        : 'border-mute bg-panel-2 text-paper'
                    : 'border-line bg-panel text-mute hover:border-cyan hover:text-paper'
                }`}
              >
                {shiftLabel(status)}
              </button>
            )
          })}
        </div>

        {latest ? (
          <p className="break-words text-xs text-mute" data-testid="shift-log-latest">
            Last clock event:{' '}
            <span className="font-mono text-paper">{latest.action.replace('_', ' ')}</span>
            {' · '}
            {shiftLabel(latest.previousStatus)} → {shiftLabel(latest.newStatus)}
            {' · '}
            <span className="font-mono">{formatClock(latest.timestamp)}</span>
          </p>
        ) : null}
      </div>
    </header>
  )
}
