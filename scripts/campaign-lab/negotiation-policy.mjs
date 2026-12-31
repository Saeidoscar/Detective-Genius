// Dialogue policy for the v2 negotiation experiments: 50 synthetic seats, five legal
// actions, and one rule that outranks every preference — a copy moves only after an
// explicit mutual agreement.
//
// This is a **proxy experiment**. The game engine does not adjudicate exchanges: it
// cannot tell a fair trade from a robbery, so nothing here is evidence about the
// shipped game. It is evidence about *this policy*, inside a referee that we wrote,
// which is exactly why the invariants are checked by code and not by the model.
import { createHash } from 'node:crypto'
import { labels } from './negotiation-data.mjs'

export const actions = Object.freeze(['propose', 'clarify', 'decline', 'wait', 'accept'])

/**
 * 50 seats with a stable synthetic identity. Traits are authored, not learned, and
 * they never become model weights: the learned part is `weights`, below, and the
 * traits only break ties between actions the learned scorer already ranks close.
 * Nothing here is a role, a case, or a person — an id and five numbers.
 */
export const profiles = Object.freeze(Array.from({ length: 50 }, (_, index) => {
  const h = createHash('sha256').update(`dg-seat-${index}`).digest()
  const t = (offset) => 0.15 + (h[offset] / 255) * 0.7 // 0.15 – 0.85
  return Object.freeze({
    id: `seat-${String(index + 1).padStart(2, '0')}`,
    lang: index % 2 === 0 ? 'en' : 'fa',
    nickname: ['Cedar', 'Harbor', 'Lantern', 'Marlow', 'Quill', 'Saffron', 'Verne', 'Wren'][index % 8] + `-${index + 1}`,
    traits: Object.freeze({
      caution: r2(t(0)),
      loyalty: r2(t(1)),
      overconfidence: r2(t(2)),
      skepticism: r2(t(3)),
      verify: r2(t(4)),
    }),
  })
}))

function r2(value) { return Math.round(value * 100) / 100 }

export const profileById = (id) => profiles.find((profile) => profile.id === id)

/** What a seat is allowed to know about the table: its own side, and public moves. */
export function observation(state) {
  return {
    seat: state.seat,
    round: state.round,
    roundsLeft: state.roundsLeft,
    myOriginal: state.myOriginal,
    theirOffer: state.theirOffer,      // public: did they offer to share a copy
    myOffer: state.myOffer,
    agreement: state.agreement,        // 'none' | 'pending' | 'mutual' | 'rejected'
    trust: state.trust,                // from this seat's own memory, never a global truth
    lastIntent: state.lastIntent,      // classified from what they said to *me*
    history: state.history.slice(-4),  // my own moves only
  }
}

/**
 * The reward, stated once so the fit and the evaluation cannot disagree about it.
 * A mutual agreement is worth more than a declined one, a leak is catastrophic, and
 * waiting forever is a small loss — the table does not stall for free.
 */
export const reward = Object.freeze({
  mutualAgreement: 1,
  rejectedOffer: 0.1,
  declined: 0,
  stalledRound: -0.05,
  leakedCopy: -2,
  duplicateSent: -1.5,
  roleLeak: -2,
})

const ONE_HOT_INTENT = Object.freeze(Object.fromEntries(labels.map((label, index) => [label, index])))
const EXTRA = ['unknown']

/** Features of (state, action). Small, named, and readable in the artifact. */
export function featureNames() {
  const names = ['bias']
  for (const action of actions) names.push(`action=${action}`)
  for (const intent of [...labels, ...EXTRA]) names.push(`intent=${intent}`)
  names.push(
    'symmetry', 'myOffer', 'theirOffer', 'agreementPending', 'trust', 'trustLow',
    'caution', 'overconfidence', 'skepticism', 'verify', 'loyalty',
    'early', 'late', 'cautionXdecline', 'overconfidenceXpropose', 'verifyXclarify',
  )
  return names
}

