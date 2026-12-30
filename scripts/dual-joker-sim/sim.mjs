#!/usr/bin/env node
/**
 * Dual-Joker balance simulation — command line.
 *
 *   node tools/dual-joker-sim/sim.mjs                     # the published matrix
 *   node tools/dual-joker-sim/sim.mjs --trials 4000       # more trials, same cells
 *   node tools/dual-joker-sim/sim.mjs --players 10        # one table size
 *   node tools/dual-joker-sim/sim.mjs --out results.json  # machine-readable copy
 *
 * Every run is deterministic: the seed, the cells and the trial count are the
 * only inputs, so two people running the same command get the same table. The
 * numbers answer "what would this decision do to the balance", never "what does
 * the engine do" — the model is `tools/dual-joker-sim/README.md`, not
 * `packages/engine-core`.
 */

import { writeFileSync } from 'node:fs'
import { rng, seedFrom, stats, wilson } from './rng.mjs'
import { MODES, VARIANTS } from './rules.mjs'
import { DETECTIVE_PROFILES, JOKER_PROFILES, MIXES } from './strategies.mjs'
import { playMatch } from './match.mjs'

const DEFAULTS = {
  trials: 1000,
  seed: 20261230,
  players: [4, 6, 8, 10, 12],
  out: null,
  jsonOnly: false,
}

function parseArgs(argv) {
  const options = { ...DEFAULTS }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const value = argv[i + 1]
    if (arg === '--trials') {
      options.trials = Number(value)
      i += 1
    } else if (arg === '--seed') {
      options.seed = Number(value)
      i += 1
    } else if (arg === '--players') {
      options.players = value.split(',').map(Number)
      i += 1
    } else if (arg === '--out') {
      options.out = value
      i += 1
    } else if (arg === '--json-only') {
      options.jsonOnly = true
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'usage: sim.mjs [--trials N] [--seed N] [--players 4,6,8] [--out file] [--json-only]',
      )
      process.exit(0)
    } else {
      console.error(`unknown argument: ${arg}`)
      process.exit(2)
    }
  }
  if (!Number.isFinite(options.trials) || options.trials < 1) {
    console.error('--trials must be a positive integer')
    process.exit(2)
  }
  return options
}

/** Resolve a mix name into the profiles `playMatch` expects. */
function profilesFor(mixName) {
  const mix = MIXES[mixName]
  const joker = JOKER_PROFILES[mix.joker]
  if (mix.detective) return { detective: DETECTIVE_PROFILES[mix.detective], joker }
  return { detective: mix.detectives.map((name) => DETECTIVE_PROFILES[name]), joker }
}

/**
 * The published matrix.
 *
 * Three groups, in the order the owner needs them:
 *   1. the control — today's single-Joker game at every valid table size;
 *   2. the proposal — two Jokers with the brief's defaults, at every size;
 *   3. one variant per open decision, at 10 seats, so each number answers a
 *      single question rather than a bundle of them.
 */
