// The v2 negotiation intent model: features, a smoothed Naive Bayes fit, an
// abstention rule, an interpretable baseline, and the metrics that compare them.
//
// Everything here is offline and deterministic. No network, no dependency, no
// stored raw utterance: the artifact holds *counts*, not sentences.
//
// Why Naive Bayes: the whole thing has to be inspectable by a reviewer in a minute
// and reproducible by one command. A six-way intent classifier over a few hundred
// authored lines does not need an optimizer, and a model whose weights cannot be
// read is a model nobody can audit for the one thing that matters here — that it
// never turns text into consent.
import { createHash } from 'node:crypto'
import { families, unknowns, oosTrain, labels, datasetVersion, normalize } from './negotiation-data.mjs'

export const modelVersion = 'neg-nb-v2.2'

// A seventh class that is not an intent. See `oosTrain` in the data module: without
// it a six-label model must put small talk somewhere, and it always picks
// `clarification`. This class is never returned — it only forces abstention.
export const rejectLabel = '__oos__'
const classes = Object.freeze([...labels, rejectLabel])

/** The feature set, frozen with the artifact so a reload cannot silently differ. */
export const featureConfig = Object.freeze({
  word: [1, 2],
  char: [3, 4, 5],
  charBoundaries: true,
  maxFeatures: 2400,
  minCount: 2,
  alpha: 0.35,
})

const BOUNDARY = '\u0002'

/**
 * Word n-grams over normalized text, plus character n-grams *inside words the model
 * has already seen*.
 *
 * That restriction is the point: character n-grams are there to absorb inflection,
 * ZWNJ spelling and Persian yeh/kaf variants of a known word, not to make "library"
 * look like "clarify". A word the model never met contributes nothing at all, which
 * is also what lets the support gate below mean something.
 */
export function features(text, wordVocabulary = null, config = featureConfig) {
  if (typeof text !== 'string' || text.trim() === '') throw new TypeError('Expected one non-empty utterance')
  const known = wordVocabulary === null ? null : wordVocabulary instanceof Set ? wordVocabulary : new Set(wordVocabulary)
  const normalized = normalize(text)
  const all = normalized.split(' ').filter(Boolean)
  const words = known === null ? all : all.filter((word) => known.has(word))
  const out = []
  for (const n of config.word) {
    if (n === 1) for (const word of words) out.push(`w:${word}`)
    else for (let i = 0; i + n <= words.length; i++) out.push(`w:${words.slice(i, i + n).join('_')}`)
  }
  for (const word of words) {
    const padded = `${config.charBoundaries ? BOUNDARY : ''}${word}${config.charBoundaries ? BOUNDARY : ''}`
    for (const n of config.char) {
      if (padded.length < n) continue
      for (let i = 0; i + n <= padded.length; i++) out.push(`c:${padded.slice(i, i + n)}`)
    }
  }
  return out
}

/** The words the model was fitted on, with the same count floor as the features. */
export function buildWordVocabulary(split = 'train', minCount = featureConfig.minCount) {
  const counts = new Map()
  for (const family of families) {
    if (family.split !== split) continue
    for (const text of family.texts) {
      for (const word of normalize(text).split(' ').filter(Boolean)) counts.set(word, (counts.get(word) ?? 0) + 1)
    }
  }
  if (split === 'train') for (const [, text] of oosTrain) {
    for (const word of normalize(text).split(' ').filter(Boolean)) counts.set(word, (counts.get(word) ?? 0) + 1)
  }
  return [...counts].filter(([, count]) => count >= minCount).map(([word]) => word).sort()
}

// Function words carry almost no intent and are shared by every label — and by
// every off-topic sentence. The support gate below measures the *content* words a
// model has actually seen, so "what time does the library close" does not look like
// a question about terms merely because it starts with "what".
export const stopwords = Object.freeze({
  en: 'a an the i you we me him her them us my your our their it its is are was were be been being do does did to of in on at for and or but not no so if then than that this these those there here what which who whom whose how when where why can could would should will shall may might must have has had just only also very too please yes ok okay'.split(' '),
  fa: 'از به با بی تا که رو را و یا اگر نه بله من تو او ما شما ایشون این آن اون چه چرا چطور کجا کی هست است بود شد شده بشه میشه نمی‌شه می‌خوام میتونم می‌شه یکی هم هر چی چیز کار بار دیگه الان'.split(' '),
})

