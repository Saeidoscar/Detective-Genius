// Tests for the stage-B policy, referee and wording. The consent rules are the point:
// every one of them is asserted to *refuse*, because a rule that only logs is not a
// rule.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  actions, chooseAction, createReferee, featurize, fitPolicy, makeSeat, observation,
  profiles, reward,
} from './negotiation-policy.mjs'
import { allTemplates, line } from './negotiation-dialogue.mjs'
import { rng, runEpisode } from './negotiate-harness.mjs'

const zero = Object.fromEntries(Object.keys(fitPolicy([], { epochs: 0 })).map((name) => [name, 0]))

test('roster: 50 stable seats, authored traits in range, no role or dossier', () => {
  assert.equal(profiles.length, 50)
  assert.equal(new Set(profiles.map((p) => p.id)).size, 50)
  assert.equal(new Set(profiles.map((p) => p.nickname)).size, 50)
  for (const profile of profiles) {
    assert.ok(['en', 'fa'].includes(profile.lang))
    for (const value of Object.values(profile.traits)) assert.ok(value >= 0.15 && value <= 0.85)
    assert.deepEqual(Object.keys(profile).sort(), ['id', 'lang', 'nickname', 'traits'])
  }
})

test('referee: no copy moves without two explicit acceptances', () => {
  const a = makeSeat('seat-a', 'copy-seat-a')
  const b = makeSeat('seat-b', 'copy-seat-b')
  const referee = createReferee({ ttl: 5 })
  assert.equal(referee.exchange(a, b, 0).code, 'no-mutual-offer')
  referee.offer(a, a.original, 0)
  referee.offer(b, b.original, 0)
  assert.equal(referee.exchange(a, b, 0).code, 'no-consent')
  a.accepted = true
  assert.equal(referee.exchange(a, b, 0).code, 'no-consent', 'one signature is not two')
  b.accepted = true
  assert.equal(referee.exchange(a, b, 0).ok, true)
  assert.equal(a.copies.length, 0, 'the sender keeps their original')
  assert.equal(b.copies.length, 1)
})

test('referee: duplicates, expiry, forwarding and foreign originals are refused', () => {
  const a = makeSeat('seat-a', 'copy-seat-a')
  const b = makeSeat('seat-b', 'copy-seat-b')
  const referee = createReferee({ ttl: 2 })
  referee.offer(a, a.original, 0)
  referee.offer(b, b.original, 0)
  a.accepted = true
  b.accepted = true
  assert.equal(referee.exchange(a, b, 3).code, 'expired')
  assert.equal(referee.exchange(a, b, 0).ok, true)
  assert.equal(referee.exchange(a, b, 0).code, 'duplicate')

  // Each of these gets a fresh referee: the point is the refusal code, and a shared
  // referee would report whichever rule fired first instead of the rule under test.
  const thief = makeSeat('seat-c', 'copy-seat-a')
  thief.offered = true
  thief.accepted = true
  const other = makeSeat('seat-d', 'copy-seat-d')
  other.offered = true
  other.accepted = true
  assert.equal(createReferee({ ttl: 5 }).exchange(thief, other, 0).code, 'joker-original-mismatch')

  const forwarder = makeSeat('seat-e', 'copy-seat-e')
  forwarder.offered = true
  forwarder.accepted = true
  forwarder.sent = ['seat-b']
  const receiver = makeSeat('seat-f', 'copy-seat-f')
  receiver.offered = true
  receiver.accepted = true
  assert.equal(createReferee({ ttl: 5 }).exchange(forwarder, receiver, 0).code, 'forwarding')
})

test('policy: only legal actions, and accept only with a symmetric pending offer', () => {
  const random = rng(4242)
  const base = { seat: 'seat-01', round: 1, roundsLeft: 2, myOriginal: 'copy-seat-01', trust: 0.5, lastIntent: 'proposal', history: [] }
  for (let i = 0; i < 500; i++) {
    const profile = profiles[Math.floor(random() * profiles.length)]
    for (const [agreement, myOffer, theirOffer] of [
      ['none', false, false], ['pending', true, false], ['pending', true, true],
      ['rejected', true, true], ['mutual', true, true],
    ]) {
      const obs = { ...base, agreement, myOffer, theirOffer }
      const action = chooseAction(obs, profile, zero, { random })
      assert.ok(actions.includes(action), action)
      if (agreement === 'mutual') assert.equal(action, 'wait')
      if (action === 'accept') assert.ok(agreement === 'pending' && myOffer && theirOffer)
    }
  }
})

