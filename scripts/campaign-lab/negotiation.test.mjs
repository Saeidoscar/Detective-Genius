// Tests for the v2 negotiation intent work. They check the *data contract* and the
// *model contract*, not the accuracy numbers — accuracy is in the report, because a
// test that asserts "F1 is 0.68" is a test that has to be edited whenever the data
// changes, and then it stops meaning anything.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  families, unknowns, oosTrain, labels, labelNotes, datasetVersion, normalize, manifest,
} from './negotiation-data.mjs'
import {
  baselinePredict, canonical, classify, contentTokens, datasetChecksum, falseAcceptance,
  features, fit, macroF1, modelVersion, rejectLabel, stopwords,
} from './negotiation-model.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const artifact = JSON.parse(readFileSync(join(here, 'negotiation-model.v2.json'), 'utf8'))

test('dataset: six labels, every one with written boundaries', () => {
  assert.equal(labels.length, 6)
  for (const label of labels) {
    assert.equal(typeof labelNotes[label], 'string')
    assert.ok(labelNotes[label].length > 30, `${label} needs a real boundary`)
  }
})

test('dataset: frozen split sizes per intent and language are at least 5/2/3', () => {
  const counts = new Map()
  for (const family of families) {
    const key = `${family.lang}/${family.intent}/${family.split}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  for (const lang of ['en', 'fa']) {
    for (const intent of labels) {
      assert.ok((counts.get(`${lang}/${intent}/train`) ?? 0) >= 5, `${lang}/${intent}/train`)
      assert.ok((counts.get(`${lang}/${intent}/dev`) ?? 0) >= 2, `${lang}/${intent}/dev`)
      assert.ok((counts.get(`${lang}/${intent}/test`) ?? 0) >= 3, `${lang}/${intent}/test`)
    }
  }
})

test('dataset: no normalized utterance appears in two splits', () => {
  const seen = new Map()
  for (const family of families) {
    for (const text of family.texts) {
      const key = normalize(text)
      const previous = seen.get(key)
      if (previous) {
        assert.equal(previous.split, family.split, `leak: "${key}" in ${previous.id} and ${family.id}`)
      } else {
        seen.set(key, { id: family.id, split: family.split, lang: family.lang })
      }
    }
  }
})

test('dataset: unknowns exist in both languages and both kinds', () => {
  const kinds = new Set(unknowns.map((entry) => `${entry.lang}/${entry.kind}`))
  for (const key of ['en/off-topic', 'en/ambiguous', 'fa/off-topic', 'fa/ambiguous']) {
    assert.ok(kinds.has(key), key)
  }
  assert.ok(unknowns.length >= 24)
})

test('dataset: the manifest is stable and covers every family exactly once', () => {
  const listed = Object.values(manifest()).flat().sort()
  const ids = families.map((family) => family.id).sort()
  assert.deepEqual(listed, ids)
})

test('normalization: Persian spelling variants collapse, punctuation does not add samples', () => {
  assert.equal(normalize('نميدم'), normalize('نمی‌دم'))
  assert.equal(normalize('نمی‌دم'), 'نمیدم')
  assert.equal(normalize('كتاب'), normalize('کتاب'))
  assert.equal(normalize('تبادل!'), normalize('تبادل'))
  assert.equal(normalize('  swap   files  '), 'swap files')
})

test('artifact: versioned, checksummed and signed with the data it was fitted on', () => {
  assert.equal(artifact.modelVersion, modelVersion)
  assert.equal(artifact.dataset.version, datasetVersion)
  assert.equal(artifact.dataset.checksum, datasetChecksum())
  assert.equal(artifact.rejectLabel, rejectLabel)
  assert.equal(artifact.classes.length, labels.length + 1)
  assert.ok(artifact.vocabularySize > 100)
  assert.ok(typeof artifact.gate.margin === 'number')
  assert.ok(typeof artifact.gate.rejectGap === 'number')
})

test('artifact: holds counts, not sentences', () => {
  const blob = JSON.stringify(artifact)
  for (const family of families) {
    for (const text of family.texts) {
      assert.ok(!blob.includes(normalize(text)), `artifact stores a raw line from ${family.id}`)
    }
  }
  // Single-word fillers do appear as vocabulary entries — that is counting, not
  // storage — so the check is about sentences, which is where a leak would live.
  for (const entry of unknowns) {
    const line = normalize(entry.text)
    if (line.split(' ').length < 3) continue
    assert.ok(!blob.includes(line), `artifact stores an unknown line: ${entry.id}`)
  }
})

test('training is reproducible: same data and config, same artifact', () => {
  const again = fit('train')
  assert.deepEqual(canonical({ ...again, gate: artifact.gate, tunedOn: 'dev' }), canonical(artifact))
})

test('inference: a clear proposal is labelled, a fragment is not', () => {
  const proposal = classify(artifact, 'Let us swap files — you get mine and I get yours.')
  assert.equal(proposal.label, 'proposal')
  assert.equal(proposal.abstain, false)

  const fragment = classify(artifact, 'Maybe.')
  assert.equal(fragment.label, null)
  assert.equal(fragment.tooShort, true)
  assert.equal(contentTokens('Maybe.').length, 1)
})

test('inference: off-topic small talk and empty input abstain', () => {
  assert.equal(classify(artifact, 'I need to buy a new umbrella before the weekend.').label, null)
  assert.throws(() => features(''), /non-empty/)
  assert.throws(() => classify(artifact, ''), /non-empty/)
})

test('abstention is never a label: the six labels are the only answers', () => {
  const probes = [
    'No.', 'Yes.', 'Deal?', 'I saw the door open.', 'Show me yours first.',
    'یعنی چی؟', 'نه، ممنون.', 'تبادل کنیم؟', 'همین حالا بگو.',
  ]
  for (const probe of probes) {
    const result = classify(artifact, probe)
    assert.ok(result.label === null || labels.includes(result.label), probe)
    assert.notEqual(result.label, rejectLabel)
  }
})

test('metrics: an abstention on a known intent counts as a miss', () => {
  const items = [{ text: 'a', intent: 'proposal' }, { text: 'b', intent: 'demand' }]
  const perfect = macroF1(items, () => 'proposal')
  assert.ok(perfect.macroF1 < 1)
  assert.equal(perfect.coverage, 1)
  const silent = macroF1(items, () => null)
  assert.equal(silent.macroF1, 0)
  assert.equal(silent.coverage, 0)
})

test('metrics: false acceptance counts accepted unknowns, not refused ones', () => {
  const items = [{ text: 'x' }, { text: 'y' }, { text: 'z' }, { text: 'w' }]
  const report = falseAcceptance(items, (text) => (text === 'x' ? 'claim' : null))
  assert.equal(report.total, 4)
  assert.equal(report.accepted, 1)
  assert.equal(report.rate, 0.25)
})

test('baseline: the cue table answers something, and it is not better than the model', () => {
  const testItems = families.filter((family) => family.split === 'test')
    .flatMap((family) => family.texts.map((text) => ({ text, intent: family.intent, lang: family.lang })))
  const baseline = macroF1(testItems, (text) => baselinePredict(text))
  const trained = macroF1(testItems, (text) => classify(artifact, text).label)
  assert.ok(baseline.coverage > 0.2, 'the baseline must actually answer to be a baseline')
  assert.ok(trained.macroF1 > baseline.macroF1, 'the learned model must beat the cue table')
})

test('reject-class lines are not paraphrases of any dev or test line', () => {
  // The off-topic training batch was written after a first evaluation, so this check
  // is the guard rail: a bag-of-words reject class must not be taught a held-out
  // sentence by another name. Jaccard over content words, 0.4 ceiling — an earlier
  // draft failed this at 0.50 («راستی آخر هفته‌ت چطور بود؟» against a test line) and
  // those two lines were removed rather than argued about.
  const stop = new Set([...stopwords.en, ...stopwords.fa])
  const content = (text) => new Set(normalize(text).split(' ').filter((word) => word && !stop.has(word)))
  const held = [
    ...families.filter((family) => family.split !== 'train').flatMap((family) => family.texts.map((text) => ({ id: family.id, text }))),
    ...unknowns.map((entry) => ({ id: entry.id, text: entry.text })),
  ]
  for (const [id, text] of oosTrain) {
    const a = content(text)
    for (const other of held) {
      const b = content(other.text)
      if (a.size === 0 || b.size === 0) continue
      const shared = [...a].filter((word) => b.has(word)).length
      const similarity = shared / (a.size + b.size - shared)
      assert.ok(similarity <= 0.4, `${id} is too close to ${other.id} (${similarity.toFixed(2)})`)
    }
  }
})

test('data module and model agree on what a training line is', () => {
  assert.ok(oosTrain.length >= 18)
  for (const [id, text] of oosTrain) {
    assert.match(id, /-(oos)-\d+$/)
    assert.ok(normalize(text).includes(' '), `${id} must not be a single word`)
  }
})
