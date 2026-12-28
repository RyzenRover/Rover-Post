import type { IncidentStatus, Severity, ShiftStatus, SiemSeverity } from '../types'

export function nowIso(): string {
  return new Date().toISOString()
}

export function minutesAgoIso(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString()
}

export function formatClock(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function isSameLocalDay(iso: string, now = new Date()): boolean {
  const date = new Date(iso)
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  )
}

export function padSeq(value: number, width: number): string {
  return String(value).padStart(width, '0')
}

export function incidentId(seq: number): string {
  return `RP-2026-${padSeq(seq, 4)}`
}

export function eventId(seq: number): string {
  return `RP-EVT-2026-${padSeq(seq, 6)}`
}

export function shiftLabel(status: ShiftStatus): string {
  if (status === 'active') return 'Active'
  if (status === 'break') return 'Break'
  return 'Off Duty'
}

export function shiftAction(
  previous: ShiftStatus,
  next: ShiftStatus,
): 'clock_in' | 'clock_out' | 'break_start' | 'break_end' | 'status_change' {
  if (next === 'active' && previous === 'off_duty') return 'clock_in'
  if (next === 'off_duty') return 'clock_out'
  if (next === 'break') return 'break_start'
  if (previous === 'break' && next === 'active') return 'break_end'
  return 'status_change'
}

export function toSiemSeverity(severity: Severity): SiemSeverity {
  return severity.toLowerCase() as SiemSeverity
}

export function incidentStatusKey(status: IncidentStatus): string {
  return status.toLowerCase()
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', 'true')
  area.style.position = 'fixed'
  area.style.left = '-9999px'
  document.body.appendChild(area)
  area.select()
  document.execCommand('copy')
  area.remove()
}

export function stampForFile(date = new Date()): string {
  const y = date.getFullYear()
  const m = padSeq(date.getMonth() + 1, 2)
  const d = padSeq(date.getDate(), 2)
  const hh = padSeq(date.getHours(), 2)
  const mm = padSeq(date.getMinutes(), 2)
  return `${y}${m}${d}-${hh}${mm}`
}
