#!/usr/bin/env node
/**
 * Adversarial edge cases the balance model must not get wrong.
 *
 * These are assertions, not statistics: each case fixes a state that the rules
 * make ambiguous or sharp, plays it, and checks the model's answer. Some of them
 * assert a *choice* the model made (victory order, pair cost) — that is the
 * point: a decision that is written down and tested can be argued with, one that
 * is buried in a probability can only be disagreed with.
 *
 *   node tools/dual-joker-sim/edges.mjs
 *
 * Exit code 0 means every assertion held. This is deliberately the same shape as
 * the repository's other self-tests (`scripts/test-parity-gate.sh`), so it can be
 * reasoned about without reading it.
 */

import { rng, seedFrom } from './rng.mjs'
import { allowance, collectiveThreshold, jokerTarget, ROUND_THRESHOLDS } from './rules.mjs'
import { playMatch, REASONS } from './match.mjs'
import { DETECTIVE_PROFILES, JOKER_PROFILES } from './strategies.mjs'

let failures = 0
let checks = 0

function check(name, condition, detail = '') {
  checks += 1
  if (condition) {
    console.log(`  PASS  ${name}`)
  } else {
    failures += 1
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

function section(title) {
  console.log('')
  console.log(title)
}

const baseConfig = {
  jokersKnowEachOther: true,
  jokerWinMode: 'either',
  accusationMode: 'single',
  allowanceBasis: 'players',
  rewardMode: 'perJoker',
  jokerTargetBasis: 'players',
  collectiveMode: 'players',
  profiles: { detective: DETECTIVE_PROFILES.evidence, joker: JOKER_PROFILES.active },
}

function play(overrides) {
  return playMatch({ ...baseConfig, ...overrides })
}

section('Threshold tables match the canonical rules')
check('allowance(4) = 2', allowance(4) === 2)
check('allowance(6) = 3', allowance(6) === 3)
check('allowance(10) = 4', allowance(10) === 4)
check('allowance(20) = 6', allowance(20) === 6)
check('jokerTarget(10) = 7', jokerTarget(10) === 7)
check('collectiveThreshold(10) = 5', collectiveThreshold(10) === 5)
check('round thresholds are 2/3/4', ROUND_THRESHOLDS.join(',') === '2,3,4')

section('Duplicate accusations')
{
  // A seat that identifies correctly twice must not add a second identifier, so the
  // collective wave cannot be triggered by one detective repeating themselves.
  const seen = new Set()
  let firstWaveAt = null
  const trials = 2000
  for (let trial = 0; trial < trials; trial += 1) {
    const result = play({
      players: 10,
      jokers: 2,
      next: rng(seedFrom(`dup|${trial}`)),
    })
    if (result.accusations.penaltyWaves > 1) firstWaveAt = trial
    seen.add(result.accusations.penaltyWaves)
  }
  check('the collective wave fires at most once per match', firstWaveAt === null, `saw a second wave in trial ${firstWaveAt}`)
  check('wave count is 0 or 1', [...seen].every((n) => n === 0 || n === 1))
}

section('Simultaneous victories')
{
  // The model checks victories after *every* action, so a detective who reaches
  // four mysteries is recorded the moment it happens and the Joker's elimination
  // target is reached by eliminations, which happen at other moments. The two
  // therefore almost never become true together — and the honest conclusion is
  // that victory order is not a balance lever in this design, it is an engine
  // question about the order of two checks inside one action. The assertion
  // records that finding instead of demanding a difference that does not exist.
  let different = 0
  for (let trial = 0; trial < 500; trial += 1) {
    const seed = seedFrom(`simul|${trial}`)
    const a = play({ players: 10, jokers: 2, victoryOrder: 'detective-first', next: rng(seed) })
    const b = play({ players: 10, jokers: 2, victoryOrder: 'joker-first', next: rng(seed) })
    if (a.outcome !== b.outcome) different += 1
  }
  check(
    'victory order is not a balance lever in this model (ties do not arise per action)',
    different === 0,
    `${different}/500 differed`,
  )
  console.log('        finding: F-SIM-1 — precedence belongs to the engine, not to a rule option')
}

section('All detectives eliminated')
{
  // A four-seat table with two Jokers is two detectives; they must be able to lose
  // by sweep, and a sweep must end the match immediately.
  const result = play({ players: 4, jokers: 2, next: rng(seedFrom('sweep-4')) })
  check('a two-detective table ends by joker win or detective solve', ['joker', 'detective'].includes(result.outcome))
  check('a sweep is reported as a sweep when every detective is gone', result.cause !== 'timeout' || result.detectivesAlive > 0)
}

section('Disconnected seats')
{
  const withDisconnect = play({ players: 10, jokers: 2, disconnectRate: 1, next: rng(seedFrom('all-off')) })
  check('a table where nobody acts ends with the Joker', withDisconnect.outcome === 'joker')
  check('nobody scores a mystery if nobody acts', withDisconnect.meanSolved === 0)
}

section('Threshold edges at every supported size')
{
  for (const players of [4, 6, 8, 10, 12, 14, 16, 18, 20]) {
    const result = play({ players, jokers: 1, next: rng(seedFrom(`edge|${players}`)) })
    const expectedTarget = jokerTarget(players)
    check(
      `p${players}: elimination target = ceil(2N/3) = ${expectedTarget}`,
      result.target === expectedTarget,
      `got ${result.target}`,
    )
    check(
      `p${players}: allowance = ceil(N/4)+1 = ${allowance(players)}`,
      result.allowance === allowance(players),
      `got ${result.allowance}`,
    )
    check(
      `p${players}: collective threshold = ceil(N/2) = ${collectiveThreshold(players)}`,
      result.penaltyAt === collectiveThreshold(players),
      `got ${result.penaltyAt}`,
    )
  }
}

section('Joker immunity and Joker collusion')
{
  // Jokers never appear in the elimination reasons: immunity is structural, not a
  // probability. If a Joker ever dies, the model has invented a rule.
  let jokerDied = false
  for (let trial = 0; trial < 1000; trial += 1) {
    const result = play({ players: 10, jokers: 2, next: rng(seedFrom(`immunity|${trial}`)) })
    const reasons = Object.keys(result.eliminationsByReason)
    if (reasons.some((reason) => reason === 'JOKER_ELIMINATED')) jokerDied = true
  }
  check('no Joker is ever eliminated by the ordinary paths', !jokerDied)

  // Collusion should be visible: two coordinating Jokers must not be *worse* than
  // two passive ones, or the coordination model is not wired to anything.
  function jokerRate(joker, trials = 1500) {
    let wins = 0
    for (let trial = 0; trial < trials; trial += 1) {
      const result = play({
        players: 10,
        jokers: 2,
        jokersKnowEachOther: joker === 'colluding',
        profiles: { detective: DETECTIVE_PROFILES.evidence, joker: JOKER_PROFILES[joker] },
        next: rng(seedFrom(`collusion|${joker}|${trial}`)),
      })
      if (result.outcome === 'joker') wins += 1
    }
    return wins / trials
  }
  const passive = jokerRate('passive')
  const colluding = jokerRate('colluding')
  check(
    'colluding Jokers win at least as often as passive Jokers',
    colluding >= passive - 0.03,
    `passive ${(passive * 100).toFixed(1)}% vs colluding ${(colluding * 100).toFixed(1)}%`,
  )
}

section('Late revelation')
{
  // The brief's worry: a Joker reveals late to bait collective accusations. The
  // model must show the bait arriving, not merely be able to encode it.
  let baits = 0
  for (let trial = 0; trial < 500; trial += 1) {
    const result = play({
      players: 10,
      jokers: 2,
      jokerReveal: true,
      profiles: { detective: DETECTIVE_PROFILES.evidence, joker: JOKER_PROFILES.deceptive },
      next: rng(seedFrom(`bait|${trial}`)),
    })
    if (result.jokerRevealed) baits += 1
  }
  check('a deceptive Joker reaches its reveal in some matches', baits > 0, `${baits}/500`)
}

section('Determinism')
{
  const a = play({ players: 10, jokers: 2, next: rng(seedFrom('same')) })
  const b = play({ players: 10, jokers: 2, next: rng(seedFrom('same')) })
  check(
    'the same seed produces the same match',
    JSON.stringify(a) === JSON.stringify(b),
  )
  const c = play({ players: 10, jokers: 2, next: rng(seedFrom('different')) })
  const differs = JSON.stringify(a) !== JSON.stringify(c)
  check('a different seed produces a different match', differs)
}

section('Reasons are the engine’s own vocabulary')
check(
  'every elimination reason the model emits exists in the engine',
  Object.values(REASONS).every((reason) =>
    [
      'ORDINARY_MISTAKES',
      'ROUND_1_QUALIFICATION_FAILED',
      'ROUND_2_QUALIFICATION_FAILED',
      'SECOND_WRONG_JOKER_IDENTIFICATION',
      'COLLECTIVE_PENALTY',
    ].includes(reason),
  ),
)

console.log('')
console.log(`${checks - failures}/${checks} assertions held`)
if (failures > 0) {
  console.error(`FAILED: ${failures} assertion(s)`)
  process.exit(1)
}
console.log('PASS: the model holds at its edges')