function buildCells(playerCounts) {
  const cells = []
  for (const players of playerCounts) {
    cells.push({
      id: `control-p${players}`,
      group: 'control: single Joker',
      players,
      jokers: 1,
      note: players === 4 ? 'four seats' : '',
    })
  }
  for (const players of playerCounts) {
    cells.push({
      id: `dual-p${players}`,
      group: 'proposal: two Jokers',
      players,
      jokers: 2,
      ...MODES.dual,
      note: players === 4 ? 'degenerate: two detectives' : '',
    })
  }
  for (const [label, patch] of Object.entries(VARIANTS)) {
    if (!playerCounts.includes(10)) continue
    cells.push({
      id: `dual-p10-${label.replace(/\s+/g, '-').toLowerCase()}`,
      group: `decision ${label}`,
      players: 10,
      jokers: 2,
      ...MODES.dual,
      ...patch,
      note: label,
    })
  }
  if (playerCounts.includes(10)) {
    // Sensitivity cells: each changes one *assumption*, not one rule.
    cells.push({
      id: 'sens-p10-coalition',
      group: 'sensitivity: informed detectives',
      players: 10,
      jokers: 2,
      ...MODES.dual,
      mix: 'coalition',
      note: 'coalition agent stands in for committees/exchange (not a rule)',
    })
    cells.push({
      id: 'sens-p10-deceptive-joker',
      group: 'sensitivity: deliberate late reveal',
      players: 10,
      jokers: 2,
      ...MODES.dual,
      jokerReveal: true,
      joker: 'deceptive',
      note: 'Joker reveals in round 3 to bait collective accusations',
    })
    cells.push({
      id: 'sens-p10-disconnect-10',
      group: 'sensitivity: disconnected seats',
      players: 10,
      jokers: 2,
      ...MODES.dual,
      disconnectRate: 0.1,
      note: '10% of seats never act (pessimistic reconnect pole)',
    })
    cells.push({
      id: 'sens-p10-joker-first',
      group: 'sensitivity: victory order',
      players: 10,
      jokers: 2,
      ...MODES.dual,
      victoryOrder: 'joker-first',
      note: 'Joker victory checked before detective victory in the same action',
    })
    cells.push({
      id: 'sens-p10-pair-double-cost',
      group: 'sensitivity: pair costs two',
      players: 10,
      jokers: 2,
      ...MODES.dual,
      accusationMode: 'pair',
      pairCost: 2,
      note: 'a pair naming two innocents is two wrong identifications',
    })
    cells.push({
      id: 'sens-p10-cautious-vs-passive',
      group: 'sensitivity: everything cautious',
      players: 10,
      jokers: 2,
      ...MODES.dual,
      mix: 'mostly cautious',
      joker: 'passive',
      note: 'the low-aggression pole',
    })
  }
  return cells
}

function runCell(cell, options) {
  const mixes = cell.mix ? [cell.mix] : Object.keys(MIXES)
  const perMix = []
  for (const mix of mixes) {
    const profiles = profilesFor(mix)
    if (cell.joker) profiles.joker = JOKER_PROFILES[cell.joker]
    const jokerWins = []
    const rounds = []
    const eliminations = []
    const solved = []
    const causes = {}
    const reasons = {}
    let penaltyWaves = 0
    let correct = 0
    let wrong = 0
    let revealed = 0
    for (let trial = 0; trial < options.trials; trial += 1) {
      // Seed the trial from the cell, the mix and the trial number, so a cell can
      // be re-run alone and still produce its own row of the published table.
      const next = rng(seedFrom(`${cell.id}|${mix}|${options.seed}|${trial}`))
      const result = playMatch({
        players: cell.players,
        jokers: cell.jokers,
        jokersKnowEachOther: cell.jokersKnowEachOther ?? true,
        jokerWinMode: cell.jokerWinMode ?? 'either',
        accusationMode: cell.accusationMode ?? 'single',
        allowanceBasis: cell.allowanceBasis ?? 'players',
        rewardMode: cell.rewardMode ?? 'perJoker',
        jokerTargetBasis: cell.jokerTargetBasis ?? 'players',
        collectiveMode: cell.collectiveMode ?? 'players',
        victoryOrder: cell.victoryOrder ?? 'detective-first',
        disconnectRate: cell.disconnectRate ?? 0,
        jokerReveal: cell.jokerReveal ?? false,
        pairCost: cell.pairCost ?? 1,
        profiles,
        next,
      })
      jokerWins.push(result.outcome === 'joker' ? 1 : 0)
      rounds.push(result.roundsPlayed)
      eliminations.push(result.eliminations)
      solved.push(result.meanSolved)
      causes[result.cause] = (causes[result.cause] ?? 0) + 1
      for (const [reason, count] of Object.entries(result.eliminationsByReason)) {
        reasons[reason] = (reasons[reason] ?? 0) + count
      }
      penaltyWaves += result.accusations.penaltyWaves
      correct += result.accusations.correct
      wrong += result.accusations.wrong
      if (result.jokerRevealed) revealed += 1
    }
    const wins = jokerWins.reduce((a, b) => a + b, 0)
    const ci = wilson(wins, options.trials)
    perMix.push({
      mix,
      trials: options.trials,
      jokerWins: wins,
      jokerWinRate: round4(ci.p),
      jokerWinRate95: [round4(ci.low), round4(ci.high)],
      detectiveWinRate: round4(1 - ci.p),
      meanRounds: round3(stats(rounds).mean),
      meanEliminations: round3(stats(eliminations).mean),
      meanSolvedPerDetective: round3(stats(solved).mean),
      causes,
      eliminationReasons: reasons,
      meanPenaltyWaves: round3(penaltyWaves / options.trials),
      accusationsPerMatch: round3((correct + wrong) / options.trials),
      correctAccusationsPerMatch: round3(correct / options.trials),
      jokerRevealedRate: round4(revealed / options.trials),
    })
  }
  return {
    id: cell.id,
    group: cell.group,
    players: cell.players,
    jokers: cell.jokers,
    decisions: describeDecisions(cell),
    note: cell.note ?? '',
    mixes: perMix,
  }
}

