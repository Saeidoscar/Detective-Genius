#!/usr/bin/env node
/**
 * M8 — the parity gate.
 *
 * The rule this file exists to enforce: **a parity claim must cite evidence that
 * a machine can find.** A row in `docs/qa/parity-checklist.json` may only say
 * "parity" if a real-device run is recorded in `docs/qa/parity-runs.jsonl`, and
 * may only say "verified-ci" if the CI job it names actually exists. Everything
 * else is "partial" or "missing", which is not a failure — it is an inventory.
 *
 * It also guards three things that are easy to break by accident:
 *   - V1 stays frozen (content hash of the shipped index.html),
 *   - every V1 screen is either claimed by a row or explicitly exempted, so no
 *     mechanic can be dropped silently,
 *   - rules still live in exactly one *product* (engine-core); V1's copy is a
 *     known, counted debt that disappears with the legacy move.
 *
 * Usage:
 *   node scripts/check-parity.mjs            # verify, fail if the matrix is stale
 *   node scripts/check-parity.mjs --write    # regenerate docs/qa/PARITY_MATRIX.md
 *   node scripts/check-parity.mjs --json     # machine-readable summary
 *
 * This runs a few hundred file reads and no network. It cannot run a game.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
// DG_PARITY_CHECKLIST lets the gate's own self-test point it at a mutated copy
// (scripts/test-parity-gate.sh). Normal runs never set it.
const CHECKLIST = process.env.DG_PARITY_CHECKLIST ?? 'docs/qa/parity-checklist.json'
const LEDGER = 'docs/qa/parity-runs.jsonl'
const MATRIX = 'docs/qa/PARITY_MATRIX.md'
const CI = '.github/workflows/ci.yml'
const REGISTER = 'docs/KNOWN_ISSUES.md'

const STATUSES = ['parity', 'verified-ci', 'partial', 'missing', 'exempt']
const KINDS = ['parity', 'v2-only']
const EVIDENCE_KINDS = ['code', 'ci', 'device']
const RESULTS = ['pass', 'fail', 'blocked']

const argv = new Set(process.argv.slice(2))
const WRITE = argv.has('--write')
const JSON_OUT = argv.has('--json')

const abs = (p) => (isAbsolute(p) ? p : join(ROOT, p))
const read = (p) => readFileSync(abs(p), 'utf8')
const exists = (p) => existsSync(abs(p))

const errors = []
const warnings = []
const err = (where, message) => errors.push(`${where}: ${message}`)
const warn = (where, message) => warnings.push(`${where}: ${message}`)

// ---------------------------------------------------------------- inputs ---
if (!exists(CHECKLIST)) {
  console.error(`missing ${CHECKLIST}`)
  process.exit(2)
}
const plan = JSON.parse(read(CHECKLIST))
const ciYaml = read(CI)
const register = read(REGISTER)
const v1Html = read(plan.v1.screenSource)

/** Every CI job name in the workflow, as GitHub would display it. */
const ciJobs = new Set(
  ciYaml
    .split('\n')
    .map((line) => line.match(/^\s{2,4}name:\s*(.+?)\s*$/)?.[1])
    .filter((name) => name && !name.includes('${{')),
)

// ------------------------------------------------------- derived reality ---
const v1Screens = [...new Set([...v1Html.matchAll(/id="(screen-[a-z-]+)"/g)].map((m) => m[1]))].sort()

const appSource = read(plan.v2.appSource)
const v2Screens = [...new Set([...appSource.matchAll(/screen === '([a-z-]+)'/g)].map((m) => m[1]))].sort()

const screensDir = 'apps/client/src/ui/screens'
const v2ScreenFile = (screen) => `${screensDir}/${screen[0].toUpperCase()}${screen.slice(1)}Screen.tsx`

const i18n = ['en', 'fa'].map((lang) => ({
  lang,
  path: `apps/client/src/i18n/locales/${lang}.json`,
  keys: Object.keys(JSON.parse(read(`apps/client/src/i18n/locales/${lang}.json`))),
}))

