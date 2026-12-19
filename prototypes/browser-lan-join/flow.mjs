/*
 * THROWAWAY M4 prototype: drive the real host protocol from a real browser.
 * Proves the wire format is browser-compatible (join -> poll -> action -> state).
 */
import chromium from '@sparticuz/chromium'
import puppeteer from 'puppeteer-core'
import { createServer } from 'node:http'

const HOST = '169.254.0.21'
const API = `http://${HOST}:8099`

const PAGE = `<!doctype html><html><body><script>
window.__flow = { done: false, log: [] };
const log = (s, v) => window.__flow.log.push(s + ': ' + JSON.stringify(v));
(async () => {
  try {
    const join = await fetch('${API}/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: 'browser_player', nickname: 'Browser', avatarId: 'owl' })
    });
    log('join status', join.status);
    const joinBody = await join.json();
    log('join body keys', Object.keys(joinBody));
    log('assigned playerId', joinBody.playerId);

    const poll = await fetch('${API}/api/poll?playerId=' + encodeURIComponent(joinBody.playerId || 'browser_player'));
    log('poll status', poll.status);
    const pollBody = await poll.text();
    log('poll (first 120 chars)', pollBody.slice(0, 120));

    const action = await fetch('${API}/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: 'browser_player', type: 'SET_READY', payload: { isReady: true }, messageId: 'm1' })
    });
    log('action status', action.status);
    log('action body', (await action.text()).slice(0, 120));

    const info = await fetch('${API}/api/ping');
    log('ping after action', await info.text());
  } catch (e) {
    log('error', String(e));
  }
  window.__flow.done = true;
})();
</script></body></html>`

const server = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(PAGE)
})
await new Promise((r) => server.listen(8101, '0.0.0.0', r))

const browser = await puppeteer.launch({
  args: chromium.args,
  executablePath: await chromium.executablePath(),
  headless: true,
  env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023x/lib:/usr/lib:/lib' },
})
const page = await browser.newPage()
page.on('console', (m) => { if (m.type() === 'error') console.log('  [console error]', m.text()) })
await page.goto(`http://${HOST}:8101/`, { waitUntil: 'domcontentloaded' })
await page.waitForFunction('window.__flow && window.__flow.done', { timeout: 20000 }).catch(() => {})
const flow = await page.evaluate(() => window.__flow)
console.log('browser-driven host protocol:')
for (const line of flow.log) console.log('  ' + line)

await browser.close()
server.close()
