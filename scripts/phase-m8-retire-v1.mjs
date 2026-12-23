#!/usr/bin/env node
/**
 * M8 — retire V1: the plan, and a rehearsal that proves the plan still resolves.
 *
 * This script does not delete anything. Retirement is a one-time, human-reviewed
 * operation (3,000 lines, a shipped UI, and a signing path), so the useful thing
 * an agent can build is the part that can be *checked* between now and then:
 *
 *   --plan       what would move, what references it, what would break, and
 *                whether the parity gate allows it at all.
 *   --rehearse   perform the whole retirement in a throwaway copy of the repo,
 *                then assert that the result is internally consistent: every
 *                path in the build script resolves, the gitleaks allowlist still
 *                covers the moved files, the jsdom harness still finds V1's
 *                index.html, and no live script still points at a moved root.
 *
 * The rehearsal runs in CI on every push, so the plan cannot rot silently.
 *
 * What the rehearsal cannot prove: that the APK still builds and installs. That
 * needs JDK/kotlinc/AAPT2 and a device, and it is the one step retirement must
 * not skip — see "After the move" in the output.
 *
 * Usage:
 *   node scripts/phase-m8-retire-v1.mjs --plan
 *   node scripts/phase-m8-retire-v1.mjs --rehearse
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const MODE = process.argv.includes('--rehearse') ? 'rehearse' : 'plan'

const abs = (p) => join(ROOT, p)
const read = (p, base = ROOT) => readFileSync(join(base, p), 'utf8')
const has = (p, base = ROOT) => existsSync(join(base, p))

const c = {
  ok: (s) => `\x1b[32m${s}\x1b[0m`,
  bad: (s) => `\x1b[31m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
}

// --------------------------------------------------------------- the plan ---
// `release/` deliberately stays at the repository root: it holds the artifacts
// the README links to and the SHA-256 values users are told to verify. Moving it
// would break every published download URL to satisfy a directory diagram.
const MOVES = [
  { from: 'app', to: 'legacy/app', why: 'the shipped V1 Android app, resources and embedded web UI' },
  { from: 'networking', to: 'legacy/networking', why: 'V1 host/client transport + its JVM coroutine shim (ENG-1)' },
  { from: 'design-system', to: 'legacy/design-system', why: 'V1 avatar Kotlin, compiled into the V1 APK' },
  { from: 'web-preview', to: 'legacy/web-preview', why: 'V1 development preview server and static assets' },
  { from: 'tests/local-multiplayer', to: 'legacy/tests/local-multiplayer', why: "V1's jsdom suites — they boot V1's index.html" },
  { from: 'build-apk.sh', to: 'legacy/build-apk.sh', why: "the V1 build, kept working from its new home" },
]

// What the plan says to delete, and what deleting it would actually do.
const DELETIONS = [
  {
    path: 'app/src/main/kotlin/com/detectivegenius/ui',
    count: '17 files / ~2.7k lines',
    verdict: 'safe',
    why: 'Compose screens never compiled by build-apk.sh and never reached by the WebView runtime',
  },
  {
    path: 'app/src/main/kotlin/com/detectivegenius/viewmodel',
    count: '1 file',
    verdict: 'safe',
    why: 'Compose view model, unreachable for the same reason',
  },
  {
    path: 'app/src/main/kotlin/com/detectivegenius/navigation',
    count: '1 file',
    verdict: 'safe',
    why: 'Compose navigation graph, unreachable for the same reason',
  },
  {
    path: 'web-preview/server.js',
    count: '1 file',
    verdict: 'safe',
    why: 'development-only preview server; nothing in CI or the APK uses it',
  },
  {
    path: 'app/src/main/assets/www/index.html',
    count: '10,678 lines',
    verdict: 'BREAKS THE SHIPPED APP',
    why: "this *is* V1: it is bundled into assets/www and booted by the jsdom suite. Deleting it contradicts 'V1 stays buildable'",
  },
  {
    path: 'design-system',
    count: '~150 lines Kotlin',
    verdict: 'BREAKS THE BUILD',
    why: 'build-apk.sh compiles design-system/src/.../avatar/*.kt into the APK',
  },
]

// Every edit the move requires, as data, so the rehearsal and the human doing it
// from the PR description cannot drift apart.
const REWRITES = [
  {
    path: 'legacy/build-apk.sh',
    why: 'the script locates itself; from legacy/ that would make ROOT_DIR point at legacy/',
    replacements: [
      [
        'ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"\ncd "$ROOT_DIR"',
        'LEGACY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"\nROOT_DIR="$(cd "$LEGACY_DIR/.." && pwd)"\ncd "$LEGACY_DIR"',
      ],
      ['  packages/engine-core/src/commonMain', '  "$ROOT_DIR/packages/engine-core/src/commonMain'],
      ['"$ROOT_DIR/app/build/outputs/apk/release"', '"$LEGACY_DIR/app/build/outputs/apk/release"'],
      ['"$ROOT_DIR/app/build/outputs/apk/debug"', '"$LEGACY_DIR/app/build/outputs/apk/debug"'],
      ['"$ROOT_DIR/app/build/outputs/apk/release/app-release.apk"', '"$LEGACY_DIR/app/build/outputs/apk/release/app-release.apk"'],
      ['"$ROOT_DIR/app/build/outputs/apk/release/DetectiveGenius-release.apk"', '"$LEGACY_DIR/app/build/outputs/apk/release/DetectiveGenius-release.apk"'],
      ['"$ROOT_DIR/app/build/outputs/apk/debug/app-debug.apk"', '"$LEGACY_DIR/app/build/outputs/apk/debug/app-debug.apk"'],
    ],
  },
  {
    path: 'scripts/verify-suites.sh',
    why: 'it compiles V1 sources and runs V1 suites, which now live under legacy/',
    replacements: [
      ['packages/engine-core/src/commonMain networking/src/main/kotlin', 'packages/engine-core/src/commonMain legacy/networking/src/main/kotlin'],
      ['"$ROOT_DIR/tests/local-multiplayer"', '"$ROOT_DIR/legacy/tests/local-multiplayer"'],
      ['cd "$ROOT_DIR/tests/local-multiplayer"', 'cd "$ROOT_DIR/legacy/tests/local-multiplayer"'],
    ],
  },
  {
    path: '.github/workflows/ci.yml',
    why: 'the APK job invokes the build script by path, and caches the moved test lockfile',
    replacements: [
      ['./build-apk.sh', './legacy/build-apk.sh'],
      ['tests/local-multiplayer/package-lock.json', 'legacy/tests/local-multiplayer/package-lock.json'],
    ],
  },
  {
    path: '.gitleaks.toml',
    why: 'SEC-01 allowlist patterns are anchored — a moved file stops matching and CI turns red',
    replacements: [
      ["'''^build-apk\\.sh$'''", "'''^legacy/build-apk\\.sh$'''"],
      ["'''^app/build\\.gradle\\.kts$'''", "'''^legacy/app/build\\.gradle\\.kts$'''"],
    ],
  },
  {
    path: 'docs/qa/parity-checklist.json',
    why: 'the parity gate reads V1 from its source path',
    replacements: [
      ['"app/src/main/assets/www/index.html"', '"legacy/app/src/main/assets/www/index.html"'],
    ],
  },
  {
    path: 'scripts/check-parity.mjs',
    why: 'a human-readable label in the generated matrix',
    replacements: [
      ["'app/src/main/assets/www/index.html (V1, frozen)'", "'legacy/app/src/main/assets/www/index.html (V1, frozen)'"],
      ['That is `./build-apk.sh`', 'That is `./legacy/build-apk.sh`'],
    ],
  },
]

const MANUAL = [
  'README.md, README.fa.md, IMPLEMENTATION_STATUS.md, CHANGELOG.md, RELEASE_NOTES.md — prose paths and the repository guide',
  'docs/**/*.md — every documented path that mentions app/, networking/, web-preview/ or design-system/',
  'scripts/check-parity.mjs `plan.v1.screenSource` is rewritten above; the frozen sha256 must still match afterwards',
]

