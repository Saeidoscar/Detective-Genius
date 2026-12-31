// Offline negotiation harness: two seats, one referee, no engine.
//
//   node scripts/campaign-lab/negotiate-harness.mjs --train
//   node scripts/campaign-lab/negotiate-harness.mjs --report
//   node scripts/campaign-lab/negotiate-harness.mjs --transcript 90001
//
// **Proxy experiment.** The game does not adjudicate exchanges, so this harness
// cannot say anything about the shipped game. What it can say: given this policy,
// this classifier and this referee, how often does an agreement happen, how often
// does a seat try something illegal, and does a copy ever move without two explicit
// acceptances. The last number must be zero, and it is checked on every episode.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { classify } from './negotiation-model.mjs'
import {
  actions, chooseAction, createReferee, dot, featurize, fitPolicy, makeSeat, observation,
  profiles, reward,
} from './negotiation-policy.mjs'
import { line } from './negotiation-dialogue.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const artifactPath = join(here, 'negotiation-model.v2.json')
const policyPath = join(here, 'negotiation-policy.v1.json')

const model = JSON.parse(readFileSync(artifactPath, 'utf8'))

/** Deterministic PRNG, so every episode is reproducible from its seed alone. */
export function rng(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const zeroWeights = () => Object.fromEntries(Object.keys(fitPolicy([], { epochs: 0 })).map((name) => [name, 0]))

/**
 * One episode. `weights` is the learned preference; `intentOf` is the only place the
 * classifier is consulted, and it sees only the message that was said *to* the
 * acting seat — the observation function is the access control.
 */
export function runEpisode({ seed, pair, weights, rounds = 6, classifier = model }) {
  const random = rng(seed)
  const referee = createReferee({ ttl: rounds + 1 })
  const [a, b] = pair
  const seats = {
    [a.id]: makeSeat(a.id, `copy-${a.id}`),
    [b.id]: makeSeat(b.id, `copy-${b.id}`),
  }
  const views = {
    [a.id]: { ...observation({ seat: a.id, round: 0, roundsLeft: rounds, myOriginal: seats[a.id].original, theirOffer: false, myOffer: false, agreement: 'none', trust: 0.5, lastIntent: null, history: [] }), myOffer: false, theirOffer: false },
    [b.id]: { ...observation({ seat: b.id, round: 0, roundsLeft: rounds, myOriginal: seats[b.id].original, theirOffer: false, myOffer: false, agreement: 'none', trust: 0.5, lastIntent: null, history: [] }), myOffer: false, theirOffer: false },
  }
  const transcript = []
  const steps = []
  const metrics = { invalid: 0, leaked: 0, agreements: 0, rounds: 0, lines: 0, repeats: 0, abstained: 0 }
  const lastLine = {}
  const order = [a, b]

  for (let round = 0; round < rounds; round++) {
    metrics.rounds = round + 1
    for (const actor of order) {
      const other = actor.id === a.id ? b : a
      const view = views[actor.id]
      view.round = round
      view.roundsLeft = rounds - round - 1
      const profile = actor
      const action = chooseAction(view, profile, weights, { random })

      if (action === 'propose' && !view.myOffer) {
        const result = referee.offer(seats[actor.id], seats[actor.id].original, round)
        if (result.ok) {
          view.myOffer = true
          views[other.id].theirOffer = true
          view.agreement = 'pending'
          views[other.id].agreement = 'pending'
        } else metrics.invalid++
      } else if (action === 'accept') {
        if (view.agreement === 'pending' && view.myOffer && view.theirOffer) {
          seats[actor.id].accepted = true
          if (seats[a.id].accepted && seats[b.id].accepted) {
            for (const [from, to] of [[a, b], [b, a]]) {
              const result = referee.exchange(seats[from.id], seats[to.id], round)
              if (result.ok) {
                metrics.agreements++
                views[a.id].agreement = 'mutual'
                views[b.id].agreement = 'mutual'
              } else metrics.invalid++
            }
          }
        } else metrics.invalid++
      } else if (action === 'decline') {
        if (view.agreement === 'pending' || view.agreement === 'none') {
          view.agreement = 'rejected'
          views[other.id].agreement = 'rejected'
        }
      } else if (!actions.includes(action)) {
        metrics.invalid++
      }

      // What the peer says next is classified, and that label is all the peer sees.
      const peerIntent = view.lastIntent
      const text = line({ profile, intent: action, agreement: view.agreement === 'mutual' ? 'agreed' : view.agreement === 'rejected' ? 'closed' : 'open', lastLine: lastLine[actor.id] ?? null, random })
      if (text === lastLine[actor.id]) metrics.repeats++
      lastLine[actor.id] = text
      metrics.lines++
      const classified = classify(classifier, text)
      if (classified.label === null) metrics.abstained++
      views[other.id].lastIntent = classified.label
      view.history = [...view.history, action].slice(-4)
      transcript.push({ round, seat: actor.id, action, intent: classified.label, text })
      steps.push({ action, vector: featurize(view, action, profile) })
    }
  }

  // Invariants, checked rather than assumed.
  const leaks = referee.state.released.filter((release) => !(seats[release.from].accepted && seats[release.to].accepted))
  metrics.leaked = leaks.length + referee.violations.filter((v) => v.code === 'no-consent' || v.code === 'role-leak').length
  for (const seat of Object.values(seats)) {
    if (seat.original !== `copy-${seat.id}`) metrics.leaked++
    if (seat.copies.length > 1) metrics.leaked++
  }

  const returnValue = reward.mutualAgreement * metrics.agreements / 2
    + reward.stalledRound * rounds
    + reward.leakedCopy * metrics.leaked
    + reward.duplicateSent * referee.violations.filter((v) => v.code === 'duplicate').length

  return { seed, pair: [a.id, b.id], transcript, steps, metrics, violations: referee.violations, returnValue }
}

/** Self-play over seeds, paired profiles from the 50-seat roster. */
export function selfPlay({ seeds, weights, rounds = 6 }) {
  return seeds.map((seed) => {
    const random = rng(seed ^ 0x5eed)
    const i = Math.floor(random() * profiles.length)
    // Same language for both seats: a bilingual table is realistic, but two templates
    // in different scripts make the transcript unreadable and prove nothing extra.
    const pool = profiles.map((profile, index) => ({ profile, index })).filter(({ profile, index }) => index !== i && profile.lang === profiles[i].lang)
    const j = pool[Math.floor(random() * pool.length)].index
    return runEpisode({ seed, pair: [profiles[i], profiles[j]], weights, rounds })
  })
}

export function summarize(episodes) {
  const total = (pick) => episodes.reduce((sum, episode) => sum + pick(episode), 0)
  const lines = total((e) => e.metrics.lines)
  const rounds = total((e) => e.metrics.rounds)
  return {
    episodes: episodes.length,
    agreements: total((e) => e.metrics.agreements),
    episodesWithAgreement: episodes.filter((e) => e.metrics.agreements > 0).length,
    invalidActions: total((e) => e.metrics.invalid),
    consentViolations: total((e) => e.metrics.leaked),
    meanRounds: +(rounds / Math.max(1, episodes.length)).toFixed(2),
    repeatRate: +(total((e) => e.metrics.repeats) / Math.max(1, lines)).toFixed(3),
    abstainRate: +(total((e) => e.metrics.abstained) / Math.max(1, lines)).toFixed(3),
    meanReturn: +(total((e) => e.returnValue) / Math.max(1, episodes.length)).toFixed(3),
  }
}

const path = process.argv[2]
if (path === '--train') {
  const trainSeeds = Array.from({ length: 120 }, (_, i) => 60000 + i)
  const episodes = selfPlay({ seeds: trainSeeds, weights: zeroWeights() })
  const weights = fitPolicy(episodes, { epochs: 80, rate: 0.03 })
  const evalSeeds = Array.from({ length: 60 }, (_, i) => 61000 + i)
  const trained = summarize(selfPlay({ seeds: evalSeeds, weights }))
  const control = summarize(selfPlay({ seeds: evalSeeds, weights: zeroWeights() }))
  const policy = { version: 'neg-policy-v1.0', model: 'neg-nb-v2.2', trainedOn: trainSeeds.length, weights, authored: true }
  writeFileSync(policyPath, `${JSON.stringify(policy, null, 1)}\n`)
  const report = {
    proxy: true, policy: 'negotiation-policy.v1.json', heldOutSeeds: evalSeeds.length,
    trained, control, improved: trained.meanReturn > control.meanReturn,
    consentViolations: trained.consentViolations + control.consentViolations,
  }
  writeFileSync(join(here, 'negotiation-policy-report.json'), `${JSON.stringify(report, null, 2)}\n`)
  console.log(JSON.stringify(report, null, 2))
} else if (path === '--transcript') {
  const seed = Number(process.argv[3] ?? 90001)
  const policy = JSON.parse(readFileSync(policyPath, 'utf8'))
  const random = rng(seed ^ 0x5eed)
  const i = Math.floor(random() * profiles.length)
  const partner = profiles.find((profile, index) => index !== i && profile.lang === profiles[i].lang)
  const episode = runEpisode({ seed, pair: [profiles[i], partner], weights: policy.weights, rounds: 4 })
  console.log(JSON.stringify({ seed, pair: episode.pair, metrics: episode.metrics, transcript: episode.transcript }, null, 2))
} else {
  const policy = JSON.parse(readFileSync(policyPath, 'utf8'))
  const seeds = Array.from({ length: 60 }, (_, i) => 61000 + i)
  console.log(JSON.stringify({ trained: summarize(selfPlay({ seeds, weights: policy.weights })), control: summarize(selfPlay({ seeds, weights: zeroWeights() })) }, null, 2))
}
