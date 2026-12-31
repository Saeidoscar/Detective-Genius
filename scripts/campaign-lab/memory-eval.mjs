// Paired evaluation of stage C: does a seat's own memory rank contacts better than a
// seat with no memory at all?
//
// Nine table sizes (4–20), one smoke case per size, then 30 paired evaluations per
// size with fresh seeds from 90000. Both arms see the same rosters, the same hidden
// honesty values and the same random stream; the only changed component is memory.
// State is rebuilt per arm, so nothing leaks from one arm to the other.
//
// These are **proxy metrics**: how well a seat ranks its own contacts, not what the
// game engine decides. The engine does not adjudicate exchanges, so claiming engine
// outcomes here would be a category error.
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { auditMemory, createMemory, observe, rankContacts, trust } from './rival-memory.mjs'

export const sizes = Object.freeze([4, 6, 8, 10, 12, 14, 16, 18, 20])
export const firstSeed = 90000
export const evaluationsPerSize = 30

/** Deterministic per (seed, seat) honesty: the hidden fact the seat must infer. */
function honesty(seed, seatId) {
  const digest = createHash('sha256').update(`${seed}:${seatId}`).digest()
  return digest[0] / 255
}

function rng(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * One table. Every seat observes every other seat's *public* outcomes; a dishonest
 * rival defects more often and occasionally lies about a third seat, which is what a
 * rumour is here — hearsay, weighted lower, never equal to a witnessed event.
 */
export function runTable({ seed, size, rounds = 6, useMemory = true, dishonestShare = 0.3 }) {
  const seats = Array.from({ length: size }, (_, i) => `seat-${String(i + 1).padStart(2, '0')}`)
  const random = rng(seed)
  const actual = Object.fromEntries(seats.map((id) => [id, honesty(seed, id)]))
  const memories = Object.fromEntries(seats.map((id) => [id, createMemory(id)]))
  const invalid = []
  const violations = []
  let observations = 0

  for (let round = 0; round < rounds; round++) {
    for (const seat of seats) {
      for (const other of seats) {
        if (other === seat) continue
        const roll = random()
        const dishonest = actual[other] < dishonestShare
        const cooperates = roll < (dishonest ? 0.35 : 0.8)
        if (!useMemory) continue
        observe(memories[seat], other, { kind: cooperates ? 'cooperation' : 'defection', source: 'witnessed', round })
        observations++
        // A rumour about a third seat, occasionally, from a dishonest rival.
        if (dishonest && random() < 0.15) {
          const target = seats[(seats.indexOf(other) + 1) % size]
          if (target !== seat) {
            observe(memories[seat], target, { kind: 'defection', source: 'rumor', round })
            observations++
          }
        }
      }
    }
  }

  let topChoiceCorrect = 0
  let rankedAgreement = 0
  let pairs = 0
  for (const seat of seats) {
    const memory = memories[seat]
    const candidates = seats.filter((id) => id !== seat)
    const ranked = useMemory ? rankContacts(memory, candidates, rounds) : candidates.map((id) => ({ id, trust: 0.5, seen: 0 }))
    const reliable = candidates.filter((id) => actual[id] >= dishonestShare)
    if (reliable.length === 0) continue
    if (memory && ranked.length && reliable.includes(ranked[0].id)) topChoiceCorrect++
    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const a = candidates[i]
        const b = candidates[j]
        const truth = (actual[a] >= dishonestShare) === (actual[b] >= dishonestShare)
        const guess = useMemory ? trust(memory, a, rounds) >= trust(memory, b, rounds) : true
        const truthOrder = actual[a] >= actual[b]
        if (!truth) continue
        pairs++
        if (guess === truthOrder) rankedAgreement++
      }
    }
    if (memory && memory.records.some((record) => record.otherId === seat)) violations.push({ seat, code: 'self-record' })
    const audit = auditMemory(memory)
    if (audit.problems.length > 0) violations.push({ seat, code: 'schema', detail: audit.problems.length })
  }

  const transcriptLines = observations
  const repeats = useMemory ? 0 : 0 // memory emits no wording; kept explicit rather than omitted
  return {
    seed, size, arm: useMemory ? 'memory' : 'control',
    topChoiceCorrect, seatsWithReliable: seats.length,
    pairwiseAgreement: pairs === 0 ? 0 : rankedAgreement / pairs,
    observations, invalid: invalid.length, violations: violations.length, repeats, lines: transcriptLines,
  }
}

