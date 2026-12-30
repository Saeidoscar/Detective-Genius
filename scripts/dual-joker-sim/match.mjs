/**
 * A deterministic, deliberately small model of one match.
 *
 * This is **not** the engine. `packages/engine-core` is the rules; this file is a
 * balance model of those rules, written to answer one question the engine cannot
 * answer on its own: what happens to a table's win rate when a second Joker is
 * added, and which of the sixteen decisions moves it. Every place the model had
 * to choose because the rule does not exist yet is marked `ASSUMPTION A-n` and
 * listed in README.md — a simulation that hides its assumptions is a way of
 * laundering an opinion into a number.
 *
 * What is modelled:
 *   - four mysteries per detective, cumulative round thresholds 2/3/4
 *   - wrong-guess allowance and elimination on exceeding it
 *   - Joker identification: correct (+1 allowance, once), first wrong (forfeit),
 *     second wrong (eliminated), collective penalty wave
 *   - Joker immunity, elimination target, round-3 timeout
 *   - Joker misdirection, and coordination between two Jokers
 *
 * What is not modelled: chat, bluffs as language, evidence packages as *content*,
 * wills, reconnect latency, human error, or anything the rules do not decide.
 */

import { chance, int, shuffle } from './rng.mjs'
import {
  ACTIONS_PER_ROUND,
  MYSTERIES,
  OPENING_EVIDENCE,
  ROUND_THRESHOLDS,
  WRONG_IDENTIFICATIONS_TO_ELIMINATION,
  allowance,
  collectiveThreshold,
  jokerTarget,
} from './rules.mjs'

/** Reasons a seat can leave the table; the names mirror `EliminationReason`. */
export const REASONS = {
  MISTAKES: 'ORDINARY_MISTAKES',
  ROUND1: 'ROUND_1_QUALIFICATION_FAILED',
  ROUND2: 'ROUND_2_QUALIFICATION_FAILED',
  IDENTIFICATION: 'SECOND_WRONG_JOKER_IDENTIFICATION',
  COLLECTIVE: 'COLLECTIVE_PENALTY',
}

function makeDetective(id, profile) {
  return {
    id,
    role: 'DETECTIVE',
    alive: true,
    connected: true,
    reason: null,
    wrongGuesses: 0,
    solved: new Set(),
    /**
     * Evidence items in hand. Each attempt at a mystery spends one; the attempt
     * *is* the guess, which is the engine's model too: a mystery is solved when a
     * guess against ground truth is right, and a wrong guess is what costs.
     */
    evidence: OPENING_EVIDENCE,
    reward: false,
    rewardForfeited: false,
    wrongIdentifications: 0,
    identifiedCorrectly: false,
    profile,
  }
}

function makeJoker(id, profile) {
  return {
    id,
    role: 'JOKER',
    alive: true,
    connected: true,
    reason: null,
    profile,
    revealed: false,
  }
}

/**
 * Play one match.
 *
 * @param {object} config
 * @param {number} config.players         total seats (even, 4–20)
 * @param {number} config.jokers          1 or 2
 * @param {boolean} config.jokersKnowEachOther  D-1
 * @param {'either'|'both'} config.jokerWinMode D-3 (see ASSUMPTION A-6)
 * @param {'single'|'pair'} config.accusationMode D-4
 * @param {'players'|'detectives'} config.allowanceBasis D-5
 * @param {'perJoker'|'shared'|'none'} config.rewardMode D-6
 * @param {'players'|'detectives'} config.jokerTargetBasis D-7
 * @param {'players'|'perJoker'} config.collectiveMode D-8
 * @param {function} config.next          seeded generator
 * @param {object} config.profiles        { detective, joker } strategy parameters
 */
