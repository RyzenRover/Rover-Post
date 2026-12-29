import type { Checkpoint, CheckpointTag, KnownSignal, ShiftStatus, SignalSweep } from '../types'
import { CHECKPOINT_TAGS } from '../types'
import { formatClock } from '../lib/format'
import { SignalSweepCard } from './SignalSweepCard'

interface PatrolPanelProps {
  checkpoints: Checkpoint[]
  tourNumber: number
  shiftStatus: ShiftStatus
  draftTags: Record<string, CheckpointTag>
  draftNotes: Record<string, string>
  knownSignals: KnownSignal[]
  signalSweeps: SignalSweep[]
  sweepBusyId: string | null
  onDraftTag: (id: string, tag: CheckpointTag) => void
  onDraftNote: (id: string, note: string) => void
  onCheckIn: (id: string) => void
  onUpdateChecked: (id: string, tag: CheckpointTag, note: string) => void
  onNextTour: () => void
  onSimulatedSweep: (checkpointId: string) => void
  onRealSweep: (checkpointId: string) => void
  onImportSweep: (checkpointId: string, file: File) => void
  onFileSignalIncident: (sweepId: string, hashedId: string, category: string) => void
  onToast: (message: string) => void
}

export function PatrolPanel({
  checkpoints,
  tourNumber,
  shiftStatus,
  draftTags,
  draftNotes,
  knownSignals,
  signalSweeps,
  sweepBusyId,
  onDraftTag,
  onDraftNote,
  onCheckIn,
  onUpdateChecked,
  onNextTour,
  onSimulatedSweep,
  onRealSweep,
  onImportSweep,
  onFileSignalIncident,
  onToast,
}: PatrolPanelProps) {
  const checked = checkpoints.filter((checkpoint) => checkpoint.checkedInAt).length
  const pct = Math.round((checked / checkpoints.length) * 100)
  const canPatrol = shiftStatus === 'active'

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-line bg-panel p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mute">
              Guard-tour route
            </p>
            <h2 className="text-lg font-semibold text-paper">Tour {tourNumber} checkpoints</h2>
          </div>
          <p className="font-mono text-sm text-cyan" data-testid="tour-progress-label">
            {checked}/{checkpoints.length} checked · {pct}%
          </p>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-panel-2">
          <div
            className="h-full rounded-full bg-cyan transition-all"
            style={{ width: `${pct}%` }}
            data-testid="tour-progress-bar"
          />
        </div>
        {!canPatrol ? (
          <p className="mt-3 rounded-lg border border-amber/40 bg-amber/10 px-3 py-2 text-sm text-amber">
            Set shift status to Active to record checkpoint check-ins.
          </p>
        ) : null}
        {pct === 100 ? (
          <button
            type="button"
            data-testid="next-tour"
            onClick={onNextTour}
            className="mt-3 min-h-12 w-full rounded-xl border border-cyan bg-cyan/10 px-4 text-sm font-semibold text-cyan"
          >
            Begin next tour
          </button>
        ) : null}
      </div>

      <ol className="space-y-3">
        {checkpoints.map((checkpoint) => {
          const selectedTag = checkpoint.checkedInAt
            ? (checkpoint.tag ?? 'All Clear')
            : (draftTags[checkpoint.id] ?? 'All Clear')
          const note = checkpoint.checkedInAt
            ? checkpoint.note
            : (draftNotes[checkpoint.id] ?? '')

          return (
            <li
              key={checkpoint.id}
              className="rounded-xl border border-line bg-panel p-4"
              data-testid={`checkpoint-${checkpoint.id}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-mute">
                    Stop {checkpoint.order}
                  </p>
                  <h3 className="text-lg font-semibold text-paper">{checkpoint.name}</h3>
                </div>
                {checkpoint.checkedInAt ? (
                  <span className="rounded-full border border-ok/40 bg-ok/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-ok">
                    Checked in
                  </span>
                ) : (
                  <span className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-mute">
                    Pending
                  </span>
                )}
              </div>

              {checkpoint.checkedInAt ? (
                <p
                  className="mt-2 font-mono text-xs text-cyan"
                  data-testid={`checkpoint-time-${checkpoint.id}`}
                >
                  {checkpoint.checkedInAt}
                  <span className="ml-2 text-mute">({formatClock(checkpoint.checkedInAt)})</span>
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap gap-2">
                {CHECKPOINT_TAGS.map((tag) => {
                  const active = selectedTag === tag
                  return (
                    <button
                      key={tag}
                      type="button"
                      data-testid={`tag-${checkpoint.id}-${tag.replaceAll(' ', '-').toLowerCase()}`}
                      onClick={() => {
                        if (checkpoint.checkedInAt) {
                          onUpdateChecked(checkpoint.id, tag, note)
                        } else {
                          onDraftTag(checkpoint.id, tag)
                        }
                      }}
                      className={`min-h-11 rounded-lg border px-3 text-sm font-medium ${
                        active
                          ? 'border-amber bg-amber/15 text-amber'
                          : 'border-line bg-panel-2 text-mute'
                      }`}
                    >
                      {tag}
                    </button>
                  )
                })}
              </div>

              <label className="mt-3 block text-xs uppercase tracking-[0.14em] text-mute">
                Short note
                <input
                  data-testid={`note-${checkpoint.id}`}
                  value={note}
                  maxLength={140}
                  onChange={(event) => {
                    const value = event.target.value
                    if (checkpoint.checkedInAt) {
                      onUpdateChecked(checkpoint.id, selectedTag, value)
                    } else {
                      onDraftNote(checkpoint.id, value)
                    }
                  }}
                  placeholder="Optional observation"
                  className="mt-1 min-h-12 w-full rounded-lg border border-line bg-ink px-3 text-sm text-paper placeholder:text-mute/70"
                />
              </label>

              {!checkpoint.checkedInAt ? (
                <button
                  type="button"
                  data-testid={`checkin-${checkpoint.id}`}
                  disabled={!canPatrol}
                  onClick={() => onCheckIn(checkpoint.id)}
                  className="mt-3 min-h-14 w-full rounded-xl bg-amber text-base font-bold uppercase tracking-wide text-ink disabled:cursor-not-allowed disabled:bg-line disabled:text-mute"
                >
                  Check in
                </button>
              ) : null}

              <SignalSweepCard
                checkpoint={checkpoint}
                baseline={knownSignals.filter((device) => device.checkpointId === checkpoint.id)}
                sweeps={signalSweeps}
                shiftStatus={shiftStatus}
                busy={sweepBusyId === checkpoint.id}
                onSimulatedSweep={onSimulatedSweep}
                onRealSweep={onRealSweep}
                onImport={onImportSweep}
                onFileIncident={onFileSignalIncident}
                onToast={onToast}
              />
            </li>
          )
        })}
      </ol>
    </section>
  )
}
