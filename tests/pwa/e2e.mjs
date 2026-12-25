/*
 * M6 end-to-end proof, in a real Chromium.
 *
 * The static checks (apps/client/scripts/check-pwa.mjs) assert shape. This
 * asserts behaviour: the worker installs, the app opens with no network, and a
 * multiplayer request is NOT served from cache when the network is gone.
 *
 * Run: npm test   (serves apps/client/dist on :8787, drives Chromium against it)
 *
 * Since TEST-8 this harness is written to be *diagnosable* rather than only
 * correct. The job failed once on `main` on a tree that had just passed, and the
 * only evidence was "exit code 1" — this repository's integration cannot read job
 * logs. So:
 *
 *   - every run writes `report.json` (attempt by attempt, with the browser's own
 *     console, page errors and failed requests) and a screenshot of each failed
 *     attempt, and CI uploads them;
 *   - the whole sequence runs up to twice. A pass on the second attempt still
 *     exits 0, because the code is not what failed — but it is reported as a
 *     **flake** (a warning annotation, a step-summary line and `flaky: true` in
 *     the report), so a real regression is the only thing that can pass silently;
 *   - nothing in here waits forever. A service worker that never activates, or a
 *     shell that never paints, is a recorded failure with a reason rather than a
 *     hung job that says nothing.
 */
import chromium from '@sparticuz/chromium'
import puppeteer from 'puppeteer-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url))
const DIST = join(here, '..', '..', 'apps', 'client', 'dist')
const PORT = 8787

/** Attempts in total. One failure is a browser hiccup; two is the code. */
const ATTEMPTS = Number(process.env.DG_PWA_ATTEMPTS ?? 2)
/** Generous on purpose: this job shares runners with two builds, and a timeout is not a verdict. */
const NAV_TIMEOUT_MS = 60_000
const WAIT_TIMEOUT_MS = 30_000
const REPORT_PATH = join(here, 'report.json')
const SHOTS_DIR = join(here, 'screenshots')

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('No build found. Run `npm run build` in apps/client first.')
  process.exit(1)
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}

/** Chromium from @sparticuz needs its bundled shared libraries on slim images. */
async function launch() {
  const executablePath = await chromium.executablePath()
  // `protocolTimeout` covers the case a check used to hang on: a page evaluation that never returns
  // should surface as an error after two minutes, not as a job that sits until the runner gives up.
  const base = { args: chromium.args, executablePath, headless: true, protocolTimeout: 120_000 }
  try {
    return await puppeteer.launch(base)
  } catch (error) {
    const pkg = join(here, 'node_modules', '@sparticuz', 'chromium', 'bin', 'al2023.tar.br')
    if (!existsSync(pkg)) throw error
    const libs = join('/tmp', 'dg-pwa-libs')
    if (!existsSync(libs)) {
      mkdirSync(libs, { recursive: true })
      const tar = zlib.brotliDecompressSync(await readFile(pkg))
      let offset = 0
      while (offset + 512 <= tar.length) {
        const name = tar.toString('utf8', offset, offset + 100).replace(/\0.*$/, '')
        if (!name) break
        const size = parseInt(tar.toString('utf8', offset + 124, offset + 136).replace(/\0.*$/, '').trim() || '0', 8)
        const type = tar.toString('utf8', offset + 156, offset + 157)
        const start = offset + 512
        if (type === '0' || type === '') {
          const target = join(libs, name)
          mkdirSync(dirname(target), { recursive: true })
          writeFileSync(target, tar.subarray(start, start + size))
        }
        offset = start + Math.ceil(size / 512) * 512
      }
    }
    return await puppeteer.launch({
      ...base,
      env: { ...process.env, LD_LIBRARY_PATH: `${join(libs, 'lib')}:/usr/lib:/lib` },
    })
  }
}