/** Rule formulas, as they appear in executable code. Both products use the same formula. */
const RULE_MARKERS = ['calculateBaseAllowedWrongGuesses', 'calculateEliminationMistakeThreshold']
const rulesIn = (path, text) => RULE_MARKERS.filter((marker) => text.includes(marker))
const engineRuleFiles = ['packages/engine-core/src/commonMain/kotlin/com/detectivegenius/gameengine/rules/ValidationRules.kt']

// ------------------------------------------------------------------ rows ---
if (!Array.isArray(plan.rows) || plan.rows.length === 0) err(CHECKLIST, 'no rows')
const seenIds = new Set()
const rows = plan.rows ?? []

const ledger = []
if (exists(LEDGER)) {
  read(LEDGER)
    .split('\n')
    .forEach((line, index) => {
      const trimmed = line.trim()
      if (trimmed === '' || trimmed.startsWith('#')) return
      let entry
      try {
        entry = JSON.parse(trimmed)
      } catch {
        err(`${LEDGER}:${index + 1}`, 'not valid JSON')
        return
      }
      for (const field of ['row', 'result', 'device', 'build', 'at', 'evidence']) {
        if (!entry[field] || String(entry[field]).trim() === '') {
          err(`${LEDGER}:${index + 1}`, `missing "${field}"`)
        }
      }
      if (entry.result && !RESULTS.includes(entry.result)) {
        err(`${LEDGER}:${index + 1}`, `result "${entry.result}" is not one of ${RESULTS.join('|')}`)
      }
      if (entry.row && !rows.some((row) => row.id === entry.row)) {
        err(`${LEDGER}:${index + 1}`, `row "${entry.row}" is not in the checklist`)
      }
      if (entry.at && Number.isNaN(Date.parse(entry.at))) {
        err(`${LEDGER}:${index + 1}`, `at "${entry.at}" is not a parseable date`)
      }
      if (entry.evidence && !exists(entry.evidence)) {
        err(`${LEDGER}:${index + 1}`, `evidence "${entry.evidence}" does not exist in the repository`)
      }
      ledger.push(entry)
    })
}

/** Latest recorded result per row — a later `fail` overrides an earlier `pass`. */
const latestRun = new Map()
for (const entry of ledger) {
  if (!entry.row) continue
  const previous = latestRun.get(entry.row)
  const at = Date.parse(entry.at ?? '') || 0
  if (!previous || at >= (Date.parse(previous.at ?? '') || 0)) latestRun.set(entry.row, entry)
}

