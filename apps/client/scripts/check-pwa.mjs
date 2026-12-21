#!/usr/bin/env node
/**
 * PWA invariants (M6).
 *
 * The two that matter are installability and "never cache multiplayer". The
 * first is a manifest shape; the second is the service worker's bypass list. Both
 * are asserted here so a regression fails in two seconds instead of surfacing as
 * a player staring at yesterday's lobby.
 *
 * Behaviour is proven separately, in a real browser, by tests/pwa/. This is the
 * cheap gate; that one is the evidence.
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(root, p), 'utf8')
const checks = []
const failures = []

function check(name, fn) {
  try {
    checks.push({ name, detail: fn() })
  } catch (error) {
    failures.push({ name, message: error.message })
  }
}
const assert = (condition, message) => {
  if (!condition) throw new Error(message)
}

/** PNG dimensions straight from the IHDR chunk — no image library needed. */
function pngSize(path) {
  const buffer = readFileSync(join(root, path))
  assert(buffer.subarray(1, 4).toString() === 'PNG', `${path} is not a PNG`)
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

check('manifest declares an installable identity', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'))
  assert(manifest.name && manifest.short_name, 'name/short_name required')
  assert(manifest.start_url === '/', 'start_url must be /')
  assert(manifest.scope === '/', 'scope must be /')
  assert(manifest.display === 'standalone', 'display must be standalone to install as an app')
  assert(manifest.lang === 'fa' && manifest.dir === 'rtl', 'the app is Persian-first and RTL')
  assert(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'at least 192 and 512 icons')
  return `${manifest.short_name}, ${manifest.icons.length} icons`
})

check('every declared icon exists at its declared size', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'))
  const seen = []
  for (const icon of manifest.icons) {
    const path = icon.src.replace(/^\//, 'public/')
    assert(existsSync(join(root, path)), `${icon.src} is declared but missing`)
    const { width, height } = pngSize(path)
    const [w, h] = icon.sizes.split('x').map(Number)
    assert(width === w && height === h, `${icon.src} is ${width}x${height}, declared ${icon.sizes}`)
    seen.push(icon.sizes)
  }
  assert(seen.some((s) => s === '192x192'), 'a 192x192 icon is required')
  assert(seen.some((s) => s === '512x512'), 'a 512x512 icon is required')
  assert(
    JSON.parse(read('public/manifest.webmanifest')).icons.some((i) => i.purpose === 'maskable'),
    'a maskable icon is required for Android launchers',
  )
  return seen.join(', ')
})

check('index.html links the manifest and declares a theme colour', () => {
  const html = read('index.html')
  assert(html.includes('rel="manifest"'), 'no <link rel="manifest">')
  assert(html.includes('name="theme-color"'), 'no theme-color meta')
  assert(html.includes('apple-touch-icon'), 'no apple-touch-icon')
  return 'linked'
})

check('the service worker registers in production only', () => {
  const main = read('src/main.tsx')
  assert(main.includes("serviceWorker.register('/sw.js')"), 'the worker is never registered')
  assert(main.includes('import.meta.env.PROD'), 'registration must be production-only, or dev caching hides edits')
  return 'production-only'
})

check('multiplayer traffic can never be served from cache', () => {
  const sw = read('public/sw.js')
  const bypass = sw.match(/BYPASS_PREFIXES\s*=\s*\[([^\]]*)\]/)
  assert(bypass, 'no BYPASS_PREFIXES list found')
  assert(bypass[1].includes('/api/'), '/api/ is not bypassed — game state could be served stale')
  // The bypass must run before any caching branch.
  const bypassIdx = sw.indexOf('if (isBypassed(url)) return')
  assert(bypassIdx > 0, 'the fetch handler must return early for bypassed URLs')
  const firstCache = sw.indexOf('cache.match', bypassIdx)
  assert(firstCache > bypassIdx, 'a cache lookup happens before the bypass check')
  return `bypasses ${bypass[1].trim()}`
})

check('the shell is precached from a generated list', () => {
  const script = read('scripts/build-precache.mjs')
  assert(script.includes('precache-manifest.json'), 'no precache manifest is generated')
  assert(/\.map\$/.test(script), 'source maps must be excluded from the precache')
  const pkg = JSON.parse(read('package.json'))
  assert(pkg.scripts.build.includes('build-precache'), 'build does not generate the precache manifest')
  return 'generated at build time'
})

// Only meaningful after a build; skipped when dist/ is absent (e.g. a bare test run).
if (existsSync(join(root, 'dist', 'precache-manifest.json'))) {
  check('the built bundle precaches the shell and nothing sensitive', () => {
    const manifest = JSON.parse(read('dist/precache-manifest.json'))
    assert(manifest.includes('/index.html'), 'index.html is not precached — the app would open blank offline')
    assert(manifest.some((f) => /^\/assets\/.*\.js$/.test(f)), 'no JS bundle precached')
    assert(manifest.some((f) => /^\/assets\/.*\.css$/.test(f)), 'no CSS precached')
    assert(!manifest.some((f) => f.endsWith('.map')), 'source maps must not be precached')
    assert(!manifest.some((f) => f.startsWith('/api')), 'API routes must never be precached')
    const files = readdirSync(join(root, 'dist')).length
    return `${manifest.length} files precached of ${files} in dist`
  })
} else {
  checks.push({ name: 'built bundle checks', detail: 'skipped — no dist/ yet' })
}

for (const c of checks) console.log(`  PASS  ${c.name}${c.detail ? ` — ${c.detail}` : ''}`)
if (failures.length > 0) {
  console.error('')
  for (const f of failures) console.error(`  FAIL  ${f.name}\n        ${f.message}`)
  console.error(`\n${failures.length} PWA invariant(s) failed.`)
  process.exit(1)
}
console.log(`\n${checks.length} PWA invariants pass.`)
