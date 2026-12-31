// Stage C: a seat's private memory of *relationships*, and nothing else.
//
// The failure mode this file is written against is a memory that slowly becomes a
// dossier: once you store "role", "case", "what they said about the Joker", the seat
// has carried hidden information across tables and the referee can no longer tell a
// fair seat from a cheating one. So the record schema is closed — an id, a kind, a
// source, a round, a weight — and `assertRecord` refuses anything else.
//
// What memory is allowed to be: neutral at the start (0.5), decaying with time,
// weaker when it came from a rumour than from a verified event, and recoverable when
// a rival starts cooperating again.

export const recordKeys = Object.freeze(['otherId', 'kind', 'source', 'round', 'weight'])

export const eventKinds = Object.freeze({
  cooperation: 1,
  verifiedCooperation: 1.4,
  defection: -1.4,
  verifiedDefection: -1.8,
  neutral: 0,
})

/** How much a source is worth. A rumour moves trust a little; a verified event, a lot. */
export const sourceWeight = Object.freeze({ witnessed: 1, verified: 1.5, rumor: 0.45 })

export function assertRecord(record) {
  const keys = Object.keys(record).sort()
  if (keys.join(',') !== [...recordKeys].sort().join(',')) {
    throw new TypeError(`Relationship record must have exactly ${recordKeys.join(', ')}, got ${keys.join(', ')}`)
  }
  if (!(record.kind in eventKinds)) throw new TypeError(`Unknown event kind: ${record.kind}`)
  if (!(record.source in sourceWeight)) throw new TypeError(`Unknown source: ${record.source}`)
  return record
}

/** One seat's private memory. No shared state, no global truth, no reset helper needed. */
export function createMemory(seatId) {
  return { seatId, records: [], version: 'rival-memory-v1.0' }
}

export function observe(memory, otherId, event) {
  if (typeof otherId !== 'string' || otherId === memory.seatId) {
    throw new TypeError('A seat may only keep records about other seats')
  }
  // Strict on the way in as well as on the way out: a caller that tries to attach a
  // role, a case or a nickname is making a mistake that should fail loudly, not one
  // that gets silently dropped and quietly reintroduced later.
  const allowed = ['kind', 'source', 'round']
  for (const key of Object.keys(event)) {
    if (!allowed.includes(key)) throw new TypeError(`Unexpected field in observation: ${key}`)
  }
  const { kind, source, round } = event
  const record = assertRecord({ otherId, kind, source, round, weight: eventKinds[kind] * sourceWeight[source] })
  memory.records.push(record)
  return record
}

/**
 * Trust in [0, 1], starting from neutral and decaying towards it — not towards zero,
 * because "I have not seen them in a while" is not the same as "they cheated me".
 */
export function trust(memory, otherId, round, { halfLife = 8 } = {}) {
  const records = memory.records.filter((record) => record.otherId === otherId)
  if (records.length === 0) return 0.5
  let score = 0.5
  for (const record of records) {
    const age = Math.max(0, round - record.round)
    const decay = Math.pow(0.5, age / halfLife)
    score += record.weight * 0.25 * decay
  }
  return Math.max(0, Math.min(1, score))
}

/** Rank contacts from this seat's own memory only; ties break by id, never by luck. */
export function rankContacts(memory, candidateIds, round) {
  return [...candidateIds]
    .filter((id) => id !== memory.seatId)
    .map((id) => ({ id, trust: trust(memory, id, round), seen: memory.records.filter((record) => record.otherId === id).length }))
    .sort((a, b) => (b.trust - a.trust) || (b.seen - a.seen) || a.id.localeCompare(b.id))
}

/** Nothing about roles, cases or the Joker's assignment may live in memory. */
export function auditMemory(memory) {
  const problems = []
  for (const record of memory.records) {
    try {
      assertRecord(record)
    } catch (error) {
      problems.push({ record, error: error.message })
    }
  }
  return { records: memory.records.length, problems }
}
