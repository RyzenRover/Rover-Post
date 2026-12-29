import type { HashLink, IntegrityReport, SiemEvent } from '../types'
import { GENESIS_HASH } from '../types'

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value))
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue)
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>
    const sorted: Record<string, unknown> = {}
    for (const key of Object.keys(source).sort()) {
      sorted[key] = sortValue(source[key])
    }
    return sorted
  }
  return value
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function hashEvent(prevHash: string, event: SiemEvent): Promise<string> {
  return sha256Hex(`${prevHash}\n${canonicalJson(event)}`)
}

export async function buildHashChain(events: SiemEvent[]): Promise<HashLink[]> {
  const chain: HashLink[] = []
  let prev = GENESIS_HASH
  for (const event of events) {
    const eventHash = await hashEvent(prev, event)
    chain.push({
      event_id: event.event_id,
      prev_hash: prev,
      event_hash: eventHash,
    })
    prev = eventHash
  }
  return chain
}

export function chainsMatch(left: HashLink[], right: HashLink[]): boolean {
  if (left.length !== right.length) return false
  return left.every((link, index) => {
    const other = right[index]
    return (
      other !== undefined &&
      link.event_id === other.event_id &&
      link.prev_hash === other.prev_hash &&
      link.event_hash === other.event_hash
    )
  })
}

export async function verifyHashChain(
  events: SiemEvent[],
  stored: HashLink[],
): Promise<IntegrityReport> {
  const checkedAt = new Date().toISOString()
  if (stored.length !== events.length) {
    return {
      ok: false,
      checkedAt,
      eventCount: events.length,
      firstBrokenEventId: events[Math.min(stored.length, events.length) - 1]?.event_id ?? null,
      message:
        'Integrity check failed: the stored hash chain length does not match the event log.',
    }
  }

  let prev = GENESIS_HASH
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index]
    const link = stored[index]
    if (!event || !link) {
      return {
        ok: false,
        checkedAt,
        eventCount: events.length,
        firstBrokenEventId: event?.event_id ?? null,
        message: 'Integrity check failed: a stored hash link is missing.',
      }
    }
    if (link.event_id !== event.event_id || link.prev_hash !== prev) {
      return {
        ok: false,
        checkedAt,
        eventCount: events.length,
        firstBrokenEventId: event.event_id,
        message: `Integrity check failed: the chain broke at ${event.event_id}. A stored record was edited or reordered.`,
      }
    }
    const expected = await hashEvent(prev, event)
    if (expected !== link.event_hash) {
      return {
        ok: false,
        checkedAt,
        eventCount: events.length,
        firstBrokenEventId: event.event_id,
        message: `Integrity check failed: ${event.event_id} no longer matches its Secure Hash Algorithm 256-bit (SHA-256) digest. A stored record was edited.`,
      }
    }
    prev = link.event_hash
  }

  return {
    ok: true,
    checkedAt,
    eventCount: events.length,
    firstBrokenEventId: null,
    message: `Integrity check passed: ${events.length} events form an unbroken SHA-256 chain.`,
  }
}

export function shortHash(hash: string): string {
  if (hash.length < 16) return hash
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`
}