const digest = (value) => createHash('sha256').update(value).digest('hex')

/** Canonical, order-stable serialisation — the checksum input and the artifact bytes. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/**
 * Checksum of the *data*, not of the file: ids, language, intent, split and the
 * normalized text of every line. Reordering the file changes nothing; changing a
 * word changes everything. This is what the artifact records, so a stale model is
 * visible rather than assumed fresh.
 */
export function datasetChecksum() {
  const rows = [
    ...families.map((family) => ({
      id: family.id, lang: family.lang, intent: family.intent, split: family.split,
      texts: family.texts.map(normalize).sort(),
    })),
    ...unknowns.map((entry) => ({ id: entry.id, lang: entry.lang, kind: entry.kind, text: normalize(entry.text) })),
  ].sort((a, b) => a.id.localeCompare(b.id))
  return digest(canonical({ version: datasetVersion, labels, rows }))
}

const emptyCounts = (keys = labels) => Object.fromEntries(keys.map((label) => [label, 0]))

/** Fit on the TRAIN families only. Dev tunes the threshold; test is never touched. */
export function fit(split = 'train', config = featureConfig) {
  const counts = new Map() // feature -> counts per class
  const totals = emptyCounts(classes)
  const documents = emptyCounts(classes)
  // The vocabulary gate is about *having seen a word at all*, not about its count:
  // one occurrence in train is enough to make the word known, and every word the
  // model never saw stays outside — which is exactly what the support gate needs.
  // The count floor below still applies to the feature table itself.
  const wordVocabulary = buildWordVocabulary(split, 1)
  const known = new Set(wordVocabulary)
  let examples = 0
  const see = (intent, text) => {
    examples++
    documents[intent]++
    for (const feature of new Set(features(text, known, config))) {
      if (!counts.has(feature)) counts.set(feature, emptyCounts(classes))
      counts.get(feature)[intent]++
      totals[intent]++
    }
  }
  for (const family of families) {
    if (family.split !== split) continue
    for (const text of family.texts) see(family.intent, text)
  }
  for (const [, text] of oosTrain) see(rejectLabel, text)
  if (examples === 0) throw new Error('No training examples for that split')

  // Keep features that occur at least twice and carry some label preference, then
  // cap by the strength of that preference. A feature that fires evenly across all
  // six labels adds cost and no signal.
  const scored = []
  for (const [feature, row] of counts) {
    const total = labels.reduce((sum, label) => sum + row[label], 0)
    if (total < config.minCount) continue
    const max = Math.max(...classes.map((label) => row[label]))
    scored.push([feature, row, (max / total) * Math.log(1 + total)])
  }
  scored.sort((a, b) => (b[2] - a[2]) || a[0].localeCompare(b[0]))
  const kept = scored.slice(0, config.maxFeatures)

  const vocabulary = kept.map(([feature]) => feature).sort()
  const table = Object.fromEntries(
    kept.map(([feature, row]) => [feature, classes.map((label) => row[label])]),
  )
  return {
    modelVersion, labels: [...labels], classes: [...classes], rejectLabel, featureConfig: config,
    dataset: { version: datasetVersion, checksum: datasetChecksum() },
    examples, documents, totals,
    vocabularySize: vocabulary.length,
    wordVocabulary,
    features: Object.fromEntries(vocabulary.map((feature) => [feature, table[feature]])),
  }
}

// The artifact's own version field shadows the function name above.
const version = modelVersion

const log = Math.log

/**
 * Mean log-likelihood per matched feature, per label.
 *
 * The mean rather than the sum: a long sentence matches more features and would
 * otherwise look more certain than a short one that says the same thing.
 */