// ------------------------------------------------------------ validation ---
for (const row of rows) {
  const where = `row ${row.id ?? '(no id)'}`
  if (!row.id) err(where, 'missing id')
  if (row.id && seenIds.has(row.id)) err(where, 'duplicate id')
  seenIds.add(row.id)
  if (!row.flow) err(where, 'missing flow description')
  if (!KINDS.includes(row.kind)) err(where, `kind must be ${KINDS.join('|')}`)
  if (!STATUSES.includes(row.status)) err(where, `status "${row.status}" is not one of ${STATUSES.join('|')}`)
  if (!row.v1 || !row.v2) err(where, 'missing v1 or v2 block')

  for (const screen of row.v1?.screens ?? []) {
    if (!v1Screens.includes(screen)) err(where, `v1 screen "${screen}" is not a screen in ${plan.v1.screenSource}`)
  }
  for (const path of row.v1?.evidence ?? []) {
    if (!exists(path)) err(where, `v1 evidence "${path}" does not exist`)
  }
  for (const screen of row.v2?.screens ?? []) {
    if (!v2Screens.includes(screen)) err(where, `v2 screen "${screen}" is not reachable from ${plan.v2.appSource}`)
  }

  const evidence = row.v2?.evidence ?? []
  if (!Array.isArray(evidence)) {
    err(where, 'v2.evidence must be an array')
    continue
  }
  for (const item of evidence) {
    if (!EVIDENCE_KINDS.includes(item?.kind)) {
      err(where, `evidence kind "${item?.kind}" must be ${EVIDENCE_KINDS.join('|')}`)
    }
    if (!item?.path) {
      err(where, 'evidence entry has no path')
      continue
    }
    if (!exists(item.path)) err(where, `v2 evidence "${item.path}" does not exist`)
    if (item.kind === 'ci') {
      if (!item.job) err(where, `ci evidence "${item.path}" names no CI job`)
      else if (!ciJobs.has(item.job)) err(where, `ci job "${item.job}" is not a job in ${CI}`)
    }
  }

  const hasCiEvidence = evidence.some((item) => item?.kind === 'ci')
  const deviceRun = latestRun.get(row.id)

  switch (row.status) {
    case 'parity':
      if (deviceRun?.result !== 'pass') {
        err(where, 'claims parity but has no recorded device run with result=pass')
      }
      break
    case 'verified-ci':
      if (!hasCiEvidence) err(where, 'claims verified-ci but cites no ci evidence')
      if (deviceRun?.result === 'fail' || deviceRun?.result === 'blocked') {
        err(where, `claims verified-ci but the latest device run says ${deviceRun.result}`)
      }
      break
    case 'partial':
    case 'missing':
      if ((row.v2?.evidence ?? []).length > 0 && row.status === 'missing') {
        err(where, 'says missing but cites v2 evidence — use partial')
      }
      if (row.status === 'partial' && (row.v2?.evidence ?? []).length === 0) {
        err(where, 'says partial but cites no v2 evidence')
      }
      if (!row.register) err(where, 'partial/missing rows must name an open register item')
      if (deviceRun?.result === 'pass') warn(where, 'a device pass is recorded but the row is not marked parity')
      break
    case 'exempt':
      if (!row.exemptReason) err(where, 'exempt rows must carry exemptReason')
      if (!row.register) err(where, 'exempt rows must cite the register item that tracks the decision')
      break
  }

  if (row.register && !register.includes(row.register)) {
    err(where, `register item "${row.register}" does not appear in ${REGISTER}`)
  }
}

// ------------------------------------------------------- global coverage ---
const exemptScreens = new Set(plan.exemptions?.map((item) => item.surface) ?? [])
for (const exemption of plan.exemptions ?? []) {
  if (!exemption.reason || !exemption.issue) err('exemptions', `"${exemption.surface}" needs a reason and an issue`)
  if (!v1Screens.includes(exemption.surface)) {
    err('exemptions', `"${exemption.surface}" is not a screen in ${plan.v1.screenSource}`)
  }
}

const claimedV1 = new Set(rows.flatMap((row) => row.v1?.screens ?? []))
const uncoveredV1 = v1Screens.filter((screen) => !claimedV1.has(screen) && !exemptScreens.has(screen))
for (const screen of uncoveredV1) {
  err('coverage', `V1 screen "${screen}" is claimed by no row and is not exempted — that is a silently dropped mechanic`)
}

const claimedV2 = new Set(rows.flatMap((row) => row.v2?.screens ?? []))
const unclaimedV2 = v2Screens.filter((screen) => !claimedV2.has(screen))
for (const screen of unclaimedV2) {
  err('coverage', `V2 screen "${screen}" appears in no row`)
}
for (const screen of v2Screens) {
  if (!exists(v2ScreenFile(screen))) err('coverage', `V2 screen "${screen}" has no component at ${v2ScreenFile(screen)}`)
}

// V1 is frozen. A changed hash means the shipped game changed — which the plan
// allows only for a security fix, with the reason recorded in that commit.
const v1Hash = createHash('sha256').update(readFileSync(abs(plan.v1.screenSource))).digest('hex')
if (plan.v1.frozenSha256 && v1Hash !== plan.v1.frozenSha256) {
  err(
    'v1-frozen',
    `${plan.v1.screenSource} changed (${v1Hash.slice(0, 12)}… vs recorded ${plan.v1.frozenSha256.slice(0, 12)}…). ` +
      'V1 is frozen; if this is a security fix, say so in the commit and update frozenSha256 in the same change.',
  )
}