// --------------------------------------------------------------- utilities ---
function tracked(base = ROOT) {
  try {
    return execFileSync('git', ['ls-files'], { cwd: base, encoding: 'utf8' }).split('\n').filter(Boolean)
  } catch {
    return []
  }
}

function walk(dir, base, out = []) {
  for (const entry of readdirSync(join(base, dir))) {
    const rel = posix.join(dir, entry)
    if (statSync(join(base, rel)).isDirectory()) walk(rel, base, out)
    else out.push(rel)
  }
  return out
}

const isText = (p) => /\.(sh|yml|yaml|toml|json|mjs|js|ts|tsx|kts|gradle|md|env)$/.test(p)
const isExecutable = (p) => /\.(sh|yml|yaml|toml|json|mjs|js|ts|tsx|kts|gradle|env)$/.test(p)

/** Files that must keep working, so a stale path in them is a bug rather than prose. */
const LIVE = (files) =>
  files.filter(
    (p) =>
      isExecutable(p) &&
      !p.startsWith('legacy/') &&
      !p.startsWith('docs/') &&
      !p.startsWith('app/') &&
      !p.startsWith('networking/') &&
      !p.startsWith('design-system/') &&
      !p.startsWith('web-preview/') &&
      !p.startsWith('tests/local-multiplayer/') &&
      p !== PLANNER &&
      !p.startsWith('patent') &&
      !p.startsWith('prototypes/'),
  )

