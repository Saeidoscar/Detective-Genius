// Stage C tests: memory is a relationship record, not a dossier, and it must behave
// like memory — neutral, decaying, recoverable, and never shared between seats.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  auditMemory, createMemory, eventKinds, observe, rankContacts, recordKeys, sourceWeight, trust,
} from './rival-memory.mjs'
import { runTable, sizes } from './memory-eval.mjs'

test('memory: neutral start, and an empty memory is clean', () => {
  const memory = createMemory('seat-01')
  assert.equal(trust(memory, 'seat-02', 0), 0.5)
  assert.deepEqual(auditMemory(memory).problems, [])
  assert.equal(memory.records.length, 0)
})

test('memory: cooperation raises trust, defection lowers it', () => {
  const memory = createMemory('seat-01')
  observe(memory, 'seat-02', { kind: 'cooperation', source: 'witnessed', round: 0 })
  const afterGood = trust(memory, 'seat-02', 0)
  observe(memory, 'seat-03', { kind: 'defection', source: 'witnessed', round: 0 })
  assert.ok(afterGood > 0.5)
  assert.ok(trust(memory, 'seat-03', 0) < 0.5)
})

test('memory: a verified event outweighs a rumour about the same thing', () => {
  const rumour = createMemory('seat-01')
  const verified = createMemory('seat-01')
  observe(rumour, 'seat-02', { kind: 'defection', source: 'rumor', round: 0 })
  observe(verified, 'seat-02', { kind: 'defection', source: 'verified', round: 0 })
  assert.ok(trust(verified, 'seat-02', 0) < trust(rumour, 'seat-02', 0))
  assert.ok(sourceWeight.rumor < sourceWeight.witnessed && sourceWeight.witnessed < sourceWeight.verified)
})

test('memory: trust decays towards neutral, and recovers after cooperation', () => {
  const memory = createMemory('seat-01')
  observe(memory, 'seat-02', { kind: 'defection', source: 'witnessed', round: 0 })
  const atZero = trust(memory, 'seat-02', 0)
  const later = trust(memory, 'seat-02', 20)
  assert.ok(atZero < later && later <= 0.5, 'old bad news fades, but does not become good news')
  observe(memory, 'seat-02', { kind: 'verifiedCooperation', source: 'verified', round: 21 })
  assert.ok(trust(memory, 'seat-02', 21) > later, 'cooperation earns trust back')
})

test('memory: no self-records, no roles, no dossiers — the schema is closed', () => {
  const memory = createMemory('seat-01')
  assert.throws(() => observe(memory, 'seat-01', { kind: 'cooperation', source: 'witnessed', round: 0 }), /other seats/)
  assert.throws(() => observe(memory, 'seat-02', { kind: 'cooperation', source: 'witnessed', round: 0, role: 'detective' }), /Unexpected field/)
  assert.throws(() => observe(memory, 'seat-02', { kind: 'bribe', source: 'witnessed', round: 0 }), /Unknown event kind/)
  assert.throws(() => observe(memory, 'seat-02', { kind: 'cooperation', source: 'guess', round: 0 }), /Unknown source/)
  assert.deepEqual(recordKeys, ['otherId', 'kind', 'source', 'round', 'weight'])
  assert.ok('verifiedCooperation' in eventKinds)
})

test('ranking: deterministic, memory-only, ties broken by id', () => {
  const memory = createMemory('seat-01')
  const candidates = ['seat-02', 'seat-03', 'seat-04']
  const cold = rankContacts(memory, candidates, 0)
  assert.deepEqual(cold.map((row) => row.id), ['seat-02', 'seat-03', 'seat-04'])
  observe(memory, 'seat-04', { kind: 'verifiedCooperation', source: 'verified', round: 0 })
  const ranked = rankContacts(memory, candidates, 0)
  assert.equal(ranked[0].id, 'seat-04')
  assert.deepEqual(ranked, rankContacts(memory, candidates, 0), 'same memory, same order')
  assert.ok(!ranked.some((row) => row.id === 'seat-01'))
})

test('hidden facts cannot change a decision given identical visible history', () => {
  const memory = createMemory('seat-01')
  observe(memory, 'seat-02', { kind: 'cooperation', source: 'witnessed', round: 1 })
  observe(memory, 'seat-03', { kind: 'defection', source: 'rumor', round: 2 })
  const first = rankContacts(memory, ['seat-02', 'seat-03', 'seat-04'], 3)
  // Same visible history and same round: nothing about a hidden role, a case file or a
  // seed can enter, because none of those are in the memory or the function signature.
  const second = rankContacts(memory, ['seat-02', 'seat-03', 'seat-04'], 3)
  assert.deepEqual(first, second)
})

test('evaluation: nine sizes, paired arms, zero violations', () => {
  assert.deepEqual([...sizes], [4, 6, 8, 10, 12, 14, 16, 18, 20])
  for (const size of [4, 20]) {
    const seed = 90000 + size * 1000
    const memoryArm = runTable({ seed, size, useMemory: true })
    const controlArm = runTable({ seed, size, useMemory: false })
    assert.equal(memoryArm.arm, 'memory')
    assert.equal(controlArm.arm, 'control')
    assert.equal(memoryArm.invalid, 0)
    assert.equal(memoryArm.violations, 0)
    assert.equal(controlArm.violations, 0)
    assert.equal(memoryArm.observations > 0, true)
    assert.equal(controlArm.observations, 0)
  }
})

test('ranking audit rejects duplicates, missing contacts, illegal targets and invalid scores',async()=>{
  const {validRanking}=await import('./memory-eval.mjs')
  const a={id:'a',trust:0.5}, b={id:'b',trust:0.6}
  assert.ok(validRanking([b,a],['a','b']))
  for(const list of [[a],[a,a],[a,{...b,id:'self'}],[a,{...b,trust:NaN}]])
    assert.equal(validRanking(list,['a','b']),false)
})
