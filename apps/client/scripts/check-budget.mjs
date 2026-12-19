#!/usr/bin/env node
/**
 * Bundle budget.
 *
 * A number nobody enforces is a wish. This fails CI when the client grows past
 * its allowance, so weight is a decision rather than an accident.
 *
 * Current: ~97 KB gzipped (React + i18next + both locale corpora).
 * Budget:  150 KB gzipped — room for the animation layer M6 wants, not enough
 *          room to quietly ship a charting library or a second copy of React.
 */
import { gzipSync } from 'node:zlib'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const BUDGET_BYTES = 150 * 1024
const ASSETS = new URL('../dist/assets/', import.meta.url).pathname

let total = 0
const rows = []

for (const file of readdirSync(ASSETS)) {
  if (!/\.(js|css)$/.test(file)) continue
  const path = join(ASSETS, file)
  if (!statSync(path).isFile()) continue
  const gzipped = gzipSync(readFileSync(path)).length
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
console.log(`  ${(total / 1024).toFixed(1).padStart(7)} KB gz  total (budget ${BUDGET_BYTES / 1024} KB)`)

if (total > BUDGET_BYTES) {
  console.error(`\nFAIL: bundle is ${(total / 1024).toFixed(1)} KB gz, over the ${BUDGET_BYTES / 1024} KB budget.`)
  process.exit(1)
}
console.log('PASS: within budget')