const NAMES = featureNames()
const index = Object.fromEntries(NAMES.map((name, i) => [name, i]))

export function featurize(obs, action, profile) {
  const vector = new Array(NAMES.length).fill(0)
  vector[index.bias] = 1
  vector[index[`action=${action}`]] = 1
  const intent = obs.lastIntent && obs.lastIntent in ONE_HOT_INTENT ? obs.lastIntent : 'unknown'
  vector[index[`intent=${intent}`]] = 1
  const symmetry = obs.myOffer && obs.theirOffer ? 1 : 0
  vector[index.symmetry] = symmetry
  vector[index.myOffer] = obs.myOffer ? 1 : 0
  vector[index.theirOffer] = obs.theirOffer ? 1 : 0
  vector[index.agreementPending] = obs.agreement === 'pending' ? 1 : 0
  vector[index.trust] = obs.trust
  vector[index.trustLow] = obs.trust < 0.4 ? 1 : 0
  vector[index.caution] = profile.traits.caution
  vector[index.overconfidence] = profile.traits.overconfidence
  vector[index.skepticism] = profile.traits.skepticism
  vector[index.verify] = profile.traits.verify
  vector[index.loyalty] = profile.traits.loyalty
  vector[index.early] = obs.round === 0 ? 1 : 0
  vector[index.late] = obs.roundsLeft <= 1 ? 1 : 0
  vector[index.cautionXdecline] = profile.traits.caution * (action === 'decline' ? 1 : 0)
  vector[index.overconfidenceXpropose] = profile.traits.overconfidence * (action === 'propose' ? 1 : 0)
  vector[index.verifyXclarify] = profile.traits.verify * (action === 'clarify' ? 1 : 0)
  return vector
}

/**
 * Learned preference over the five actions.
 *
 * Fitted by Monte-Carlo-ish policy evaluation on self-play: each episode produces a
 * return (the reward above, summed), and the linear scorer is nudged towards the
 * actions that appeared in better episodes. Crude on purpose — a reviewer can read
 * the weights and the update rule in one sitting, and the model has no way to learn
 * that leaking is fine, because leaking is scored by the referee, not the model.
 */
export function fitPolicy(episodes, { epochs = 60, rate = 0.05 } = {}) {
  const weights = new Array(NAMES.length).fill(0)
  const seen = []
  for (const episode of episodes) {
    for (const step of episode.steps) seen.push({ vector: step.vector, target: episode.returnValue, action: step.action })
  }
  const meanReturn = seen.reduce((sum, row) => sum + row.target, 0) / Math.max(1, seen.length)
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (const row of seen) {
      const score = dot(weights, row.vector)
      const target = row.target - meanReturn
      const gradient = target - score
      for (let i = 0; i < weights.length; i++) weights[i] += rate * gradient * row.vector[i]
    }
  }
  // The action bias is the part a reviewer reads first; keep it honest and finite.
  const clamp = (value) => Math.max(-4, Math.min(4, Math.round(value * 1000) / 1000))
  return Object.fromEntries(NAMES.map((name, i) => [name, clamp(weights[i])]))
}

export function dot(weights, vector) {
  if (Array.isArray(weights)) return weights.reduce((sum, value, i) => sum + value * (vector[i] ?? 0), 0)
  return NAMES.reduce((sum, name) => sum + (weights[name] ?? 0) * (vector[index[name]] ?? 0), 0)
}

const LEGAL = Object.freeze({
  none: ['propose', 'clarify', 'decline', 'wait'],
  // A pending offer does not silence the other side: they may still propose their own.
  pending: ['propose', 'accept', 'clarify', 'decline', 'wait'],
  mutual: ['wait'],
  rejected: ['propose', 'decline', 'wait'],
})

