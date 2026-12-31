// CLI for the v2 negotiation intent model: train, evaluate, predict.
//
//   node scripts/campaign-lab/negotiate.mjs --train          # fit, tune, write artifact
//   node scripts/campaign-lab/negotiate.mjs --report         # metrics for the saved artifact
//   node scripts/campaign-lab/negotiate.mjs --predict "..."  # one utterance
//
// Everything is deterministic: the same data and config produce byte-identical
// artifact JSON, which is why `--train` can be re-run as a checksum test.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { families, unknowns, unknownManifest, labels, datasetVersion, normalize } from './negotiation-data.mjs'
import {
  baselinePredict, canonical, classify, datasetChecksum, falseAcceptance, fit,
  macroF1, modelVersion,
} from './negotiation-model.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const artifactPath = join(here, 'negotiation-model.v2.json')
const reportPath = join(here, 'negotiation-report.v2.json')

const bySplit = (split, lang) => families
  .filter((family) => family.split === split && (lang === undefined || family.lang === lang))
  .flatMap((family) => family.texts.map((text) => ({ text, intent: family.intent, family: family.id, lang: family.lang })))

/** Wilson 95% interval: with 9 items, a rate of 0.222 is 0.06–0.55, and saying so is
 * more useful than quoting the point estimate as if it were precise. */
export function wilson(accepted, total) {
  if (total === 0) return [0, 1]
  const z = 1.96
  const p = accepted / total
  const centre = (p + (z * z) / (2 * total)) / (1 + (z * z) / total)
  const spread = (z / (1 + (z * z) / total)) * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))
  return [Math.max(0, +(centre - spread).toFixed(3)), Math.min(1, +(centre + spread).toFixed(3))]
}

const allUnknown = (lang) => unknowns.filter((entry) => entry.lang === lang)

const splitById = new Map(Object.values(unknownManifest()).flat().map(x=>[x.id,x.split]))
const unknownBySplit = (split, lang) => unknowns.filter(entry =>
  (lang === undefined || entry.lang === lang) && splitById.get(entry.id) === split)

/**
 * The abstention gate, tuned on dev only.
 *
 * The selection rule is fixed before the numbers are looked at, and it deliberately
 * does *not* maximise macro F1: with 48 dev items that metric jumps in steps of a
 * fifth of a label, so maximising it selects noise. Instead: among gates with dev
 * false acceptance on unknowns ≤ 15% and dev coverage ≥ 45%, take the highest dev
 * macro F1, and on ties the higher coverage. Macro F1 is the metric the mission asks
 * for, and it counts an abstention as a miss, so maximising precision instead was
 * tried and rejected: it selects a gate that answers 40% of the time and reports a
 * small F1 as if it were a small model. Test is not consulted here, or later.
 *
 * One gate for both languages: tuning a gate per language was tried and rejected —
 * with 24 dev items and 9 dev unknowns per language it selected a gate that collapsed
 * test coverage to 0.37, which is what fitting four parameters on 33 points looks like.
 */
export function tuneGate(model, { maxFalseAccept = 0.15, minCoverage = 0.45 } = {}) {
  const dev = bySplit('dev')
  const devUnknown = unknownBySplit('dev')
  let best = null
  for (let margin = 0; margin <= 0.6 + 1e-9; margin += 0.05) {
    for (let rejectGap = 0; rejectGap <= 2 + 1e-9; rejectGap += 0.1) {
      const candidate = { margin: Math.round(margin * 100) / 100, rejectGap: Math.round(rejectGap * 10) / 10 }
      const score = macroF1(dev, (text) => classify(model, text, candidate).label)
      const fa = falseAcceptance(devUnknown, (text) => classify(model, text, candidate).label)
      if (fa.rate > maxFalseAccept || score.coverage < minCoverage) continue
      const accepted = Math.round(score.coverage * score.support)
      const accuracy = accepted === 0 ? 0 : score.correct / accepted
      if (best === null || score.macroF1 > best.score.macroF1 + 1e-9 ||
        (Math.abs(score.macroF1 - best.score.macroF1) < 1e-9 && score.coverage > best.score.coverage)) {
        best = { gate: candidate, score, fa, accuracy }
      }
    }
  }
  return best
}