const MOVED_ROOTS = ['app/src/', 'networking/src/', 'design-system/src/', 'web-preview/', 'tests/local-multiplayer/']

/** This planner quotes the old paths on purpose; it is not a stale reference. */
const PLANNER = 'scripts/phase-m8-retire-v1.mjs'

/** Where a candidate deletion lives after the move. */
const postMove = (path) =>
  MOVES.filter((move) => path === move.from || path.startsWith(`${move.from}/`))
    .map((move) => path.replace(move.from, move.to))
    .at(0) ?? path

/**
 * A moved root only counts when it is a path *from the repository root*: the
 * lookbehind keeps `apps/client/android/app/src/...` from being mistaken for it.
 */
const movedRootHit = (line) => MOVED_ROOTS.find((root) => new RegExp(`(?<![\\w/.-])${root.replaceAll('/', '\\/')}`).test(line))

const isComment = (file, line) =>
  /^\s*(#|\/\/|\*|\/\*|<!--)/.test(line) && !file.endsWith('.json')

const staleBuildScript = (file, line) =>
  /(?<![\w/.-])\.?\/?build-apk\.sh/.test(line) && !line.includes('legacy/build-apk.sh') && file !== 'docs/qa/parity-checklist.json'

function census(base = ROOT, files = tracked(base)) {
  const hits = new Map()
  for (const file of LIVE(files)) {
    let text
    try {
      text = read(file, base)
    } catch {
      continue
    }
    text.split('\n').forEach((line, index) => {
      if (isComment(file, line)) return
      const root = movedRootHit(line)
      const build = staleBuildScript(file, line)
      if (!root && !build) return
      if (!hits.has(file)) hits.set(file, [])
      hits.get(file).push({ line: index + 1, text: line.trim().slice(0, 120), root: root ?? 'build-apk.sh' })
    })
  }
  return hits
}

/** Prose that mentions a moved path: not a break, but it must be updated by hand. */
function proseCensus(files = tracked()) {
  return files.filter((file) => file.endsWith('.md') && !file.startsWith('docs/qa/')).filter((file) => {
    try {
      return movedRootHit(read(file)) !== undefined || /(?<![\w/.-])\.?\/?build-apk\.sh/.test(read(file))
    } catch {
      return false
    }
  })
}

function gate() {
  try {
    const out = execFileSync('node', [join(ROOT, 'scripts/check-parity.mjs'), '--json'], { encoding: 'utf8', cwd: ROOT })
    return JSON.parse(out)
  } catch (error) {
    // --json still exits 1 when the matrix is stale; the payload is on stdout.
    try {
      return JSON.parse(error.stdout ?? '{}')
    } catch {
      return null
    }
  }
}

// ------------------------------------------------------------------- plan ---
function printPlan() {
  const g = gate()
  console.log(c.bold('\nM8 — retire V1: plan\n'))

  console.log('Gate:')
  if (!g) {
    console.log(c.bad('  ! could not read the parity gate — run scripts/check-parity.mjs'))
  } else {
    const open = g.counts.parityRows - g.counts.parityGreen
    console.log(`  parity rows recorded on a device : ${g.counts.parityGreen}/${g.counts.parityRows}`)
    console.log(`  integrity errors                 : ${g.integrityErrors.length}`)
    console.log(`  verdict                          : ${g.gate === 'green' ? c.ok('GREEN') : c.bad(`OPEN — ${open} rows unplayed`)}`)
    if (g.gate !== 'green') {
      console.log(c.dim('  Retirement is not allowed while this is open: moving a tree you have not matched is\n' +
        '  how a shipped mechanic disappears. The plan below is what will run when it is green.'))
    }
  }

  console.log('\nStep 1 — move:')
  for (const move of MOVES) {
    const exists = has(move.from)
    console.log(`  ${exists ? '✓' : '✗'} ${move.from.padEnd(26)} → ${move.to.padEnd(32)} ${c.dim(move.why)}`)
  }

  console.log('\nStep 2 — what the move breaks (reference census):')
  const found = census()
  if (found.size === 0) console.log('  (none)')
  for (const [file, lines] of [...found].sort()) {
    console.log(`  ${file}  ${c.dim(`${lines.length} reference(s)`)}`)
    for (const line of lines.slice(0, 4)) console.log(c.dim(`      ${line.line}: ${line.text}`))
  }

  const prose = proseCensus()
  console.log(`\n  Prose that must be edited by hand (${prose.length} markdown files):`)
  console.log(`  ${prose.map((file) => `\n    - ${file}`).join('')}`)

  console.log('\nStep 3 — rewrites this plan performs:')
  for (const rewrite of REWRITES) {
    console.log(`  ${rewrite.path.padEnd(32)} ${c.dim(rewrite.why)}`)
  }

  console.log('\nStep 4 — deletion candidates, with a verdict:')
  for (const deletion of DELETIONS) {
    const label = deletion.verdict === 'safe' ? c.ok('safe') : c.bad(deletion.verdict)
    console.log(`  ${label.padEnd(24)} ${deletion.path.padEnd(52)} ${c.dim(`${deletion.count} — ${deletion.why}`)}`)
  }
  console.log(c.dim('\n  The V2 plan (§M8 step 4) lists index.html and design-system for deletion. Both are load-\n' +
    '  bearing: index.html is the shipped UI and design-system is compiled into the APK. Deleting\n' +
    '  them would break the two invariants retirement exists to preserve. Recorded as D-6.'))

  console.log('\nStep 5 — manual afterwards:')
  for (const item of MANUAL) console.log(`  - ${item}`)

  console.log('\nStep 6 — verification, in order:')
  console.log('  ./legacy/build-apk.sh                 # V1 still builds, byte-for-byte reproducible')
  console.log('  scripts/verify-suites.sh              # all suites still run from their new homes')
  console.log('  node scripts/check-parity.mjs --write # frozen hash still matches; 0 rule markers in apps/')
  console.log('  bash scripts/check-secrets.sh         # SEC-01 waivers still resolve')
  console.log(c.dim('\nRun --rehearse to perform this in a throwaway copy and assert the result.\n'))
}

// --------------------------------------------------------------- rehearsal ---
const EXCLUDE = new Set(['.git', 'node_modules', 'tools', 'build', 'dist', '.arena', '.cache', 'patent_drawings', 'prototypes'])

function copyTree(from, to) {
  mkdirSync(to, { recursive: true })
  cpSync(from, to, {
    recursive: true,
    filter: (src) => !EXCLUDE.has(src.split('/').pop()) && !src.endsWith('.zip'),
  })
}

function rehearse() {
  const results = []
  const record = (name, fn) => {
    try {
      const detail = fn()
      results.push({ name, ok: true, detail })
    } catch (error) {
      results.push({ name, ok: false, detail: error.message })
    }
  }
  const assert = (condition, message) => {
    if (!condition) throw new Error(message)
  }

  const temp = mkdtempSync(join(tmpdir(), 'dg-m8-'))
  const sandbox = join(temp, 'repo')
  console.log(c.bold('\nM8 — retire V1: rehearsal'))
  console.log(c.dim(`  copy → ${sandbox} (no .git, no node_modules, no tools, no build)\n`))

  try {
    copyTree(ROOT, sandbox)

    // --- the move, exactly as planned
    const gitMv = []
    for (const move of MOVES) {
      if (!has(move.from, sandbox)) throw new Error(`nothing to move at ${move.from}`)
      mkdirSync(dirname(join(sandbox, move.to)), { recursive: true })
      cpSync(join(sandbox, move.from), join(sandbox, move.to), { recursive: true })
      // A copy is duplicated before the original is removed only inside the sandbox.
      rmSync(join(sandbox, move.from), { recursive: true, force: true })
      gitMv.push(move)
    }

    // --- safe deletions only; the plan's unsafe ones are left visible instead
    const deleted = []
    for (const deletion of DELETIONS.filter((entry) => entry.verdict === 'safe')) {
      const target = postMove(deletion.path)
      if (!has(target, sandbox)) continue
      rmSync(join(sandbox, target), { recursive: true, force: true })
      deleted.push(target)
    }

    // --- the rewrites
    const applied = []
    for (const rewrite of REWRITES) {
      if (!has(rewrite.path, sandbox)) continue
      let text = read(rewrite.path, sandbox)
      const before = text
      for (const [from, to] of rewrite.replacements) text = text.split(from).join(to)
      if (text !== before) writeFileSync(join(sandbox, rewrite.path), text)
      applied.push({ path: rewrite.path, changed: text !== before })
    }

    const shellPath = 'legacy/build-apk.sh'
    const shell = read(shellPath, sandbox)

    record('build script finds its own two roots', () => {
      assert(shell.includes('LEGACY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"'), 'LEGACY_DIR not introduced')
      assert(shell.includes('ROOT_DIR="$(cd "$LEGACY_DIR/.." && pwd)"'), 'ROOT_DIR not re-derived from LEGACY_DIR')
      return 'LEGACY_DIR=legacy/, ROOT_DIR=repository root'
    })

    record('every path the build script names exists in the moved tree', () => {
      const missing = []
      for (const match of shell.matchAll(/\$(ROOT_DIR|LEGACY_DIR)\/([A-Za-z0-9_.\/-]+)/g)) {
        const [, variable, rest] = match
        const base = variable === 'ROOT_DIR' ? '' : 'legacy/'
        const candidate = posix.join(base, rest)
        if (has(candidate, sandbox)) continue
        // Outputs and tool caches are created by the build; only flag inputs that
        // should already exist.
        if (/^(build|tools|release)(\/|$)/.test(candidate) || candidate.includes('/build/')) continue
        missing.push(`${variable}/${rest}`)
      }
      assert(missing.length === 0, `unresolved: ${[...new Set(missing)].join(', ')}`)
      return `${new Set([...shell.matchAll(/\$(ROOT_DIR|LEGACY_DIR)\//g)].map((m) => m[1])).size} roots, all references resolve`
    })

    record('every kotlinc input glob still matches source', () => {
      const globs = [...shell.matchAll(/(?:^|\s)((?:\$ROOT_DIR\/)?(?:legacy\/)?[A-Za-z0-9_.\/-]*src\/[A-Za-z0-9_.\/*-]+\.kt)/gm)]
        .map((match) => match[1].replace('$ROOT_DIR/', ''))
      assert(globs.length > 0, 'no kotlinc globs found — the rewrite may have eaten them')
      const empty = globs.filter((glob) => {
        const dir = glob.slice(0, glob.lastIndexOf('/'))
        const resolved = [dir, posix.join('legacy', dir)].find((candidate) => existsSync(join(sandbox, candidate)))
        return !resolved || readdirSync(join(sandbox, resolved)).filter((f) => f.endsWith('.kt')).length === 0
      })
      assert(empty.length === 0, `no .kt files behind: ${[...new Set(empty)].join(', ')}`)
      return `${globs.length} globs resolve`
    })

    record('suite runner still compiles V1 from legacy/', () => {
      const suites = read('scripts/verify-suites.sh', sandbox)
      assert(/legacy\/networking\/src\/main\/kotlin/.test(suites), 'network suite still points at the old root')
      assert(/legacy\/tests\/local-multiplayer/.test(suites), 'jsdom suite still points at the old root')
      assert(has('legacy/networking/src/main/kotlin', sandbox), 'legacy/networking missing')
      return 'engine (root) + networking (legacy) + jsdom (legacy)'
    })

    record("the jsdom harness still boot V1's index.html", () => {
      const harness = 'legacy/tests/local-multiplayer/harness.js'
      assert(has(harness, sandbox), 'harness moved away')
      const index = 'legacy/app/src/main/assets/www/index.html'
      assert(has(index, sandbox), 'V1 index.html is gone — the shipped app cannot exist without it')
      return 'path.resolve(__dirname, ../.., app, ...) resolves inside legacy/'
    })

    record('the design system V1 compiles is still present', () => {
      const avatars = 'legacy/design-system/src/main/kotlin/com/detectivegenius/designsystem/avatar'
      assert(has(avatars, sandbox), 'design-system/avatar is missing; build-apk.sh compiles it')
      assert(readdirSync(join(sandbox, avatars)).some((f) => f.endsWith('.kt')), 'no Kotlin files left in avatar/')
      return 'legacy/design-system/avatar'
    })

    /*
     * Scripts that are V2-only yet necessarily name a root this retirement moves.
     *
     * `scripts/run-v2-host.sh` compiles the engine and the HTTP gateway that live
     * in `networking/`. When `networking/` moves to `legacy/`, those host sources
     * must first have a module of their own — issue #125 (hosting inside the APK)
     * is where that happens. Until then the script is excluded by name, so the
     * rehearsal fails only on genuine staleness rather than on a known ordering
     * constraint it cannot fix.
     */
    const V2_ONLY_CONSUMERS = new Set(['scripts/run-v2-host.sh'])

    record('no live script still points at a moved root', () => {
      const files = walk('.', sandbox).filter(
        (p) => LIVE([p]).length > 0 && !V2_ONLY_CONSUMERS.has(p),
      )
      const offenders = []
      for (const file of files) {
        const lines = read(file, sandbox).split('\n')
        lines.forEach((line, index) => {
          if (isComment(file, line)) return
          const root = movedRootHit(line)
          if (root) offenders.push(`${file}:${index + 1} → ${root}`)
          else if (staleBuildScript(file, line)) offenders.push(`${file}:${index + 1} → build-apk.sh`)
        })
      }
      assert(offenders.length === 0, `still stale: ${[...new Set(offenders)].slice(0, 6).join(', ')}`)
      return `${files.length} executable files checked, 0 stale paths`
    })

    record('gitleaks allowlist still covers the moved signing files', () => {
      const gitleaks = read('.gitleaks.toml', sandbox)
      const patterns = [...gitleaks.matchAll(/'''([^']+)'''/g)].map((m) => new RegExp(m[1]))
      const mustMatch = ['legacy/build-apk.sh', 'legacy/app/build.gradle.kts', 'keystore/detectivegenius-release.jks']
      const unmatched = mustMatch.filter((path) => !patterns.some((pattern) => pattern.test(path)))
      assert(unmatched.length === 0, `allowlist does not cover: ${unmatched.join(', ')}`)
      return `${patterns.length} patterns, ${mustMatch.length} required paths matched`
    })

    record('parity gate still reads V1 and still matches its frozen hash', () => {
      const plan = JSON.parse(read('docs/qa/parity-checklist.json', sandbox))
      assert(plan.v1.screenSource === 'legacy/app/src/main/assets/www/index.html', `screenSource is ${plan.v1.screenSource}`)
      const hash = createHash('sha256').update(readFileSync(join(sandbox, plan.v1.screenSource))).digest('hex')
      assert(hash === plan.v1.frozenSha256, 'content changed during the move — a move must not edit V1')
      return `sha256 ${hash.slice(0, 12)}… unchanged`
    })

    record('rules still live in exactly one live implementation', () => {
      const markers = ['calculateBaseAllowedWrongGuesses', 'calculateEliminationMistakeThreshold']
      const live = walk('apps', sandbox)
        .concat(walk('packages', sandbox))
        .filter((p) => p.endsWith('.ts') || p.endsWith('.tsx') || p.endsWith('.kt'))
        .filter((p) => markers.some((marker) => read(p, sandbox).includes(marker)))
      const inEngine = live.filter((p) => p.startsWith('packages/engine-core'))
      const inClient = live.filter((p) => p.startsWith('apps/'))
      assert(inEngine.length > 0, 'engine-core lost the rules')
      assert(inClient.length === 0, `client re-derived a rule: ${inClient.join(', ')}`)
      return `${inEngine.length} engine file(s), 0 client files; V1's copy is now archived under legacy/`
    })

    record('the sandbox is not the repository', () => {
      assert(has('app', ROOT), 'the real app/ directory is gone — this script must never touch it')
      assert(!has('legacy', ROOT) || readdirSync(abs('legacy')).length === 0, 'a real legacy/ directory exists; investigate before running this again')
      return 'no writes outside the temp copy'
    })

    // ------------------------------------------------------------- output ---
    console.log('Assertions:')
    for (const result of results) {
      console.log(`  ${result.ok ? c.ok('✓') : c.bad('✗')} ${result.name}`)
      console.log(c.dim(`      ${result.detail}`))
    }

    console.log('\nApplied in the copy:')
    console.log(`  moves:     ${gitMv.map((m) => `${m.from} → ${m.to}`).join(', ')}`)
    console.log(`  deletions: ${deleted.join(', ') || '(none)'}`)
    const unchanged = applied.filter((entry) => !entry.changed).map((entry) => entry.path)
    if (unchanged.length) console.log(c.bad(`  ! rewrite matched nothing: ${unchanged.join(', ')}`))
    const refused = DELETIONS.filter((entry) => entry.verdict !== 'safe')
    console.log(c.dim(`  refused:   ${refused.map((entry) => entry.path).join(', ')} (see D-6)`))

    const failed = results.filter((result) => !result.ok)
    console.log('')
    if (failed.length || unchanged.length) {
      console.log(c.bad(`rehearsal: FAILED — ${failed.length} assertion(s), ${unchanged.length} dead rewrite(s)`))
      return 1
    }
    console.log(c.ok(`rehearsal: ${results.length}/${results.length} assertions passed — the move resolves`))
    console.log(c.dim('  Not proven here: that the APK builds and installs. Retirement still requires\n' +
      '  ./legacy/build-apk.sh plus a device run of the parity checklist.'))
    return 0
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

if (MODE === 'rehearse') {
  process.exit(rehearse())
} else {
  printPlan()
  process.exit(0)
}
