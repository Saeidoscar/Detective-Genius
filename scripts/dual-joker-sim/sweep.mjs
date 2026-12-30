#!/usr/bin/env node
/**
 * Calibration sweep for the balance model.
 *
 * The harness needs one anchor before it can answer anything: the *control*
 * (one Joker, today's rules) must produce a believable match, or every later
 * comparison is a comparison of nonsense. This script sweeps the pacing numbers
 * and prints the control's detective win rate for each combination, so the
 * published parameter set can be pointed at rather than asserted.
 *
 *   node tools/dual-joker-sim/sweep.mjs --players 10 --trials 500
 *
 * The target zone is stated, not hidden: detectives winning roughly 40–60% of
 * ten-seat control matches, with round-3 timeouts visible. No parameter set is
 * "correct" in any measurable sense — this is a model of a game whose real win
 * rates have never been measured on hardware.
 */

import { rng, seedFrom, wilson } from './rng.mjs'
import { DETECTIVE_PROFILES, JOKER_PROFILES } from './strategies.mjs'
import { playMatch } from './match.mjs'

const args = process.argv.slice(2)
const argValue = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 ? Number(args[index + 1]) : fallback
}

const players = argValue('--players', 10)
const trials = argValue('--trials', 500)

const grid = []
for (const actionsPerRound of [3, 4, 5, 6]) {
  for (const infoRate of [0.5, 0.65]) {
    for (const guessAggression of [0.35, 0.5]) {
      for (const accuracy of [0.55, 0.65, 0.75]) {
        grid.push({
          actionsPerRound,
          infoRate,
          guessAggression,
          accuracy,
          accusationRate: 0.15,
          accuseFromRound: 2,
        })
      }
    }
  }
}

console.log(
  ['acts', 'info', 'guess', 'acc', 'detWin', 'round3timeout', 'meanRounds']
    .map((h) => h.padStart(12))
    .join(' '),
)

const ranked = []
for (const profile of grid) {
  let detectiveWins = 0
  let timeout = 0
  let rounds = 0
  for (let trial = 0; trial < trials; trial += 1) {
    const next = rng(seedFrom(`sweep|${JSON.stringify(profile)}|${players}|${trial}`))
    const result = playMatch({
      players,
      jokers: 1,
      jokersKnowEachOther: true,
      jokerWinMode: 'either',
      accusationMode: 'single',
      allowanceBasis: 'players',
      rewardMode: 'perJoker',
      jokerTargetBasis: 'players',
      collectiveMode: 'players',
      actionsPerRound: profile.actionsPerRound,
      profiles: { detective: profile, joker: JOKER_PROFILES.active },
      next,
    })
    if (result.outcome === 'detective') detectiveWins += 1
    if (result.cause === 'timeout') timeout += 1
    rounds += result.roundsPlayed
  }
  const ci = wilson(detectiveWins, trials)
  const row = {
    ...profile,
    detectiveWin: ci.p,
    ci,
    timeoutRate: timeout / trials,
    meanRounds: rounds / trials,
  }
  ranked.push(row)
  console.log(
    [
      profile.actionsPerRound,
      profile.infoRate,
      profile.guessAggression,
      profile.accuracy,
      profile.accusationRate,
      `${(ci.p * 100).toFixed(1)}%`,
      `${((timeout / trials) * 100).toFixed(1)}%`,
      (rounds / trials).toFixed(2),
    ]
      .map((v) => String(v).padStart(12))
      .join(' '),
  )
}

const inZone = ranked.filter((r) => r.detectiveWin >= 0.4 && r.detectiveWin <= 0.6)
console.log('')
console.log(`cells in the stated target zone (40–60% detective wins): ${inZone.length} of ${ranked.length}`)
for (const row of inZone.slice(0, 5)) {
  console.log(
    `  acts=${row.actionsPerRound} info=${row.infoRate} guess=${row.guessAggression} acc=${row.accuracy} accuse=${row.accusationRate} -> ${(row.detectiveWin * 100).toFixed(1)}%`,
  )
}

// Reference: the evidence profile as currently published.
console.log('')
console.log('published "evidence" profile:', JSON.stringify(DETECTIVE_PROFILES.evidence))
