/*
 * M6 end-to-end proof, in a real Chromium.
 *
 * The static checks (apps/client/scripts/check-pwa.mjs) assert shape. This
 * asserts behaviour: the worker installs, the app opens with no network, and a
 * multiplayer request is NOT served from cache when the network is gone.
 *
 * Run: npm test   (serves apps/client/dist on :8787, drives Chromium against it)
 */
import chromium from '@sparticuz/chromium'
import puppeteer from 'puppeteer-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url))
const DIST = join(here, '..', '..', 'apps', 'client', 'dist')
const PORT = 8787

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
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve))

/** Chromium from @sparticuz needs its bundled shared libraries on slim images. */
async function launch() {
  const executablePath = await chromium.executablePath()
  const base = { args: chromium.args, executablePath, headless: true }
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

const results = []
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const browser = await launch()
const page = await browser.newPage()

try {
  // 1. The worker installs and takes control.
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0' })
  const swState = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'unsupported'
    const registration = await navigator.serviceWorker.ready
    return registration.active ? registration.active.state : 'no-active-worker'
  })
  record('service worker activates', swState === 'activated', `state=${swState}`)

  // 2. The manifest is served and parses.
  const manifest = await page.evaluate(async () => {
    const res = await fetch('/manifest.webmanifest')
    return { status: res.status, body: await res.json() }
  })
  record(
    'manifest is served and valid',
    manifest.status === 200 && manifest.body.display === 'standalone',
    `name=${manifest.body.short_name}, icons=${manifest.body.icons.length}`,
  )

  // 3. The shell precache is present and names the app shell.
  const precache = await page.evaluate(async () => (await fetch('/precache-manifest.json')).json())
  record(
    'precache covers the shell',
    precache.includes('/index.html') && precache.some((f) => f.endsWith('.js')),
    `${precache.length} files`,
  )

  // 4. Prime a multiplayer request while online, then cut the network.
  await page.evaluate(() => fetch('/api/ping').then((r) => r.json()))
  const hitsBefore = apiHits
  await page.setOfflineMode(true)

  // 5. The app still opens offline — this is the whole point of the shell.
  await page.reload({ waitUntil: 'domcontentloaded' })
  const offlineRender = await page.evaluate(() => ({
    hasContent: (document.getElementById('root')?.childElementCount ?? 0) > 0,
    online: navigator.onLine,
  }))
  record('app shell opens with no network', offlineRender.hasContent, `navigator.onLine=${offlineRender.online}`)

  // 6. The UI tells the truth about being offline.
  const bannerText = await page.evaluate(
    () => document.querySelector('[role="status"]')?.textContent ?? '',
  )
  record('offline banner is shown', bannerText.length > 0, bannerText.slice(0, 60))

  // 7. THE RULE: multiplayer traffic is never served from cache.
  const apiOffline = await page.evaluate(async () => {
    try {
      const res = await fetch('/api/ping')
      return { reached: true, status: res.status }
    } catch {
      return { reached: false }
    }
  })
  const newHits = apiHits - hitsBefore
  record(
    'multiplayer requests bypass the cache (fail offline rather than go stale)',
    apiOffline.reached === false && newHits === 0,
    apiOffline.reached ? `served with status ${apiOffline.status}` : 'request failed as it should',
  )

  // 8. Come back online: the app must recover without a hard reload.
  await page.setOfflineMode(false)
  const recovered = await page.evaluate(async () => {
    window.dispatchEvent(new Event('online'))
    const res = await fetch('/api/ping')
    return res.ok
  })
  record('recovers when the network returns', recovered)
} catch (error) {
  record('harness completed', false, String(error).slice(0, 200))
} finally {
  await browser.close()
  server.close()
}

const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} PWA behaviours verified.`)
process.exit(failed.length === 0 ? 0 : 1)