// Both corpora must describe the same game.
const [en, fa] = i18n
const missingInFa = en.keys.filter((key) => !fa.keys.includes(key))
const missingInEn = fa.keys.filter((key) => !en.keys.includes(key))
if (missingInFa.length) err('i18n', `${missingInFa.length} keys missing from fa: ${missingInFa.slice(0, 5).join(', ')}`)
if (missingInEn.length) err('i18n', `${missingInEn.length} keys missing from en: ${missingInEn.slice(0, 5).join(', ')}`)

// Rules: exactly one product. V1's copy is counted, not denied.
const engineMarkers = rulesIn('engine', engineRuleFiles.map(read).join('\n'))
if (engineMarkers.length === 0) err('rules', 'engine-core no longer contains the rule formulas — did the rule source move?')
const v1RuleMarkers = rulesIn('v1', v1Html)
// `src/test/no-rules.test.ts` scans the same thing from inside the client's own
// suite. It is repeated here because the parity gate must not depend on a test
// that only runs when someone installs the client's dependencies.
const clientLeaks = sourceFiles('apps/client/src')
  .filter((path) => !path.includes('/test/'))
  .filter((path) => rulesIn(path, read(path)).length > 0)
if (clientLeaks.length) {
  err('rules', `rule formulas found in the client: ${clientLeaks.join(', ')}`)
}

const ruleImplementations = [
  { name: 'packages/engine-core (canonical)', markers: engineMarkers },
  ...(v1RuleMarkers.length ? [{ name: 'app/src/main/assets/www/index.html (V1, frozen)', markers: v1RuleMarkers }] : []),
]

// ------------------------------------------------------------ the verdict ---
const byStatus = Object.fromEntries(STATUSES.map((status) => [status, rows.filter((row) => row.status === status).length]))
const parityRows = rows.filter((row) => row.kind === 'parity')
const v2OnlyRows = rows.filter((row) => row.kind === 'v2-only')
const parityGreen = parityRows.filter((row) => row.status === 'parity').length
const v2OnlyGreen = v2OnlyRows.filter((row) => ['parity', 'verified-ci'].includes(row.status)).length
const gateGreen = parityGreen === parityRows.length && errors.length === 0

// ----------------------------------------------------------------- output ---
const statusLabel = {
  parity: '✅ parity',
  'verified-ci': '🟦 verified in CI',
  partial: '🟨 partial',
  missing: '⬜ missing',
  exempt: '➖ exempt',
}