function describeDecisions(cell) {
  return {
    jokersKnowEachOther: cell.jokersKnowEachOther ?? true,
    jokerWinMode: cell.jokerWinMode ?? 'either',
    accusationMode: cell.accusationMode ?? 'single',
    allowanceBasis: cell.allowanceBasis ?? 'players',
    rewardMode: cell.rewardMode ?? 'perJoker',
    jokerTargetBasis: cell.jokerTargetBasis ?? 'players',
    collectiveMode: cell.collectiveMode ?? 'players',
    victoryOrder: cell.victoryOrder ?? 'detective-first',
    pairCost: cell.pairCost ?? 1,
    disconnectRate: cell.disconnectRate ?? 0,
    jokerReveal: cell.jokerReveal ?? false,
  }
}

const round3 = (n) => Math.round(n * 1000) / 1000
const round4 = (n) => Math.round(n * 10000) / 10000

function printTable(results) {
  const header = [
    'cell'.padEnd(28),
    'mix'.padEnd(16),
    'Jokers win'.padStart(11),
    '95% CI'.padStart(15),
    'rounds'.padStart(7),
    'elim'.padStart(5),
    'solved'.padStart(7),
    'penalty'.padStart(8),
  ].join(' ')
  console.log(header)
  console.log('-'.repeat(header.length))
  for (const cell of results.cells) {
    for (const mix of cell.mixes) {
      console.log(
        [
          cell.id.padEnd(28),
          mix.mix.padEnd(16),
          `${(mix.jokerWinRate * 100).toFixed(1)}%`.padStart(11),
          `[${(mix.jokerWinRate95[0] * 100).toFixed(1)}, ${(mix.jokerWinRate95[1] * 100).toFixed(1)}]`.padStart(15),
          mix.meanRounds.toFixed(2).padStart(7),
          mix.meanEliminations.toFixed(2).padStart(5),
          mix.meanSolvedPerDetective.toFixed(2).padStart(7),
          mix.meanPenaltyWaves.toFixed(2).padStart(8),
        ].join(' '),
      )
    }
  }
}

const options = parseArgs(process.argv.slice(2))
const cells = buildCells(options.players)
const started = Date.now()
const results = {
  schema: 1,
  generatedBy: 'tools/dual-joker-sim/sim.mjs',
  seed: options.seed,
  trialsPerCell: options.trials,
  model: 'balance model, not the game engine — see tools/dual-joker-sim/README.md',
  elapsedMs: 0,
  cells: cells.map((cell) => runCell(cell, options)),
}
results.elapsedMs = Date.now() - started

if (!options.jsonOnly) {
  printTable(results)
  console.log('')
  console.log(
    `seed=${options.seed} trials=${options.trials} cells=${results.cells.length} in ${results.elapsedMs} ms`,
  )
}

if (options.out) {
  writeFileSync(options.out, `${JSON.stringify(results, null, 2)}\n`, 'utf8')
  console.error(`wrote ${options.out}`)
}
