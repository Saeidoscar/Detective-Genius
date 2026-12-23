#!/usr/bin/env node
/**
 * Bundle budget.
 *
 * A number nobody enforces is a wish. This fails CI when the client grows past
 * its allowance, so weight is a decision rather than an accident.
 *
 * Current: ~114 KB gzipped initial (React + i18next + both locale corpora).
 * Budget:  150 KB gzipped initial — room for the animation layer M6 wants, not
 *          enough room to quietly ship a charting library or a second copy of
 *          React.
 *
 * Two budgets, because two things are being promised. The entry payload is what
 * every launch downloads: that is the 150 KB. The local engine is a lazily
 * imported chunk (the canonical Kotlin rules compiled to JavaScript) that only
 * loads when somebody deals a pass-the-phone case; it gets its own smaller
 * allowance and its own line, so it cannot grow by hiding inside the first
 * number — and cannot be used to smuggle unrelated code into the app either.
 */
import { gzipSync } from 'node:zlib'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const BUDGET_BYTES = 150 * 1024
/** The lazy pass-the-phone engine chunk, fetched only when a local case is dealt. */
const ENGINE_CHUNK = /^engine-.*\.js$/
const ENGINE_BUDGET_BYTES = 60 * 1024
const ASSETS = new URL('../dist/assets/', import.meta.url).pathname

let total = 0
let engineTotal = 0
const rows = []
const engineRows = []

for (const file of readdirSync(ASSETS)) {
  if (!/\.(js|css)$/.test(file)) continue
  const path = join(ASSETS, file)
  if (!statSync(path).isFile()) continue
  const gzipped = gzipSync(readFileSync(path)).length
  if (ENGINE_CHUNK.test(file)) {
    engineTotal += gzipped
    engineRows.push([file, gzipped])
    continue
  }
  total += gzipped
  rows.push([file, gzipped])
}

if (rows.length === 0) {
  console.error('no built assets found — run `npm run build` first')
  process.exit(1)
}

for (const [file, size] of rows.sort((a, b) => b[1] - a[1])) {
  console.log(`  ${(size / 1024).toFixed(1).padStart(7)} KB gz  ${file}`)
}
console.log(`  ${(total / 1024).toFixed(1).padStart(7)} KB gz  initial payload (budget ${BUDGET_BYTES / 1024} KB)`)
for (const [file, size] of engineRows) {
  console.log(`  ${(size / 1024).toFixed(1).padStart(7)} KB gz  ${file} (lazy, budget ${ENGINE_BUDGET_BYTES / 1024} KB)`)
}

let failed = false
if (total > BUDGET_BYTES) {
  console.error(`\nFAIL: initial payload is ${(total / 1024).toFixed(1)} KB gz, over the ${BUDGET_BYTES / 1024} KB budget.`)
  failed = true
}
if (engineTotal > ENGINE_BUDGET_BYTES) {
  console.error(`\nFAIL: the local engine chunk is ${(engineTotal / 1024).toFixed(1)} KB gz, over its ${ENGINE_BUDGET_BYTES / 1024} KB budget.`)
  failed = true
}
if (failed) process.exit(1)
console.log('PASS: within budget')
