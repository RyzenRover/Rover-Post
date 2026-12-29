import type { BadgeEvent, BadgeResult, ReaderStatus } from '../types'
import { minutesAgoIso } from './format'

const RESULTS: BadgeResult[] = ['granted', 'denied', 'forced', 'held_open']
const READER_STATUSES: ReaderStatus[] = ['ok', 'fault', 'offline']

export function createSampleBadgeEvents(): BadgeEvent[] {
  return [
    {
      id: 'BDG-0001',
      timestamp: minutesAgoIso(90),
      badge_id: 'ST-5501',
      holder: 'Staff Pass 01',
      door: 'Main Lobby',
      zone: 'Main Lobby',
      result: 'granted',
      reader_status: 'ok',
    },
    {
      id: 'BDG-0002',
      timestamp: minutesAgoIso(80),
      badge_id: 'RP-4417',
      holder: 'Ryzen Rover',
      door: 'Main Lobby',
      zone: 'Main Lobby',
      result: 'granted',
      reader_status: 'ok',
    },
    {
      id: 'BDG-0003',
      timestamp: minutesAgoIso(62),
      badge_id: 'RP-4417',
      holder: 'Ryzen Rover',
      door: 'Server Room Door',
      zone: 'Server Room Door',
      result: 'denied',
      reader_status: 'fault',
    },
    {
      id: 'BDG-0004',
      timestamp: minutesAgoIso(40),
      badge_id: 'CT-3304',
      holder: 'Contractor Pass 04',
      door: 'Server Room Door',
      zone: 'Server Room Door',
      result: 'denied',
      reader_status: 'fault',
    },
    {
      id: 'BDG-0005',
      timestamp: minutesAgoIso(38),
      badge_id: 'UNKNOWN',
      holder: 'Unbadged',
      door: 'Server Room Door',
      zone: 'Server Room Door',
      result: 'forced',
      reader_status: 'fault',
    },
    {
      id: 'BDG-0006',
      timestamp: minutesAgoIso(34),
      badge_id: 'VP-1102',
      holder: 'Visitor Pass 12',
      door: 'Visitor Vestibule',
      zone: 'Visitor Vestibule',
      result: 'granted',
      reader_status: 'ok',
    },
    {
      id: 'BDG-0007',
      timestamp: minutesAgoIso(28),
      badge_id: 'ST-5501',
      holder: 'Staff Pass 01',
      door: 'Loading Dock',
      zone: 'Loading Dock',
      result: 'granted',
      reader_status: 'ok',
    },
    {
      id: 'BDG-0008',
      timestamp: minutesAgoIso(18),
      badge_id: 'VP-1102',
      holder: 'Visitor Pass 12',
      door: 'Parking Deck',
      zone: 'Parking Deck',
      result: 'denied',
      reader_status: 'ok',
    },
  ]
}

export function sampleBadgeJson(): string {
  return `${JSON.stringify(createSampleBadgeEvents(), null, 2)}\n`
}

export function sampleBadgeCsv(): string {
  const header = 'timestamp,badge_id,holder,door,zone,result,reader_status'
  const rows = createSampleBadgeEvents().map((event) =>
    [
      event.timestamp,
      event.badge_id,
      event.holder,
      event.door,
      event.zone,
      event.result,
      event.reader_status,
    ].join(','),
  )
  return `${[header, ...rows].join('\n')}\n`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function asResult(value: unknown): BadgeResult | null {
  return RESULTS.includes(value as BadgeResult) ? (value as BadgeResult) : null
}

function asReader(value: unknown): ReaderStatus | null {
  return READER_STATUSES.includes(value as ReaderStatus) ? (value as ReaderStatus) : null
}

function normalizeBadge(value: unknown, index: number): BadgeEvent | null {
  if (!isRecord(value)) return null
  const timestamp = typeof value.timestamp === 'string' ? value.timestamp : null
  const badgeId = typeof value.badge_id === 'string' ? value.badge_id : null
  const holder = typeof value.holder === 'string' ? value.holder : null
  const door = typeof value.door === 'string' ? value.door : null
  const zone = typeof value.zone === 'string' ? value.zone : door
  const result = asResult(value.result)
  const reader = asReader(value.reader_status) ?? 'ok'
  if (!timestamp || !badgeId || !holder || !door || !zone || !result) return null
  const id = typeof value.id === 'string' && value.id ? value.id : `BDG-IMP-${String(index + 1).padStart(4, '0')}`
  return {
    id,
    timestamp,
    badge_id: badgeId,
    holder,
    door,
    zone,
    result,
    reader_status: reader,
  }
}

export function parseBadgeJson(text: string): BadgeEvent[] {
  const parsed: unknown = JSON.parse(text)
  const rows = Array.isArray(parsed) ? parsed : isRecord(parsed) && Array.isArray(parsed.events) ? parsed.events : null
  if (!rows) throw new Error('JSON badge file must be an array of events.')
  const events = rows.map((row, index) => normalizeBadge(row, index))
  if (events.some((event) => event === null)) {
    throw new Error('One or more JSON badge rows are missing required fields.')
  }
  return events as BadgeEvent[]
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]
    if (char === '"') {
      quoted = !quoted
      continue
    }
    if (char === ',' && !quoted) {
      cells.push(current.trim())
      current = ''
      continue
    }
    current += char
  }
  cells.push(current.trim())
  return cells
}

export function parseBadgeCsv(text: string): BadgeEvent[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length < 2) throw new Error('CSV badge file needs a header and at least one row.')
  const header = splitCsvLine(lines[0] ?? '').map((cell) => cell.toLowerCase())
  const required = ['timestamp', 'badge_id', 'holder', 'door', 'zone', 'result']
  for (const key of required) {
    if (!header.includes(key)) throw new Error(`CSV badge file is missing column ${key}.`)
  }
  return lines.slice(1).map((line, index) => {
    const cells = splitCsvLine(line)
    const row: Record<string, string> = {}
    header.forEach((key, cellIndex) => {
      row[key] = cells[cellIndex] ?? ''
    })
    const event = normalizeBadge(row, index)
    if (!event) throw new Error(`CSV badge row ${index + 1} is invalid.`)
    return event
  })
}

export function parseBadgeFile(filename: string, text: string): BadgeEvent[] {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.csv')) return parseBadgeCsv(text)
  if (lower.endsWith('.json')) return parseBadgeJson(text)
  const trimmed = text.trim()
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return parseBadgeJson(text)
  return parseBadgeCsv(text)
}