const link = (path) => {
  if (!exists(path)) return `\`${path}\``
  const label = path.split('/').pop()
  const target = path.startsWith('docs/qa/')
    ? path.slice('docs/qa/'.length)
    : path.startsWith('docs/')
      ? `../${path.slice('docs/'.length)}`
      : `../../${path}`
  return `[\`${label}\`](${target})`
}
const cell = (text) => String(text ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ')

/** Every .ts/.tsx file under a directory, as repo-relative paths. */
function sourceFiles(dir) {
  const out = []
  for (const entry of readdirSync(abs(dir))) {
    const rel = `${dir}/${entry}`
    if (statSync(abs(rel)).isDirectory()) out.push(...sourceFiles(rel))
    else if (/\.(ts|tsx)$/.test(entry)) out.push(rel)
  }
  return out
}

function renderMatrix() {
  const out = []
  out.push('# M8 — V1/V2 parity matrix')
  out.push('')
  out.push('> **Generated file.** Written by `node scripts/check-parity.mjs --write` from')
  out.push(
    exists(LEDGER)
      ? '> [`parity-checklist.json`](parity-checklist.json) and [`parity-runs.jsonl`](parity-runs.jsonl).'
      : '> [`parity-checklist.json`](parity-checklist.json). No device run is recorded yet, so there is no ledger file to link.',
  )
  out.push('> Editing this markdown by hand is a no-op: CI regenerates it and fails if it differs.')
  out.push('')
  out.push('## The gate')
  out.push('')
  out.push(`| | Count |`)
  out.push(`|---|---|`)
  out.push(`| Parity rows (V1 flows V2 must reproduce) | **${parityRows.length}** |`)
  out.push(`| Of those, recorded as parity on a real device | **${parityGreen}** |`)
  out.push(`| V2-only rows (no V1 equivalent) | ${v2OnlyRows.length} |`)
  out.push(`| Of those, verified | ${v2OnlyGreen} |`)
  out.push(`| Integrity errors | ${errors.length} |`)
  out.push('')
  out.push(
    gateGreen
      ? '**Gate: GREEN.** Every parity row has a recorded device run, and every claim resolves to real evidence.'
      : `**Gate: OPEN.** ${parityRows.length - parityGreen} of ${parityRows.length} parity rows have no recorded device run. ` +
          'The V1 tree is **not** retired while this is open — see `scripts/phase-m8-retire-v1.sh`.',
  )
  out.push('')
  out.push('How a row turns green: follow [`PARITY_RUNBOOK.md`](PARITY_RUNBOOK.md), record the run with')
  out.push('`scripts/record-parity-run.mjs`, then regenerate this file.')
  out.push('')
  out.push('Status key: ✅ parity (device run recorded) · 🟦 verified in CI (an executed check, not a device) ·')
  out.push('🟨 partial (something real exists, not the whole flow) · ⬜ missing · ➖ exempt (declared out of scope).')
  out.push('')
  out.push('## Rows')
  out.push('')
  out.push('| # | Flow | V1 evidence | V2 evidence | Status | Register |')
  out.push('|---|---|---|---|---|---|')
  rows.forEach((row, index) => {
    const v1 = [
      ...(row.v1?.screens ?? []).map((screen) => `\`${screen}\``),
      ...(row.v1?.modals ?? []).map((modal) => `\`#${modal}\``),
      ...(row.v1?.functions ?? []).map((fn) => `\`${fn}()\``),
      ...(row.v1?.evidence ?? []).map(link),
    ].join('<br>')
    const v2 = [
      ...(row.v2?.screens ?? []).map((screen) => `\`${screen}\``),
      ...(row.v2?.evidence ?? []).map((item) => (item.kind === 'ci' ? `${link(item.path)} <sub>CI: ${item.job}</sub>` : link(item.path))),
    ].join('<br>')
    out.push(
      `| ${index + 1}. \`${row.id}\` | ${cell(row.flow)} | ${v1 || '—'} | ${v2 || '—'} | ${statusLabel[row.status]} | ${row.register ?? '—'} |`,
    )
  })
  out.push('')
  out.push('## Notes')
  out.push('')
  for (const row of rows) {
    if (!row.note) continue
    out.push(`- **${row.id}** — ${row.note}`)
  }
  out.push('')
  out.push('## Exempt surfaces')
  out.push('')
  out.push('A mechanic is exempt only when its scope decision is already written down. This is how "no silent')
  out.push('mechanic drops" is kept honest: the exemption is visible, dated by its issue, and costs an argument.')
  out.push('')
  out.push('| V1 surface | Why it is exempt | Tracked by |')
  out.push('|---|---|---|')
  for (const exemption of plan.exemptions ?? []) {
    out.push(`| \`${exemption.surface}\` | ${cell(exemption.reason)} | #${exemption.issue} |`)
  }
  out.push('')
  out.push('## V1 screen inventory')
  out.push('')
  out.push(`Derived from \`${plan.v1.screenSource}\` (sha256 \`${v1Hash.slice(0, 12)}…\`). Every screen is either claimed above or exempt.`)
  out.push('')
  out.push('| V1 screen | Covered by |')
  out.push('|---|---|')
  for (const screen of v1Screens) {
    const owners = rows.filter((row) => (row.v1?.screens ?? []).includes(screen)).map((row) => row.id)
    out.push(`| \`${screen}\` | ${owners.length ? owners.join(', ') : `exempt (#${plan.exemptions.find((item) => item.surface === screen)?.issue})`} |`)
  }
  out.push('')
  out.push('## Device runs')
  out.push('')
  if (ledger.length === 0) {
    out.push('No device run has been recorded. This is the honest state of M8: the checklist is written and')
    out.push('graded, but nothing in it has been played on a phone.')
    out.push('')
    out.push('To record one run:')
    out.push('')
    out.push('```bash')
    out.push('node scripts/record-parity-run.mjs \\')
    out.push('  --row HOME-1 --result pass \\')
    out.push('  --device "Pixel 8 / Android 14" --build "v2.0.0+<sha>" \\')
    out.push('  --evidence docs/qa/parity-evidence/HOME-1.png')
    out.push('node scripts/check-parity.mjs --write')
    out.push('```')
  } else {
    out.push('| Row | Result | Device | Build | Recorded | Evidence |')
    out.push('|---|---|---|---|---|---|')
    for (const entry of [...ledger].sort((a, b) => a.row.localeCompare(b.row))) {
      out.push(`| \`${entry.row}\` | ${entry.result} | ${cell(entry.device)} | ${cell(entry.build)} | ${cell(entry.at)} | ${link(entry.evidence)} |`)
    }
    out.push('')
    out.push('A later `fail` overrides an earlier `pass`: the newest record per row is what counts.')
  }
  out.push('')
  out.push('## What this file does not prove')
  out.push('')
  out.push('- It does not play the game. A green row means someone recorded a run; the recording is only as good')
  out.push('  as the runbook they followed (`PARITY_RUNBOOK.md`).')
  out.push('- "verified-ci" means an executed automated check covers part of the flow, not all of it. jsdom is')
  out.push('  not a phone and a fake HTTP server is not a hotspot.')
  out.push('- It says nothing about iOS: no iOS target has been built (#56).')
  out.push('- It says nothing about V1 still building. That is `./build-apk.sh`, run in CI.')
  out.push('')
  out.push('## Invariants checked here')
  out.push('')
  out.push(`- V1 frozen: \`${plan.v1.screenSource}\` matches its recorded sha256.`)
  out.push('- No silently dropped mechanic: every V1 screen is claimed or exempt.')
  out.push('- No phantom screen: every V2 screen in `App.tsx` has a component and a row.')
  out.push('- No phantom evidence: every cited path and CI job exists.')
  out.push('- No unsupported claim: "parity" requires a recorded device run; "verified-ci" requires a CI job.')
  out.push(`- Both corpora identical: ${en.keys.length} keys in en, ${fa.keys.length} in fa.`)
  out.push(`- Rules implementations: ${ruleImplementations.length} (${ruleImplementations.map((item) => item.name).join('; ')}).`)
  out.push('  The V1 copy is counted debt: it disappears with the legacy move, and this number must become 1.')
  out.push('')
  return `${out.join('\n')}\n`
}

const matrix = renderMatrix()

if (errors.length) {
  console.error(`parity: ${errors.length} integrity error(s)`)
  for (const message of errors) console.error(`  ✗ ${message}`)
} else {
  console.error('parity: no integrity errors')
}
for (const message of warnings) console.error(`  ! ${message}`)

const stale = !exists(MATRIX) || read(MATRIX) !== matrix

if (JSON_OUT) {
  console.log(
    JSON.stringify(
      {
        gate: gateGreen ? 'green' : 'open',
        integrityErrors: errors,
        warnings,
        counts: { rows: rows.length, parityRows: parityRows.length, parityGreen, v2OnlyRows: v2OnlyRows.length, v2OnlyGreen, byStatus },
        ruleImplementations: ruleImplementations.map((item) => item.name),
        i18n: { en: en.keys.length, fa: fa.keys.length },
        v1Frozen: v1Hash === plan.v1.frozenSha256,
        deviceRuns: ledger.length,
        stale,
      },
      null,
      2,
    ),
  )
} else {
  console.error(
    `parity: ${parityGreen}/${parityRows.length} parity rows recorded on a device · ` +
      `${byStatus.partial} partial · ${byStatus.missing} missing · ${byStatus.exempt} exempt`,
  )
  console.error(`parity: gate ${gateGreen ? 'GREEN' : 'OPEN'} · ${MATRIX} ${stale ? 'is STALE' : 'is up to date'}`)
}

if (WRITE) {
  writeFileSync(abs(MATRIX), matrix)
  console.error(`parity: wrote ${MATRIX}`)
  process.exit(errors.length ? 1 : 0)
}

process.exit(errors.length || stale ? 1 : 0)
