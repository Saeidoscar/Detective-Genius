#!/usr/bin/env node
/**
 * M8 — record one device run against one parity row.
 *
 * The point of a recorder instead of a notes file: a `pass` cannot exist without
 * naming the row, the device, the build and an evidence file that is actually in
 * the repository. `scripts/check-parity.mjs` reads this ledger and will not let
 * a row claim parity without it.
 *
 * Usage:
 *   node scripts/record-parity-run.mjs \
 *     --row HOME-1 --result pass \
 *     --device "Pixel 8 / Android 14" --build "v2.0.0+6f84d6c" \
 *     --evidence docs/qa/parity-evidence/HOME-1-pixel8.png \
 *     [--note "joined from a Poco M5s on the same hotspot"]
 *
 * Results: pass | fail | blocked. Anything not `pass` leaves the gate open —
 * which is the point; a failed run is a finding, not a formality.
 *
 * Append-only by design: a later run for the same row supersedes an earlier one
 * (the checker reads the newest), so the history of failures survives.
 */
import { appendFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CHECKLIST = join(ROOT, 'docs/qa/parity-checklist.json')
const LEDGER = join(ROOT, 'docs/qa/parity-runs.jsonl')
const RESULTS = ['pass', 'fail', 'blocked']

function fail(message) {
  console.error(`record-parity-run: ${message}`)
  process.exit(2)
}

const args = new Map()
const argv = process.argv.slice(2)
for (let i = 0; i < argv.length; i += 1) {
  const token = argv[i]
  if (!token.startsWith('--')) fail(`unexpected argument "${token}"`)
  const name = token.slice(2)
  if (name === 'force') {
    args.set(name, 'yes')
    continue
  }
  const value = argv[i + 1]
  if (value === undefined || value.startsWith('--')) fail(`--${name} needs a value`)
  args.set(name, value)
  i += 1
}

for (const required of ['row', 'result', 'device', 'build', 'evidence']) {
  if (!args.get(required)) fail(`missing --${required}`)
}

const result = args.get('result')
if (!RESULTS.includes(result)) fail(`--result must be one of ${RESULTS.join('|')}`)

const plan = JSON.parse(readFileSync(CHECKLIST, 'utf8'))
const row = plan.rows.find((entry) => entry.id === args.get('row'))
if (!row) fail(`"${args.get('row')}" is not a row in docs/qa/parity-checklist.json`)

const evidence = args.get('evidence')
if (isAbsolute(evidence)) fail('--evidence must be a repository-relative path, so the evidence is reviewable')
if (!existsSync(join(ROOT, evidence))) {
  fail(`--evidence "${evidence}" does not exist — save the screenshot/log first, then record the run`)
}

// A pass on a row the checklist calls missing means one of the two is wrong.
if (result === 'pass' && (row.status === 'missing' || row.v2?.evidence?.length === 0) && !args.get('force')) {
  fail(
    `row ${row.id} is recorded as "${row.status}" with no V2 evidence; a pass here contradicts the checklist.\n` +
      '  Update the row (status + evidence) in the same commit, or pass --force if the checklist is simply behind.',
  )
}

const entry = {
  row: row.id,
  result,
  device: args.get('device'),
  build: args.get('build'),
  at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  evidence,
  note: args.get('note') ?? '',
}

mkdirSync(dirname(LEDGER), { recursive: true })
appendFileSync(LEDGER, `${JSON.stringify(entry)}\n`)

console.log(`recorded ${entry.row} ${entry.result} on ${entry.device} (${entry.build})`)
console.log('next: node scripts/check-parity.mjs --write   # regenerate the matrix from this ledger')
if (result !== 'pass') {
  console.log('note: a non-pass run leaves the gate open, which is the correct outcome until it passes.')
}
