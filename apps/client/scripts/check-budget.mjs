#!/usr/bin/env node
/**
 * Bundle budget.
 *
 * A number nobody enforces is a wish. This fails CI when the client grows past
 * its allowance, so weight is a decision rather than an accident.
 *
 * Five budgets:
 *
 *  - **Launch payload — 152 KB gzipped.** The entry chunk (`index-*.js`) plus
 *    the entry stylesheet (`index-*.css`): what a tap on the icon has to fetch
 *    and parse before the first screen paints. This is the number a player on a
 *    three-year-old Android phone actually feels.
 *  - **Deferred chunks — 40 KB gzipped, all together.** The hub screens (the
 *    dossier, the studio, the question archive, the record, settings) are
 *    reached by a tap, never by a launch, so they are loaded on the tap. They
 *    are still capped: splitting a screen out is a way to keep it off the
 *    launch path, not a way to stop counting it.
 *  - **Campaign — 12 KB gzipped.** Optional offline mode, including its styles
 *    and fitted ranking weights, fetched only when the player opens it.
 *  - **Casebook — 9 KB gzipped.** Campaign-only dialogue, mail and bilingual questions.
 *  - **The local engine — 60 KB gzipped.** The canonical Kotlin rules compiled
 *    to JavaScript, lazily imported when somebody deals a pass-the-phone case.
 *    It has its own allowance so it cannot grow by hiding inside the first
 *    number, and cannot be used to smuggle unrelated code into the app either.
 *
 * The previous version of this file added every asset together and called the
 * total "initial", which quietly counted lazy chunks against the launch budget.
 * Splitting a screen then bought nothing — the metric was measuring the app, not
 * the launch — and the number it reported was simply not the thing the comment
 * above it promised. Each row is now labelled with the promise it keeps.
 *
 * Headroom is about 2 KB, and that number is measured rather than remembered.
 *
 * It was 168 bytes before `ONL-17` — the note that claimed "about 1.5 KB after
 * the identity overhaul" had drifted, which is why this one is written down with
 * its date of measurement instead of as an adjective. Four strings for the
 * resume offer cost 156 bytes gzipped, and 168 − 156 = 12 bytes of remaining
 * allowance: a budget that passes only because nobody added a sentence is not a
 * budget, it is a coincidence. So the promise moved by 2 KB on purpose, and the
 * place to reclaim it is named below rather than implied.
 *
 * The cheapest place to reclaim is the V1-era half of the translation corpus (the
 * `ui_*`, `ph_*` and `ans_*` families, several hundred keys that only V1's
 * `index.html` ever renders): they ship inside the entry chunk because both
 * corpora are imported eagerly. Deleting them is a corpus decision, not a build
 * decision, so it is not done silently here — and the same eager import is why a
 * screen that is lazily loaded still costs launch weight for its copy (register
 * item CLI-9).
 */
import { gzipSync } from 'node:zlib'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const LAUNCH_BUDGET_BYTES = 152 * 1024
const DEFERRED_BUDGET_BYTES = 40 * 1024
const CASEBOOK_BUDGET_BYTES = 9 * 1024
let casebookTotal = 0
const CAMPAIGN_BUDGET_BYTES = 12 * 1024
const ENGINE_BUDGET_BYTES = 60 * 1024

const ENTRY_CHUNK = /^index-.*\.(js|css)$/
const ENGINE_CHUNK = /^engine-.*\.js$/
const ASSETS = new URL('../dist/assets/', import.meta.url).pathname

let launchTotal = 0
let deferredTotal = 0
let campaignTotal = 0
let engineTotal = 0
const launchRows = []
const deferredRows = []
const engineRows = []

for (const file of readdirSync(ASSETS)) {
  if (!/\.(js|css)$/.test(file)) continue
  const path = join(ASSETS, file)
  if (!statSync(path).isFile()) continue
  const gzipped = gzipSync(readFileSync(path)).length
  if (/^Casebook-[\w-]+\.js$/.test(file)) casebookTotal += gzipped
  else
  if (/^Campaign-[\w-]+\.(js|css)$/.test(file)) {
    campaignTotal += gzipped
  } else if (ENGINE_CHUNK.test(file)) {
    engineTotal += gzipped
    engineRows.push([file, gzipped])
  } else if (ENTRY_CHUNK.test(file)) {
    launchTotal += gzipped
    launchRows.push([file, gzipped])
  } else {
    deferredTotal += gzipped
    deferredRows.push([file, gzipped])
  }
}

if (launchRows.length === 0) {
  console.error('no entry chunk found — run `npm run build` first')
  process.exit(1)
}

const row = ([file, size], budget) =>
  `  ${(size / 1024).toFixed(1).padStart(7)} KB gz  ${file}${budget === undefined ? '' : ` (budget ${budget / 1024} KB)`}`

for (const entry of launchRows.sort((a, b) => b[1] - a[1])) console.log(row(entry))
console.log(row(['launch payload', launchTotal], LAUNCH_BUDGET_BYTES))
for (const entry of deferredRows.sort((a, b) => b[1] - a[1])) console.log(row(entry))
console.log(row(['deferred chunks', deferredTotal], DEFERRED_BUDGET_BYTES))
for (const entry of engineRows) console.log(row(entry, ENGINE_BUDGET_BYTES))
console.log(row(['local engine', engineTotal], ENGINE_BUDGET_BYTES))

console.log(row(["casebook",casebookTotal], CASEBOOK_BUDGET_BYTES))
console.log(row(['offline campaign', campaignTotal], CAMPAIGN_BUDGET_BYTES))
let failed = false
const fail = (label, total, budget) => {
  console.error(`\nFAIL: ${label} is ${(total / 1024).toFixed(1)} KB gz, over the ${budget / 1024} KB budget.`)
  failed = true
}
if (launchTotal > LAUNCH_BUDGET_BYTES) fail('the launch payload', launchTotal, LAUNCH_BUDGET_BYTES)
if (deferredTotal > DEFERRED_BUDGET_BYTES) fail('the deferred chunks', deferredTotal, DEFERRED_BUDGET_BYTES)
if (engineTotal > ENGINE_BUDGET_BYTES) fail('the local engine chunk', engineTotal, ENGINE_BUDGET_BYTES)
if (casebookTotal > CASEBOOK_BUDGET_BYTES) fail("casebook", casebookTotal, CASEBOOK_BUDGET_BYTES)
if (campaignTotal > CAMPAIGN_BUDGET_BYTES) fail('offline campaign',campaignTotal,CAMPAIGN_BUDGET_BYTES)
if (failed) process.exit(1)
console.log('PASS: within budget')