/** The stand-in host. One server for the whole process: `apiHits` is what check 7 counts. */
function startServer() {
  let apiHits = 0
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`)
    // A stand-in for the host: this is the traffic that must never be cached.
    if (url.pathname.startsWith('/api/')) {
      apiHits += 1
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ status: 'ok', hit: apiHits }))
      return
    }
    const path = url.pathname === '/' ? '/index.html' : url.pathname
    try {
      const body = await readFile(join(DIST, decodeURIComponent(path)))
      res.writeHead(200, { 'Content-Type': MIME[extname(path)] ?? 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404).end('not found')
    }
  })
  return { server, hits: () => apiHits }
}

/**
 * The checks, exactly as M6 states them, against one page.
 *
 * Each one is its own function and each one is recorded separately, because a check that throws used
 * to end the run: the first hard failure hid every check after it, which turns one broken expectation
 * into a report with one line in it. Now a failure is a line, and the rest still run.
 */
async function runChecks(page, record, hits) {
  /** Shared between checks: what the network showed, and what it was asked for. */
  const state = { hitsBefore: hits(), primed: false }

  const checks = [
    {
      name: 'service worker activates',
      async run() {
        await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT_MS })
        const swState = await page.evaluate(async (waitMs) => {
          if (!('serviceWorker' in navigator)) return 'unsupported'
          // `navigator.serviceWorker.ready` never rejects: raced against a timer so a worker that
          // never installs is a failure with a reason instead of a hang with none.
          const timeout = new Promise((resolve) => setTimeout(() => resolve(null), waitMs))
          const registration = await Promise.race([navigator.serviceWorker.ready, timeout])
          if (!registration) return 'no-registration'
          const worker = registration.active ?? registration.waiting ?? registration.installing
          if (!worker) return 'no-worker'
          // THE BUG THIS CHECK HAD (TEST-8): `ready` resolves as soon as a worker is *active*, which
          // includes `activating`. Reading `.state` once right there is a race — it passed on a fast
          // runner and failed on a loaded one, on the same bytes. Wait for the transition instead of
          // sampling it.
          if (worker.state === 'activated') return 'activated'
          if (worker.state === 'redundant') return 'redundant'
          return await new Promise((resolve) => {
            const timer = setTimeout(() => resolve(worker.state), waitMs)
            worker.addEventListener('statechange', () => {
              if (worker.state === 'activated' || worker.state === 'redundant') {
                clearTimeout(timer)
                resolve(worker.state)
              }
            })
          })
        }, WAIT_TIMEOUT_MS)
        return { ok: swState === 'activated', detail: `state=${swState}` }
      },
    },
    {
      name: 'manifest is served and valid',
      async run() {
        const manifest = await page.evaluate(async () => {
          const res = await fetch('/manifest.webmanifest')
          return { status: res.status, body: await res.json() }
        })
        return {
          ok: manifest.status === 200 && manifest.body.display === 'standalone',
          detail: `name=${manifest.body.short_name}, icons=${manifest.body.icons.length}`,
        }
      },
    },
    {
      name: 'precache covers the shell',
      async run() {
        const precache = await page.evaluate(async () => (await fetch('/precache-manifest.json')).json())
        return {
          ok: precache.includes('/index.html') && precache.some((f) => f.endsWith('.js')),
          detail: `${precache.length} files`,
        }
      },
    },
    {
      // Prime a multiplayer request while online, then cut the network.
      name: 'a multiplayer request reaches the server while online',
      async run() {
        await page.evaluate(() => fetch('/api/ping').then((r) => r.json()))
        state.primed = true
        state.hitsBefore = hits()
        await page.setOfflineMode(true)
        return { ok: true, detail: 'primed, then the network was cut' }
      },
    },
    {
      // The whole point of the shell.
      name: 'app shell opens with no network',
      async run() {
        await page.reload({ waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT_MS })
        const painted = await page
          .waitForFunction(() => (document.getElementById('root')?.childElementCount ?? 0) > 0, {
            timeout: WAIT_TIMEOUT_MS,
          })
          .then(() => true)
          .catch(() => false)
        const offlineRender = await page.evaluate(() => ({ online: navigator.onLine }))
        return { ok: painted, detail: `navigator.onLine=${offlineRender.online}` }
      },
    },
    {
      name: 'offline banner is shown',
      async run() {
        const bannerText = await page.evaluate(
          () => document.querySelector('[role="status"]')?.textContent ?? '',
        )
        return { ok: bannerText.length > 0, detail: bannerText.slice(0, 60) }
      },
    },
    {
      // THE RULE: multiplayer traffic is never served from cache.
      name: 'multiplayer requests bypass the cache (fail offline rather than go stale)',
      async run() {
        const apiOffline = await page.evaluate(async () => {
          try {
            const res = await fetch('/api/ping')
            return { reached: true, status: res.status }
          } catch {
            return { reached: false }
          }
        })
        const newHits = hits() - state.hitsBefore
        return {
          ok: apiOffline.reached === false && newHits === 0,
          detail: apiOffline.reached
            ? `served with status ${apiOffline.status}`
            : 'request failed as it should',
        }
      },
    },
    {
      // Come back online: the app must recover without a hard reload.
      name: 'recovers when the network returns',
      async run() {
        await page.setOfflineMode(false)
        const recovered = await page.evaluate(async () => {
          window.dispatchEvent(new Event('online'))
          const res = await fetch('/api/ping')
          return res.ok
        })
        return { ok: recovered, detail: '' }
      },
    },
  ]

  for (const check of checks) {
    try {
      const outcome = await check.run()
      record(check.name, outcome.ok, outcome.detail)
    } catch (error) {
      record(check.name, false, String(error).slice(0, 200))
    }
  }
}

/** One attempt: a browser, a page, the checks, and whatever the page said while they ran. */
async function attempt(number, hits) {
  const logs = []
  const results = []
  const record = (name, ok, detail = '') => {
    results.push({ name, ok, detail })
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  }

  console.log(`\nAttempt ${number} of ${ATTEMPTS}`)
  const browser = await launch()
  const page = await browser.newPage()
  page.setDefaultTimeout(WAIT_TIMEOUT_MS)
  page.setDefaultNavigationTimeout(NAV_TIMEOUT_MS)
  // The browser's own account of what happened. When a check fails, this is usually the sentence
  // that explains why — and it costs nothing when everything passes.
  page.on('console', (message) => logs.push(`[console.${message.type()}] ${message.text()}`))
  page.on('pageerror', (error) => logs.push(`[pageerror] ${error.message}`))
  page.on('requestfailed', (request) =>
    logs.push(`[requestfailed] ${request.url()} ${request.failure()?.errorText ?? ''}`),
  )

  let screenshot = null
  try {
    await runChecks(page, record, hits)
  } catch (error) {
    record('harness completed', false, String(error).slice(0, 300))
  } finally {
    if (results.some((result) => !result.ok)) {
      try {
        mkdirSync(SHOTS_DIR, { recursive: true })
        screenshot = join(SHOTS_DIR, `attempt-${number}.png`)
        await page.screenshot({ path: screenshot })
      } catch (error) {
        logs.push(`[screenshot] ${String(error).slice(0, 200)}`)
      }
    }
    await browser.close()
  }

  return { attempt: number, ok: results.every((result) => result.ok), results, logs, screenshot }
}

const { server, hits } = startServer()
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve))

const attempts = []
try {
  for (let number = 1; number <= ATTEMPTS; number += 1) {
    const result = await attempt(number, hits)
    attempts.push(result)
    if (result.ok) break
  }
} finally {
  server.close()
}

const passed = attempts.at(-1)?.ok === true
const flaky = passed && attempts.length > 1
const last = attempts.at(-1)

console.log(
  `\n${last ? last.results.filter((r) => r.ok).length : 0}/${last ? last.results.length : 0}` +
    ` PWA behaviours verified on attempt ${last?.attempt ?? 0}` +
    `${flaky ? ' — and only after a retry: this run is a flake, not a pass' : ''}.`,
)

const report = {
  generatedAt: new Date().toISOString(),
  node: process.version,
  attempts: ATTEMPTS,
  verdict: passed ? (flaky ? 'pass-on-retry' : 'pass') : 'fail',
  flaky,
  runs: attempts,
}
try {
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`)
} catch (error) {
  console.error(`could not write ${REPORT_PATH}: ${String(error)}`)
}

// A step summary is read without downloading anything, which is the point: the next occurrence of
// TEST-8 should be one glance, not one re-run.
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    `## PWA behaviour: ${report.verdict}`,
    '',
    ...attempts.map(
      (run) =>
        `- attempt ${run.attempt}: ${run.ok ? 'pass' : '**fail**'}` +
        run.results
          .filter((result) => !result.ok)
          .map((result) => `\n  - ${result.name}${result.detail ? ` — ${result.detail}` : ''}`)
          .join(''),
    ),
  ]
  try {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`)
  } catch {
    /* the summary is a convenience; the report is the record */
  }
}

if (flaky) {
  // Visible in the checks list, so a flake cannot become the new normal by passing quietly.
  console.log(
    `::warning title=PWA flake::the first attempt failed and the second passed. ` +
      `This is TEST-8: see report.json in the uploaded artifact.`,
  )
}

process.exit(passed ? 0 : 1)