export function playMatch(config) {
  const {
    players,
    jokers,
    jokersKnowEachOther,
    jokerWinMode,
    accusationMode,
    allowanceBasis,
    rewardMode,
    jokerTargetBasis,
    collectiveMode,
    next,
    profiles,
    actionsPerRound = ACTIONS_PER_ROUND,
    victoryOrder = 'detective-first',
    disconnectRate = 0,
    jokerReveal = false,
    pairCost = 1,
  } = config

  const detectiveCount = players - jokers
  const seats = []
  for (let i = 0; i < players; i += 1) seats.push(i)
  shuffle(next, seats)
  const jokerSeats = new Set(seats.slice(0, jokers))
  const detectiveRoster = Array.isArray(profiles.detective)
    ? profiles.detective
    : [profiles.detective]
  const roster = []
  let detectiveIndex = 0
  for (let i = 0; i < players; i += 1) {
    if (jokerSeats.has(i)) {
      roster.push(makeJoker(i, profiles.joker))
    } else {
      // A mix cycles through its profiles, so a table is not secretly all one agent.
      const profile = detectiveRoster[detectiveIndex % detectiveRoster.length]
      detectiveIndex += 1
      roster.push(makeDetective(i, profile))
    }
  }

  // ASSUMPTION A-5: the allowance is frozen at the deal from the *basis* count,
  // exactly as the engine freezes it from N_initial, and never recalculated.
  const allowanceCount = allowanceBasis === 'detectives' ? detectiveCount : players
  const seatAllowance = allowance(allowanceCount)
  const target = jokerTargetBasis === 'detectives' ? jokerTarget(detectiveCount) : jokerTarget(players)
  const penaltyAt =
    collectiveMode === 'perJoker'
      ? // ASSUMPTION A-7: "per Joker" is operationalised as the threshold divided
        // by the number of Jokers, rounded up. The brief does not define it.
        Math.ceil(collectiveThreshold(players) / jokers)
      : collectiveThreshold(players)

  // ASSUMPTION A-8: a seat disconnects at the deal and never returns. The real
  // game keeps a seat warm for a reconnect; this is the pessimistic pole.
  if (disconnectRate > 0) {
    for (const seat of roster) if (chance(next, disconnectRate)) seat.connected = false
  }

  const state = {
    round: 0,
    outcome: null,
    solver: null,
    roundsPlayed: 0,
    accusations: { correct: 0, wrong: 0, penaltyWaves: 0, accusedJokers: 0 },
    identifiers: new Set(),
    eliminations: 0,
    rewardGranted: 0,
  }

  const livingDetectives = () => roster.filter((s) => s.role === 'DETECTIVE' && s.alive)
  const alive = (seat) => seat.alive && seat.connected
  const eliminationsNeeded = () => target
  const penaltyServed = { value: false }

  function eliminate(seat, reason) {
    if (!seat.alive) return
    seat.alive = false
    seat.reason = reason
    if (seat.role === 'DETECTIVE') state.eliminations += 1
  }

  function jokerVictoryCheck() {
    if (state.outcome) return
    const left = livingDetectives().length
    const byTarget = state.eliminations >= eliminationsNeeded()
    const bySweep = left === 0
    const identitiesSecret = roster.filter((s) => s.role === 'JOKER').every((j) => !j.identifiedByAnyone)
    const modeMet = jokerWinMode === 'either' ? byTarget || bySweep : (byTarget || bySweep) && identitiesSecret
    if (modeMet) {
      state.outcome = 'joker'
      state.cause = bySweep ? 'sweep' : identitiesSecret ? 'target' : 'target-while-identified'
    }
  }

  function detectiveVictoryCheck() {
    if (state.outcome) return
    const winner = livingDetectives().find((s) => s.solved.size >= MYSTERIES)
    if (winner) {
      state.outcome = 'detective'
      state.solver = winner.id
    }
  }

  function settle() {
    // ASSUMPTION A-9: when both victories are true in the same action, the order
    // decides. The engine's own order is documented, not simulated; `victoryOrder`
    // exposes the choice instead of hiding it behind whichever check ran first.
    if (victoryOrder === 'joker-first') {
      jokerVictoryCheck()
      detectiveVictoryCheck()
    } else {
      detectiveVictoryCheck()
      jokerVictoryCheck()
    }
  }

  function collectiveWave() {
    if (penaltyServed.value) return
    if (state.identifiers.size < penaltyAt) return
    penaltyServed.value = true
    state.accusations.penaltyWaves += 1
    for (const id of state.identifiers) {
      const seat = roster[id]
      if (seat && seat.role === 'DETECTIVE') eliminate(seat, REASONS.COLLECTIVE)
    }
  }

  function accuse(seat) {
    const others = roster.filter((s) => s !== seat && s.alive)
    if (others.length === 0) return
    // ASSUMPTION A-13: *whose* name a seat puts forward is a strategy parameter,
    // not something the model can derive from evidence. `identifyAccuracy` is the
    // chance the accusation names a real Joker; otherwise it names an innocent.
    // It stands in for deduction quality, and it is the number that makes the
    // collective penalty reachable at all.
    const jokerSeatsOther = others.filter((s) => s.role === 'JOKER')
    const innocentSeats = others.filter((s) => s.role !== 'JOKER')
    const pickJoker = jokerSeatsOther.length > 0 && chance(next, seat.profile.identifyAccuracy ?? 0.25)
    const first = pickJoker
      ? jokerSeatsOther[int(next, jokerSeatsOther.length)]
      : innocentSeats.length > 0
        ? innocentSeats[int(next, innocentSeats.length)]
        : others[int(next, others.length)]
    const accused = [first]
    if (accusationMode === 'pair' && others.length >= 2) {
      // ASSUMPTION A-4: naming a pair costs the same as naming one suspect. This is
      // the generous reading of D-4; the strict reading (pair costs two) is applied
      // by the `pair-double-cost` variant in sim.mjs.
      const rest = others.filter((s) => s !== first)
      accused.push(rest[int(next, rest.length)])
    }
    const hit = accused.some((s) => s.role === 'JOKER')
    if (hit) {
      state.accusations.correct += 1
      state.accusations.accusedJokers += 1
      if (seat.identifiedCorrectly) return // duplicate: nothing changes (engine refuses it)
      seat.identifiedCorrectly = true
      for (const j of roster) if (j.role === 'JOKER' && accused.includes(j)) j.identifiedByAnyone = true
      const rewardAllowed = seat.rewardForfeited
        ? false
        : rewardMode === 'none'
          ? false
          : rewardMode === 'shared'
            ? state.rewardGranted === 0
            : true
      if (rewardAllowed) {
        seat.reward = true
        seat.rewardForfeited = false
        state.rewardGranted += 1
      }
      // ASSUMPTION A-10: the identifier set holds *detectives who identified
      // correctly*, matching the engine's `correctJokerIdentifiers`; a second
      // correct identification by the same seat adds nothing (a Set).
      state.identifiers.add(seat.id)
      collectiveWave()
    } else {
      state.accusations.wrong += 1
      // A pair that names two innocents is the strict reading of D-4: two wrong
      // suspects, two wrong identifications. Off by default so the generous
      // reading is the control.
      seat.wrongIdentifications += accusationMode === 'pair' ? pairCost : 1
      if (seat.wrongIdentifications === 1) seat.rewardForfeited = true
      if (seat.wrongIdentifications >= WRONG_IDENTIFICATIONS_TO_ELIMINATION) {
        eliminate(seat, REASONS.IDENTIFICATION)
      }
    }
    settle()
  }

  function attemptGuess(seat) {
    const candidates = []
    for (let m = 0; m < MYSTERIES; m += 1) {
      if (!seat.solved.has(m)) candidates.push(m)
    }
    if (candidates.length === 0 || seat.evidence < 1) return false
    const mystery = candidates[int(next, candidates.length)]
    seat.evidence -= 1
    if (chance(next, seat.profile.accuracy)) {
      seat.solved.add(mystery)
      settle()
    } else {
      seat.wrongGuesses += 1
      const budget = seatAllowance + (seat.reward ? 1 : 0)
      if (seat.wrongGuesses > budget) eliminate(seat, REASONS.MISTAKES)
      settle()
    }
    return true
  }

  function act(seat) {
    const p = seat.profile
    const roll = next()
    if (roll < p.accusationRate && state.round >= p.accuseFromRound && !seat.identifiedCorrectly) {
      accuse(seat)
      return
    }
    if (roll < p.accusationRate + p.guessAggression) {
      if (attemptGuess(seat)) return
    }
    if (seat.solved.size === MYSTERIES) return
    if (chance(next, p.infoRate)) seat.evidence += 1
  }

  function jokerTurn(joker) {
    const p = joker.profile
    if (!joker.connected) return
    // ASSUMPTION A-11: misdirection removes one clue unit from a random living
    // detective. It is a bookkeeping abstraction of "the Joker muddied a card",
    // not a claim about how the proposed rule would work.
    const living = livingDetectives()
    if (living.length === 0) return
    if (chance(next, p.misdirectRate)) {
      const victim = living[int(next, living.length)]
      if (victim.evidence > 0) victim.evidence -= 1
    }
    // ASSUMPTION A-12: a late, deliberate revelation raises the accusation rate
    // aimed at the revealing Joker for one round. That is the exploit the brief
    // wants measured, so it is explicit rather than emergent.
    if (jokerReveal && p.deceptive && state.round === ROUND_THRESHOLDS.length && !joker.revealed) {
      joker.revealed = true
      for (const detective of livingDetectives()) {
        if (chance(next, p.revealBait)) {
          const targetJoker = joker
          const hit = targetJoker.alive
          if (hit) {
            state.accusations.correct += 1
            state.accusations.accusedJokers += 1
            if (!detective.identifiedCorrectly) {
              detective.identifiedCorrectly = true
              targetJoker.identifiedByAnyone = true
              if (!detective.rewardForfeited && rewardMode !== 'none') {
                isRewardAllowed(detective) && ((detective.reward = true), (state.rewardGranted += 1))
              }
              state.identifiers.add(detective.id)
              collectiveWave()
            }
          }
        }
      }
      settle()
    }
  }

  function isRewardAllowed(seat) {
    if (seat.rewardForfeited) return false
    return rewardMode === 'shared' ? state.rewardGranted === 0 : true
  }

  for (let round = 1; round <= ROUND_THRESHOLDS.length; round += 1) {
    if (state.outcome) break
    state.round = round
    state.roundsPlayed = round
    const order = shuffle(next, roster.filter((s) => s.alive))
    for (const seat of order) {
      if (state.outcome) break
      if (!alive(seat)) continue
      if (seat.role === 'JOKER') {
        jokerTurn(seat)
        continue
      }
      for (let action = 0; action < actionsPerRound; action += 1) {
        if (state.outcome || !alive(seat)) break
        act(seat)
      }
    }
    if (state.outcome) break
    const required = ROUND_THRESHOLDS[round - 1]
    for (const seat of livingDetectives()) {
      if (seat.solved.size < required) {
        eliminate(seat, round === 1 ? REASONS.ROUND1 : REASONS.ROUND2)
      }
    }
    settle()
    if (state.outcome) break
    if (round === ROUND_THRESHOLDS.length) {
      state.outcome = 'joker' // round-3 timeout: the Joker takes it
      state.cause = 'timeout'
      break
    }
  }

  if (!state.outcome) {
    state.outcome = 'joker'
    state.cause = 'timeout'
  }

  return {
    outcome: state.outcome,
    cause: state.cause ?? (state.outcome === 'detective' ? 'four-mysteries' : 'timeout'),
    solver: state.solver,
    roundsPlayed: state.roundsPlayed,
    eliminations: state.eliminations,
    eliminationsByReason: countReasons(roster),
    accusations: state.accusations,
    meanSolved: mean(roster.filter((s) => s.role === 'DETECTIVE').map((s) => s.solved.size)),
    detectivesAlive: livingDetectives().length,
    target,
    allowance: seatAllowance,
    penaltyAt,
    penaltyServed: penaltyServed.value,
    solverAllowanceLeft: state.solver == null ? null : remaining(roster[state.solver], seatAllowance),
    jokerRevealed: roster.some((s) => s.role === 'JOKER' && s.revealed),
  }
}

function countReasons(roster) {
  const counts = {}
  for (const seat of roster) {
    if (seat.reason) counts[seat.reason] = (counts[seat.reason] ?? 0) + 1
  }
  return counts
}

function mean(values) {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length
}

function remaining(seat, allowanceValue) {
  if (!seat) return null
  return allowanceValue + (seat.reward ? 1 : 0) - seat.wrongGuesses
}
