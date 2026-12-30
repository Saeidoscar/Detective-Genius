/**
 * The rule numbers this simulation uses — mirrored, not imported.
 *
 * Every function names the production implementation it was copied from. The
 * copy is deliberate: this harness must be able to model *proposed* variants
 * (allowance on detectives instead of N, a different collective denominator)
 * without touching `packages/engine-core`, and the game must not gain a second
 * rules source by depending on research code.
 *
 * If a rule changes in the engine, these functions must be re-checked against
 * it by hand. `tools/dual-joker-sim/README.md` says so, and the drift is
 * detectable: `node tools/dual-joker-sim/edges.mjs` asserts the baseline table
 * against `docs/gameplay/CANONICAL_RULES.md`'s published figures.
 *
 * Baseline sources:
 *   - `ValidationRules.calculateInitialAllowance`  A = ceil(N/4) + 1
 *   - `ValidationRules.calculateJokerTarget`       T = ceil(2N/3)
 *   - `DetectiveGameEngine.collectiveEliminationThreshold`  ceil(N/2) over N
 *   - `GameRound.requiredMysteries`                2 / 3 / 4 cumulative
 *   - `CANONICAL_RULES.md` §3-§6
 */

/** Wrong guesses a detective survives: ceil(N/4) + 1. */
export function allowance(playerCount, basis = 'players') {
  return Math.ceil(basis === 'detectives' ? playerCount / 4 : playerCount / 4) + 1
}

/** Ordinary detective eliminations the Joker needs: ceil(2N/3). */
export function jokerTarget(playerCount) {
  return Math.ceil((2 * playerCount) / 3)
}

/** Distinct correct identifiers that trigger the collective penalty: ceil(N/2). */
export function collectiveThreshold(playerCount) {
  return Math.ceil(playerCount / 2)
}

/** Cumulative mysteries required at the end of each round. */
export const ROUND_THRESHOLDS = [2, 3, 4]

/** How many wrong Joker identifications eliminate a detective. */
export const WRONG_IDENTIFICATIONS_TO_ELIMINATION = 2

/** The four mysteries every detective investigates. */
export const MYSTERIES = 4

/**
 * Pacing, calibrated rather than copied.
 *
 * The real game gives a round `N x 5` minutes; this model gives a seat a fixed
 * number of actions and no clock, because a balance question about win rates does
 * not need wall-clock time. The three numbers below were chosen by
 * `sweep.mjs` so that the *control* (one Joker, today's rules) lands in a
 * plausible zone — detectives win roughly half the matches at 8–10 seats, most
 * matches reach round 2 or 3, and a round-3 timeout is a visible ending rather
 * than a curiosity. They are a modelling choice, documented as such; they are not
 * measurements of real play.
 */
export const ACTIONS_PER_ROUND = 5

/** Evidence items a seat must hold to be able to attempt one mystery. */
export const UNITS_PER_MYSTERY = 1

/** Evidence items a seat starts with, having been dealt one sealed package. */
export const OPENING_EVIDENCE = 1

/**
 * The mode matrix. `baseline` is today's single-Joker game; `dual` is the
 * proposed ten-seat flagship with every open question (D-1…D-8) as a switch,
 * so a cell can be read as "this is what that decision would do".
 */
export const MODES = {
  baseline: {
    label: 'single Joker (today)',
    jokers: 1,
  },
  dual: {
    label: 'two Jokers, all defaults as proposed',
    jokers: 2,
    jokersKnowEachOther: true, // D-1 default in the brief
    jokerWinMode: 'either', // D-3: unexplored in the brief, so the permissive pole
    accusationMode: 'single', // D-4: one suspect per accusation
    allowanceBasis: 'players', // D-5: ceil(N/4) is on the table count
    rewardMode: 'perJoker', // D-6
    jokerTargetBasis: 'players', // D-7
    collectiveMode: 'players', // D-8
  },
}

/** Variants explored as sensitivity cells; each is one decision, changed once. */
export const VARIANTS = {
  'D-1 known': { jokersKnowEachOther: true },
  'D-1 unknown': { jokersKnowEachOther: false },
  'D-3 either': { jokerWinMode: 'either' },
  'D-3 both': { jokerWinMode: 'both' },
  'D-4 pair': { accusationMode: 'pair' },
  'D-5 detectives': { allowanceBasis: 'detectives' },
  'D-6 shared': { rewardMode: 'shared' },
  'D-6 none': { rewardMode: 'none' },
  'D-7 detectives': { jokerTargetBasis: 'detectives' },
  'D-8 perJoker': { collectiveMode: 'perJoker' },
}
