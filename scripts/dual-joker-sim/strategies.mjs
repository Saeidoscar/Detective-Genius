/**
 * Agent policies, as plain parameter sets rather than code.
 *
 * A simulation of a social game can quietly decide its own answer by writing one
 * clever detective and one dull Joker, so every profile below is published as
 * numbers the reader can argue with, and the harness runs each cell under more
 * than one mix.
 *
 * Vocabulary:
 *   infoRate        probability a probe adds a clue unit
 *   guessAggression probability of spending an action on a guess when one is possible
 *   accuracy        probability a submitted guess is correct
 *   accusationRate  probability of spending an action on a Joker accusation
 *   accuseFromRound earliest round the agent accuses
 *   identifyAccuracy chance an accusation names a real Joker (deduction quality)
 *   misdirectRate   (Joker) probability per round of muddying one detective's clue
 *   deceptive       (Joker) willing to reveal late to bait collective accusations
 *   revealBait      (Joker) probability that a living detective takes the bait
 *
 * None of the detective profiles is omniscient: they never look at the solution
 * map, and their accuracy is a stand-in for reasoning quality, not knowledge.
 */

export const DETECTIVE_PROFILES = {
  random: {
    infoRate: 0.55,
    guessAggression: 0.5,
    accuracy: 0.45,
    accusationRate: 0.2,
    accuseFromRound: 1,
    identifyAccuracy: 0.2,
  },
  cautious: {
    infoRate: 0.6,
    guessAggression: 0.4,
    accuracy: 0.62,
    accusationRate: 0.1,
    accuseFromRound: 2,
    identifyAccuracy: 0.3,
  },
  evidence: {
    infoRate: 0.65,
    guessAggression: 0.45,
    accuracy: 0.75,
    accusationRate: 0.2,
    accuseFromRound: 2,
    identifyAccuracy: 0.5,
  },
  /**
   * `coalition` is the same detective with better information: it stands in for
   * the proposed committees and exchanges, which do not exist yet. It appears
   * only in a labelled sensitivity cell, never in the control runs.
   */
  coalition: {
    infoRate: 0.78,
    guessAggression: 0.45,
    accuracy: 0.8,
    accusationRate: 0.2,
    accuseFromRound: 2,
    identifyAccuracy: 0.6,
  },
}

export const JOKER_PROFILES = {
  passive: { misdirectRate: 0.15, deceptive: false, revealBait: 0 },
  active: { misdirectRate: 0.3, deceptive: false, revealBait: 0 },
  colluding: { misdirectRate: 0.38, deceptive: false, revealBait: 0 },
  deceptive: { misdirectRate: 0.3, deceptive: true, revealBait: 0.5 },
}

/** The three mixes every cell is run under, so one profile cannot decide the answer. */
export const MIXES = {
  'mostly cautious': { detective: 'cautious', joker: 'active' },
  'mostly evidence': { detective: 'evidence', joker: 'active' },
  coalition: { detective: 'coalition', joker: 'active' },
  mixed: {
    detectives: ['random', 'cautious', 'evidence'],
    joker: 'active',
  },
}