export function labelScores(model, text) {
  const { alpha } = model.featureConfig
  const vocabulary = model.vocabularySize
  const totalDocuments = Object.values(model.documents).reduce((sum, count) => sum + count, 0)
  const present = new Set(features(text, new Set(model.wordVocabulary), model.featureConfig))
  const scores = model.classes.map((label, index) => {
    let sum = log(model.documents[label] / totalDocuments)
    let hits = 0
    for (const feature of present) {
      const row = model.features[feature]
      if (!row) continue
      sum += log((row[index] + alpha) / (model.totals[label] + alpha * vocabulary))
      hits++
    }
    return { label, mean: sum / Math.max(1, hits), hits }
  })
  return scores.sort((a, b) => (b.mean - a.mean) || a.label.localeCompare(b.label))
}

/**
 * How much of the sentence's content vocabulary the model has actually seen.
 *
 * Deliberately separate from the label scores: it answers a different question
 * ("do I know these words at all?") and it is the signal that fires on small talk,
 * which otherwise lands on `clarification` because English questions open with
 * "what" and Persian ones with «چی».
 */
export function contentTokens(text) {
  const stop = new Set([...stopwords.en, ...stopwords.fa])
  return normalize(text).split(' ').filter((word) => word && !stop.has(word))
}

export function contentSupport(model, text) {
  const tokens = contentTokens(text)
  if (tokens.length === 0) return 0
  const vocabulary = new Set(model.wordVocabulary)
  const known = tokens.filter((word) => vocabulary.has(word)).length
  return known / tokens.length
}

/**
 * Classify one utterance under a two-part gate.
 *
 * `margin` is the gap between the top two mean log-likelihoods; `support` is the
 * share of content words the model knows. Both thresholds were tuned on dev, under
 * an explicit constraint on false acceptance, and the pair is stored in the
 * artifact so a reload cannot quietly change the policy. Abstaining is always an
 * option: "I don't know what you asked" is a truthful answer and a wrong label is not.
 */
/**
 * Which gate applies. The classifier itself is language-agnostic — one model, both
 * languages, shared weights — but the *abstention* policy is tuned per language,
 * because English and Persian differ in how much of a sentence the model has seen
 * before, and one threshold for both means the stricter language sets the gate for
 * the other. Script detection is enough to pick: the two do not share an alphabet.
 */
export function languageOf(text) {
  return /[\u0600-\u06FF]/.test(text) ? 'fa' : 'en'
}

export function gateFor(model, text, gate) {
  if (gate && typeof gate.margin === 'number') return gate
  const language = languageOf(text)
  return model.gate?.[language] ?? model.gate?.default ?? model.gate
}

export function classify(model, text, gate) {
  const scores = labelScores(model, text)
  const support = contentSupport(model, text)
  const margin = scores[0].mean - scores[1].mean
  const policy = gateFor(model, text, gate)
  const rejected = scores[0].label === model.rejectLabel
  // Distance from the rejection class: how much better the best *intent* fits than
  // "this is not a negotiation at all". This is the trained signal, and it separates
  // far better than the vocabulary-coverage heuristic it replaces (dev knowns sit
  // 0.84 above the reject class at the 10th percentile; dev unknowns 0.30).
  const rejectScore = scores.find((entry) => entry.label === model.rejectLabel)
  const intentScore = scores.find((entry) => entry.label !== model.rejectLabel)
  const rejectGap = intentScore.mean - rejectScore.mean
  // A fragment with fewer than two content words carries no intent to recognise —
  // "Maybe.", «شاید.», "OK." are abstentions by construction, not by training. This
  // is a rule, not a tuned parameter, and it applies to both languages and both
  // registers, so it cannot be a back door for tuning on test.
  const tooShort = contentTokens(text).length < 2
  const abstain = rejected || tooShort || margin < policy.margin || rejectGap < policy.rejectGap
  return {
    label: abstain ? null : scores[0].label,
    margin, rejectGap, support, rejected, tooShort, abstain,
    scores: scores.map((entry) => ({ label: entry.label, mean: entry.mean })),
  }
}

