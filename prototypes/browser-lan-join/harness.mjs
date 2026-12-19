/*
 * THROWAWAY M4 prototype harness.
 *
 * Runs a real Chromium 131 against the real Kotlin host on :8099 and answers:
 *   1. Can a page served over https reach the plain-http host?   (the PWA model)
 *   2. Can a page served over http from the LAN reach it?        (the "host serves the client" model)
 *   3. Is the latter a secure context (i.e. can it be a PWA)?
 *   4. Does the host answer a Private Network Access preflight?
 */
import chromium from '@sparticuz/chromium'
import puppeteer from 'puppeteer-core'
import { createServer as createHttp } from 'node:http'
import { createServer as createHttps } from 'node:https'
import { readFileSync } from 'node:fs'

const HOST = '169.254.0.21'          // the only non-loopback address in this sandbox
const HOST_API = `http://${HOST}:8099`
const HTTP_ORIGIN = `http://${HOST}:8100`
const HTTPS_ORIGIN = `https://${HOST}:8443`

const PAGE = `<!doctype html><html><body><script>
window.__probe = { done: false, result: null };
(async () => {
  const out = { secureContext: window.isSecureContext, origin: location.origin };
  try {
    const res = await fetch('${HOST_API}/api/ping', { method: 'GET' });
    out.fetch = 'ok:' + res.status;
    out.body = (await res.text()).slice(0, 60);
  } catch (e) {
    out.fetch = 'error:' + (e && e.message ? e.message : String(e));
  }
  window.__probe = { done: true, result: out };
})();
</script></body></html>`

const serve = (handler) => (req, res) => handler(req, res)

const httpServer = createHttp(serve((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(PAGE)
}))
const httpsServer = createHttps(
  { key: readFileSync('/tmp/key.pem'), cert: readFileSync('/tmp/cert.pem') },
  serve((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(PAGE)
  }),
)

await new Promise((r) => httpServer.listen(8100, '0.0.0.0', r))
await new Promise((r) => httpsServer.listen(8443, '0.0.0.0', r))

const executablePath = await chromium.executablePath()
const browser = await puppeteer.launch({
  args: [...chromium.args, '--ignore-certificate-errors'],
  executablePath,
  headless: true,
  env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023x/lib:/usr/lib:/lib' },
})

async function visit(url) {
  const page = await browser.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction('window.__probe && window.__probe.done', { timeout: 15000 }).catch(() => {})
  const probe = await page.evaluate(() => window.__probe)
  const ua = await page.evaluate(() => navigator.userAgent)
  await page.close()
  return { probe, errors, ua }
}

const results = {}

console.log('--- A: secure origin (https) -> plain-http host ---')
results.httpsOrigin = await visit(HTTPS_ORIGIN)

console.log('--- B: insecure origin (http from LAN) -> plain-http host ---')
results.httpOrigin = await visit(HTTP_ORIGIN)

// 4. PNA preflight probe (raw request, not browser-mediated)
const pna = await fetch(`${HOST_API}/api/ping`, {
  method: 'OPTIONS',
  headers: {
    Origin: 'https://public-app.example',
    'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Private-Network': 'true',
  },
}).then((r) => ({
  status: r.status,
  allowOrigin: r.headers.get('access-control-allow-origin'),
  allowPrivateNetwork: r.headers.get('access-control-allow-private-network'),
}))

console.log('\n===== RESULTS =====')
console.log('browser:', results.httpOrigin.ua)
console.log('\nA. https origin -> http host:')
console.log('   origin         :', results.httpsOrigin.probe?.result?.origin)
console.log('   secureContext  :', results.httpsOrigin.probe?.result?.secureContext)
console.log('   fetch          :', results.httpsOrigin.probe?.result?.fetch)
console.log('   console errors :', results.httpsOrigin.errors.slice(0, 2))
console.log('\nB. http (LAN) origin -> http host:')
console.log('   origin         :', results.httpOrigin.probe?.result?.origin)
console.log('   secureContext  :', results.httpOrigin.probe?.result?.secureContext)
console.log('   fetch          :', results.httpOrigin.probe?.result?.fetch)
console.log('   body           :', results.httpOrigin.probe?.result?.body)
console.log('\nD. PNA preflight:')
console.log('   ', pna)

await browser.close()
httpServer.close()
httpsServer.close()