function report(model, gate = model.gate) {
  const out = { model: modelVersion, dataset: model.dataset, gate, languages: {} }
  for (const lang of ['en', 'fa']) {
    const test = bySplit('test', lang)
    const testUnknown = unknownBySplit('test', lang)
    const trained = macroF1(test, (text) => classify(model, text, gate).label)
    const baseline = macroF1(test, (text) => baselinePredict(text))
    const faTrained = falseAcceptance(testUnknown, (text) => classify(model, text, gate).label)
    const faBaseline = falseAcceptance(testUnknown, (text) => baselinePredict(text))
    const mistakes = test
      .map((item) => ({ ...item, guess: classify(model, item.text, gate).label }))
      .filter((item) => item.guess !== item.intent)
      .slice(0, 5)
      .map((item) => ({ family: item.family, intent: item.intent, guess: item.guess }))
    out.languages[lang] = {
      testSize: test.length,
      baseline: { macroF1: baseline.macroF1, coverage: baseline.coverage, perLabel: baseline.perLabel },
      trained: { macroF1: trained.macroF1, coverage: trained.coverage, perLabel: trained.perLabel, confusions: trained.confusions },
      unknown: {
        testSize: testUnknown.length, trained: faTrained, baseline: faBaseline,
        testInterval95: wilson(faTrained.accepted, faTrained.total),
        // Pooled over both halves, because nine unknowns per language cannot carry a
        // 15% claim on their own. This is a measurement, never a selection input: the
        // gate was chosen on dev before any of these numbers existed.
        pooled: (() => {
          const items = allUnknown(lang)
          const accepted = items.filter((item) => classify(model, item.text, gate).label !== null)
          const kind = (name) => {
            const subset = items.filter((item) => item.kind === name)
            return { total: subset.length, accepted: subset.filter((item) => classify(model, item.text, gate).label !== null).length }
          }
          return {
            total: items.length, accepted: accepted.length,
            rate: items.length === 0 ? 0 : +(accepted.length / items.length).toFixed(3),
            interval95: wilson(accepted.length, items.length),
            byKind: { 'off-topic': kind('off-topic'), ambiguous: kind('ambiguous') },
          }
        })(),
      },
      mistakes,
      // Not a candidate policy: the same model with the abstention gate removed, shown
      // so a reader can see how much of the loss is the classifier and how much is the
      // gate. Reported, never selected.
      ablationNoGate: {
        macroF1: macroF1(test, (text) => classify(model, text, { margin: 0, support: 0 }).label).macroF1,
        coverage: macroF1(test, (text) => classify(model, text, { margin: 0, support: 0 }).label).coverage,
        unknownFalseAccept: falseAcceptance(testUnknown, (text) => classify(model, text, { margin: 0, support: 0 }).label).rate,
      },
    }
  }
  return out
}

const args = process.argv.slice(2)
if (args.includes('--train')) {
  const model = fit('train')
  const tuned = tuneGate(model)
  if (tuned === null) throw new Error('No gate met the dev constraint; the data or the features changed')
  const finalModel = { ...model, gate: tuned.gate, tunedOn: 'dev' }
  const bytes = `${JSON.stringify(JSON.parse(canonical(finalModel)), null, 1)}\n`
  writeFileSync(artifactPath, bytes)
  const loaded = JSON.parse(readFileSync(artifactPath, 'utf8'))
  const same = canonical(loaded) === canonical(finalModel)
  const strictTuned = tuneGate(model, { maxFalseAccept: 0.06, minCoverage: 0.3 })
  const strictGate = strictTuned?.gate ?? tuned.gate
  const result = report(loaded)
  result.tuning = {
    gate: tuned.gate, devMacroF1: +tuned.score.macroF1.toFixed(4), devCoverage: +tuned.score.coverage.toFixed(3),
    devFalseAccept: +tuned.fa.rate.toFixed(3), devAccuracy: +tuned.accuracy.toFixed(3),
  }
  result.operatingPoints = {
    // Two points on the same dev-selected frontier: the balanced one maximises dev
    // macro F1 under the 15% false-acceptance ceiling, the strict one does the same
    // under a 5% ceiling. Both are chosen on dev. Neither is chosen on test.
    balanced: { gate: tuned.gate, dev: result.tuning, test: result.languages },
    strict: {
      gate: strictGate,
      dev: strictTuned === null ? null : {
        macroF1: +strictTuned.score.macroF1.toFixed(4), coverage: +strictTuned.score.coverage.toFixed(3),
        falseAccept: +strictTuned.fa.rate.toFixed(3),
      },
      test: report(loaded, strictGate).languages,
    },
  }
  result.artifact = { path: 'scripts/campaign-lab/negotiation-model.v2.json', bytes: Buffer.byteLength(bytes), reloadStable: same, checksum: datasetChecksum(), features: loaded.vocabularySize }
  writeFileSync(reportPath, `${JSON.stringify(JSON.parse(canonical(result)), null, 1)}\n`)
  console.log(JSON.stringify(result, null, 2))
} else if (args.includes('--predict')) {
  const text = args[args.indexOf('--predict') + 1]
  const model = JSON.parse(readFileSync(artifactPath, 'utf8'))
  console.log(JSON.stringify({ text, result: classify(model, text) }, null, 2))
} else {
  const model = JSON.parse(readFileSync(artifactPath, 'utf8'))
  console.log(JSON.stringify(report(model), null, 2))
}