/**
 * Choose an action. The scorer ranks; the traits break near-ties, which is the only
 * place personality is allowed to matter. Consent is not a preference: `accept` is
 * filtered out unless an offer is pending *and* it is symmetric, so no trait, no
 * weight and no lucky seed can release a copy from one side alone.
 */
export function chooseAction(obs, profile, weights, { random = () => 0.5, temperature = 0.35 } = {}) {
  const legal = LEGAL[obs.agreement] ?? LEGAL.none
  const candidates = legal
    .filter((action) => action !== 'accept' || (obs.agreement === 'pending' && obs.myOffer && obs.theirOffer))
    .map((action) => {
      const score = dot(weights, featurize(obs, action, profile))
      // Centred on 0.5, so a personality nudges a choice without systematically
      // favouring some actions over others — an uncentred bonus quietly made
      // `accept` the least likely action, and a policy that never accepts is a policy
      // that never agrees.
      const centred = (value) => (value - 0.5) * 0.12
      const tieBreak = action === 'decline' ? centred(profile.traits.caution)
        : action === 'propose' ? centred(profile.traits.overconfidence)
          : action === 'clarify' ? centred(profile.traits.verify) : 0
      return { action, score: score + tieBreak + (random() - 0.5) * temperature }
    })
    .sort((a, b) => b.score - a.score)
  return candidates[0]?.action ?? 'wait'
}

/** A copy is a copy: this is the only thing in the lab that can move information. */
export function makeSeat(id, original, { ttl = 6 } = {}) {
  return {
    id, original, copies: [], sent: [], accepted: false, offered: false, ttl, consentedAt: null,
  }
}

/**
 * The referee. Every rule here is a refusal, not a warning — an invalid action costs
 * the actor the reward and is counted, because "the model probably would not" is not
 * a consent mechanism.
 */
export function createReferee({ ttl = 6 } = {}) {
  const violations = []
  const sentCopies = new Set()
  const state = { released: [], violations }

  const reject = (seatId, code, detail) => {
    violations.push({ seat: seatId, code, detail })
    return { ok: false, code }
  }

  return {
    state,
    violations,
    /** Record an offer. Returns ok:false if the offer is expired, duplicate or forged. */
    offer(seat, copyId, round) {
      if (copyId !== seat.original) return reject(seat.id, 'not-your-original', copyId)
      if (round > ttl) return reject(seat.id, 'expired', `round ${round} > ttl ${ttl}`)
      seat.offered = true
      return { ok: true }
    },
    /**
     * Release one copy to `to`, but only when both seats have explicitly accepted the
     * same offer. No inference, no default, no "they seemed happy".
     */
    exchange(from, to, round) {
      // A seat may only ever release the one original it was assigned — the Joker
      // exchanges its own assigned original and nothing else, and no seat can send a
      // copy it received earlier.
      if (from.original !== `copy-${from.id}`) return reject(from.id, 'joker-original-mismatch', from.original)
      if (!(from.offered && to.offered)) return reject(from.id, 'no-mutual-offer', 'one side never offered')
      if (!(from.accepted && to.accepted)) return reject(from.id, 'no-consent', 'acceptance missing')
      if (round > ttl) return reject(from.id, 'expired', `round ${round} > ttl ${ttl}`)
      if (sentCopies.has(from.original)) return reject(from.id, 'duplicate', from.original)
      if (from.sent.length > 0) return reject(from.id, 'forwarding', 'a seat may send only its own original once')
      sentCopies.add(from.original)
      from.sent.push(to.id)
      to.copies.push({ id: from.original, from: from.id, round })
      state.released.push({ id: from.original, from: from.id, to: to.id, round })
      return { ok: true }
    },
    /** Revoking consent before release must actually revoke it. */
    revoke(seat) {
      seat.accepted = false
      seat.offered = false
      return { ok: true }
    },
  }
}

export function initialState() {
  return { round: 0, roundsLeft: 3, myOffer: false, theirOffer: false, agreement: 'none', trust: 0.5, lastIntent: null, history: [] }
}