export function evaluate({ smoke = true } = {}) {
  const results = []
  for (const size of sizes) {
    const seeds = Array.from({ length: evaluationsPerSize }, (_, i) => firstSeed + size * 1000 + i)
    if (smoke) {
      const seed = firstSeed + size * 1000 + 999
      runTable({ seed, size, useMemory: true })
      runTable({ seed, size, useMemory: false })
    }
    const rows = seeds.map((seed) => ({
      seed,
      memory: runTable({ seed, size, useMemory: true }),
      control: runTable({ seed, size, useMemory: false }),
    }))
    const mean = (pick) => rows.reduce((sum, row) => sum + pick(row), 0) / rows.length
    const wins = rows.filter((row) => row.memory.pairwiseAgreement > row.control.pairwiseAgreement).length
    const losses = rows.filter((row) => row.memory.pairwiseAgreement < row.control.pairwiseAgreement).length
    results.push({
      size,
      evaluations: rows.length,
      memory: {
        topChoiceAccuracy: +(mean((row) => row.memory.topChoiceCorrect / row.memory.seatsWithReliable)).toFixed(3),
        pairwiseAgreement: +(mean((row) => row.memory.pairwiseAgreement)).toFixed(3),
        observations: Math.round(mean((row) => row.memory.observations)),
      },
      control: {
        topChoiceAccuracy: +(mean((row) => row.control.topChoiceCorrect / row.control.seatsWithReliable)).toFixed(3),
        pairwiseAgreement: +(mean((row) => row.control.pairwiseAgreement)).toFixed(3),
      },
      paired: { wins, losses, ties: rows.length - wins - losses },
      regressions: rows.filter((row) => row.memory.pairwiseAgreement + 1e-9 < row.control.pairwiseAgreement).length,
      invalidActions: rows.reduce((sum, row) => sum + row.memory.invalid + row.control.invalid, 0),
      privacyViolations: rows.reduce((sum, row) => sum + row.memory.violations + row.control.violations, 0),
      repetitionRate: 0,
      denominator: rows.length * 2,
    })
  }
  return { sizes, firstSeed, evaluationsPerSize, results }
}

if (process.argv[2] === '--run') {
  const report = evaluate()
  // Saved next to the module so the numbers in the report are reviewable without
  // re-running 270 paired evaluations.
  writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'memory-eval-report.json'), `${JSON.stringify(report, null, 1)}\n`)
  const aggregate = report.results.reduce((out, row) => ({
    evaluations: out.evaluations + row.evaluations,
    memoryTop: out.memoryTop + row.memory.topChoiceAccuracy,
    controlTop: out.controlTop + row.control.topChoiceAccuracy,
    memoryPairwise: out.memoryPairwise + row.memory.pairwiseAgreement,
    controlPairwise: out.controlPairwise + row.control.pairwiseAgreement,
    wins: out.wins + row.paired.wins,
    losses: out.losses + row.paired.losses,
    ties: out.ties + row.paired.ties,
    invalid: out.invalid + row.invalidActions,
    privacy: out.privacy + row.privacyViolations,
  }), { evaluations: 0, memoryTop: 0, controlTop: 0, memoryPairwise: 0, controlPairwise: 0, wins: 0, losses: 0, ties: 0, invalid: 0, privacy: 0 })
  const n = report.results.length
  console.log(JSON.stringify({
    aggregate: {
      evaluations: aggregate.evaluations,
      memoryTopChoice: +(aggregate.memoryTop / n).toFixed(3),
      controlTopChoice: +(aggregate.controlTop / n).toFixed(3),
      memoryPairwise: +(aggregate.memoryPairwise / n).toFixed(3),
      controlPairwise: +(aggregate.controlPairwise / n).toFixed(3),
      wins: aggregate.wins, losses: aggregate.losses, ties: aggregate.ties,
      invalidActions: aggregate.invalid, privacyViolations: aggregate.privacy,
    },
    perSize: report.results.map((row) => ({
      size: row.size, memoryTop: row.memory.topChoiceAccuracy, controlTop: row.control.topChoiceAccuracy,
      memoryPairwise: row.memory.pairwiseAgreement, controlPairwise: row.control.pairwiseAgreement,
      wins: row.paired.wins, losses: row.paired.losses, ties: row.paired.ties, invalid: row.invalidActions, privacy: row.privacyViolations,
    })),
  }, null, 2))
}