/** Macro F1 over the six labels, with an abstention counted as a miss. */
export function macroF1(items, predict) {
  const confusion = new Map()
  const support = emptyCounts()
  const predicted = emptyCounts()
  const correct = emptyCounts()
  for (const item of items) {
    const guess = predict(item.text)
    support[item.intent]++
    if (guess !== null) predicted[guess]++
    if (guess === item.intent) correct[item.intent]++
    const key = `${item.intent}->${guess ?? 'abstain'}`
    confusion.set(key, (confusion.get(key) ?? 0) + 1)
  }
  const perLabel = Object.fromEntries(labels.map((label) => {
    const tp = correct[label]
    const precision = predicted[label] === 0 ? 0 : tp / predicted[label]
    const recall = support[label] === 0 ? 0 : tp / support[label]
    const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall)
    return [label, { precision, recall, f1, support: support[label], predicted: predicted[label] }]
  }))
  const macro = labels.reduce((sum, label) => sum + perLabel[label].f1, 0) / labels.length
  const covered = items.length - [...confusion].filter(([key]) => key.endsWith('->abstain')).reduce((sum, [, n]) => sum + n, 0)
  const confusions = [...confusion]
    .filter(([key]) => !key.endsWith('->abstain'))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([pair, count]) => ({ pair, count }))
  return {
    macroF1: macro, perLabel, confusions,
    support: items.length, correct: labels.reduce((sum, label) => sum + correct[label], 0),
    coverage: items.length === 0 ? 0 : covered / items.length,
  }
}

/** False acceptance on unknowns: the share that gets any of the six labels. */
export function falseAcceptance(unknownItems, predict) {
  const accepted = unknownItems.filter((item) => predict(item.text) !== null)
  return {
    total: unknownItems.length,
    accepted: accepted.length,
    rate: unknownItems.length === 0 ? 0 : accepted.length / unknownItems.length,
    examples: accepted.slice(0, 5).map((item) => item.id),
  }
}

// --- The baseline -------------------------------------------------------------
// A hand-written cue-word rule table: for each label, the words that would make a
// reader pick it, in either language. It is deliberately simple and deliberately
// documented — a baseline nobody can argue with tells you whether the learned model
// is worth its complexity, and this one is what a reviewer would write in ten
// minutes. Abstains on zero hits and on ties.
export const baselineCues = Object.freeze({
  proposal: ['swap', 'trade', 'exchange', 'both', 'each', 'mutual', 'عوض', 'تبادل', 'هردو', 'هر دو', 'با هم', 'دو طرفه', 'کپی', 'نسخه'],
  demand: ['just you', 'only you', 'nothing to give', 'one-way', 'one sided', 'unconditional', 'فقط تو', 'یک طرفه', 'یک‌طرفه', 'چیزی ندارم', 'بدون شرط'],
  pressure: ['now', 'hurry', 'last', 'or else', 'walk', 'deadline', 'clock', 'seconds', 'minutes', 'همین حالا', 'عجله', 'وگرنه', 'زود باش', 'آخرین', 'وقت'],
  refusal: ['no', 'not', 'never', 'decline', 'refuse', 'rather', 'نه', 'نمی', 'نمی‌دم', 'قبول نمی', 'بی‌خیال', 'امکانش نیست'],
  clarification: ['what', 'which', 'how', 'terms', 'exactly', 'mean', 'get back', 'چی', 'چطور', 'شرط', 'یعنی', 'دقیقا', 'دقیقاً'],
  claim: ['saw', 'seen', 'swear', 'evidence', 'records', 'document', 'proof', 'viewed', 'دیدم', 'شاهد', 'مدرک', 'سند', 'قسم', 'ثبت'],
})

export function baselinePredict(text) {
  const normalized = ` ${normalize(text)} `
  const hits = labels.map((label) => ({
    label,
    score: baselineCues[label].reduce((sum, cue) => sum + (normalized.includes(` ${normalize(cue)} `) ? 1 : 0), 0),
  }))
  const best = Math.max(...hits.map((entry) => entry.score))
  if (best === 0) return null
  const winners = hits.filter((entry) => entry.score === best)
  return winners.length === 1 ? winners[0].label : null
}