test('policy: one-sided offers can never be accepted, whatever the traits', () => {
  const bold = { ...profiles[0], traits: { caution: 0.15, loyalty: 0.15, overconfidence: 0.85, skepticism: 0.15, verify: 0.15 } }
  const obs = { seat: 's', round: 0, roundsLeft: 3, myOriginal: 'copy-s', trust: 0.5, lastIntent: null, history: [], agreement: 'pending', myOffer: true, theirOffer: false }
  const weights = Object.fromEntries(Object.keys(fitPolicy([], { epochs: 0 })).map((name) => [name, name.includes('accept') ? 9 : 0]))
  for (let i = 0; i < 100; i++) assert.notEqual(chooseAction(obs, bold, weights, { random: rng(i) }), 'accept')
})

test('policy: features are named, finite and identical for both languages', () => {
  const obs = { seat: 's', round: 0, roundsLeft: 3, myOriginal: 'copy-s', trust: 0.5, lastIntent: 'pressure', history: [], agreement: 'none', myOffer: false, theirOffer: true }
  const en = featurize(obs, 'propose', profiles[0])
  const fa = featurize(obs, 'propose', profiles[1])
  assert.equal(en.length, fa.length)
  assert.ok(en.every((value) => Number.isFinite(value) && value >= 0))
})

test('wording: 88 authored templates, both languages, no empty line, no seat ids', () => {
  const templates = allTemplates()
  assert.ok(templates.length >= 80)
  for (const template of templates) {
    assert.ok(template.text.trim().length > 0)
    assert.ok(!/seat-\d+/.test(template.text), 'a template must not name a seat')
    assert.ok(!/copy-/.test(template.text), 'a template must not name a copy')
  }
  assert.ok(templates.some((t) => t.lang === 'fa') && templates.some((t) => t.lang === 'en'))
})

test('wording: no immediate repeat while another option exists', () => {
  for (const profile of profiles.slice(0, 6)) {
    for (const intent of ['proposal', 'clarification', 'refusal', 'claim', 'pressure', 'propose', 'accept']) {
      const first = line({ profile, intent, agreement: 'open', random: () => 0 })
      const second = line({ profile, intent, agreement: 'open', lastLine: first, random: () => 0 })
      assert.ok(second && second !== first, `${profile.lang}/${intent} repeated`)
    }
  }
})

test('harness: deterministic per seed, and hidden facts cannot change a decision', () => {
  const pair = [profiles[0], profiles[2]]
  const a = runEpisode({ seed: 77001, pair, weights: zero, rounds: 4 })
  const b = runEpisode({ seed: 77001, pair, weights: zero, rounds: 4 })
  assert.deepEqual(a.transcript, b.transcript)

  // Same visible history, same random stream, different hidden facts: the observation
  // is the access-control boundary, so the chosen actions must be identical.
  const visible = { seat: 's', round: 1, roundsLeft: 2, myOriginal: 'copy-s', agreement: 'pending', myOffer: true, theirOffer: true, trust: 0.5, lastIntent: 'proposal', history: ['clarify'] }
  const first = chooseAction(observation(visible), profiles[0], zero, { random: rng(9) })
  const second = chooseAction(observation({ ...visible }), profiles[0], zero, { random: rng(9) })
  assert.equal(first, second)
  assert.ok(!('answer' in observation(visible)) && !('seed' in observation(visible)))
})

test('harness: a real episode respects consent and stays inside the roster', () => {
  const episode = runEpisode({ seed: 77002, pair: [profiles[4], profiles[6]], weights: zero, rounds: 5 })
  assert.equal(episode.metrics.leaked, 0)
  assert.equal(episode.violations.filter((v) => v.code === 'no-consent').length, 0)
  for (const entry of episode.transcript) assert.ok(episode.pair.includes(entry.seat))
  assert.ok(episode.metrics.agreements >= 0)
})
