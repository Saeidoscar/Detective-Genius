#!/usr/bin/env node
// End-to-end smoke test for a running backend, with no test framework and no
// dependencies — the Docker-free lane's "did the deploy actually work?" probe.
//
//   node scripts/rel01/smoke-test.mjs                        # http://127.0.0.1:8080
//   node scripts/rel01/smoke-test.mjs --base https://game.example --json
//
// It exercises the paths that break in deployment, not the game: liveness and
// readiness, the meta document, guest bootstrap and bearer auth, room create and
// join, and the WebSocket upgrade — the one part a misconfigured proxy silently
// breaks. Because it goes through the public address, run it against the deployed
// URL and a pass means the whole path works, not that the process is up.
//
// Every check reports PASS, FAIL or NOT RUN. Exit status:
//   0  everything passed
//   1  something failed
//   2  something could not be tested (server unreachable, no WebSocket support in
//      this Node) — which is not a pass
//
// Tokens are never printed. The script generates two throwaway guest accounts and
// closes the room it opened; it writes nothing and leaves nothing behind.
'use strict'

const args = process.argv.slice(2)
const opts = { base: process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8080', json: false, timeout: 10_000 }
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--base') opts.base = args[++i]
  else if (a === '--json') opts.json = true
  else if (a === '--timeout') opts.timeout = Number(args[++i]) || 10_000
  else if (a === '-h' || a === '--help') {
    console.log('usage: smoke-test.mjs [--base URL] [--json] [--timeout MS]')
    process.exit(0)
  } else {
    console.error(`smoke-test: unknown argument ${a}`)
    process.exit(2)
  }
}
opts.base = opts.base.replace(/\/+$/, '')

const results = []
const record = (id, state, detail = '') => {
  results.push({ id, state, detail })
  if (opts.json) return
  const pad = id.padEnd(28)
  console.log(`${pad} ${state.padEnd(8)} ${detail}`)
}
const pass = (id, detail) => record(id, 'PASS', detail)
const fail = (id, detail) => record(id, 'FAIL', detail)
const notRun = (id, reason) => record(id, 'NOT RUN', reason)

// Never let a token reach stdout, a log or a CI transcript.
const scrub = (text) => String(text).replace(/\bdg[ar]_[A-Za-z0-9._~-]+/g, (m) => `${m.slice(0, 4)}…redacted`)

let unreachable = false

async function http(method, path, { token, body, expect } = {}) {
  const headers = { accept: 'application/json' }
  if (body !== undefined) headers['content-type'] = 'application/json'
  if (token) headers.authorization = `Bearer ${token}`
  let res
  try {
    res = await fetch(opts.base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeout),
    })
  } catch (e) {
    const code = e?.cause?.code || e?.name || 'error'
    throw new Error(`request failed: ${method} ${path} (${code})`)
  }
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  return { status: res.status, json, text, headers: res.headers }
}

const isConnectError = (message) =>
  /request failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR|fetch failed|timeout/i.test(message)

async function main() {
  console.log(`smoke-test: ${opts.base}\n`)

  // --- 1. liveness ------------------------------------------------------------
  let liveBody
  try {
    const r = await http('GET', '/health/live')
    if (r.status !== 200) return fail('health-live', `HTTP ${r.status}`)
    liveBody = r.json
    if (liveBody?.status !== 'alive') return fail('health-live', `unexpected body: ${scrub(r.text).slice(0, 120)}`)
    pass('health-live', '200 alive')
  } catch (e) {
    unreachable = true
    notRun('health-live', `${scrub(e.message)} — nothing is listening at ${opts.base}`)
    notRun('health-ready', 'server unreachable')
    notRun('meta', 'server unreachable')
    notRun('guest-auth', 'server unreachable')
    notRun('guest-auth-b', 'server unreachable')
    notRun('bearer-auth', 'server unreachable')
    notRun('room-create', 'server unreachable')
    notRun('room-join', 'server unreachable')
    notRun('ws-upgrade', 'server unreachable')
    notRun('ws-auth-required', 'server unreachable')
    return
  }

  // --- 2. readiness -----------------------------------------------------------
  try {
    const r = await http('GET', '/health/ready')
    if (r.status === 200 && r.json?.status === 'ready') {
      pass('health-ready', `ready (database: ${scrub(r.json?.checks?.database ?? 'ok')})`)
    } else {
      fail('health-ready', `HTTP ${r.status} ${scrub(JSON.stringify(r.json?.checks ?? {})).slice(0, 160)}`)
    }
  } catch (e) {
    fail('health-ready', scrub(e.message))
  }

  // --- 3. meta ----------------------------------------------------------------
  let meta = null
  try {
    const r = await http('GET', '/api/v1/meta')
    meta = r.json
    const problems = []
    if (r.status !== 200) problems.push(`HTTP ${r.status}`)
    if (meta?.service !== 'detective-genius-backend') problems.push(`service=${meta?.service}`)
    if (meta?.apiVersion !== 'v1') problems.push(`apiVersion=${meta?.apiVersion}`)
    if (!Array.isArray(meta?.protocolVersions) || meta.protocolVersions.length === 0)
      problems.push('protocolVersions missing')
    if (typeof meta?.buildVersion !== 'string' || meta.buildVersion.length === 0)
      problems.push('buildVersion missing')
    if (meta?.features?.realtime !== true) problems.push('features.realtime is not true, so the socket is not wired')
    if (problems.length) fail('meta', problems.join('; '))
    else pass('meta', `build ${meta.buildVersion} · protocol ${meta.protocolVersions.join(',')}`)
  } catch (e) {
    fail('meta', scrub(e.message))
  }

  // --- 4. guest bootstrap -----------------------------------------------------
  const guest = async (label) => {
    const r = await http('POST', '/api/v1/auth/guest', { body: { deviceLabel: label, locale: 'en' } })
    if (r.status !== 201) throw new Error(`guest bootstrap HTTP ${r.status}: ${scrub(r.text).slice(0, 120)}`)
    const j = r.json ?? {}
    const missing = ['accountId', 'accessToken', 'refreshToken'].filter((k) => typeof j[k] !== 'string' || !j[k])
    if (missing.length) throw new Error(`guest response lacks ${missing.join(', ')}`)
    if (!j.accessToken.startsWith('dga_')) throw new Error('access token does not carry the dga_ prefix')
    if (!j.refreshToken.startsWith('dgr_')) throw new Error('refresh token does not carry the dgr_ prefix')
    return j
  }

  let a = null
  let b = null
  try {
    a = await guest('rel01-smoke-a')
    pass('guest-auth', `account ${a.accountId.slice(0, 8)}… isGuest=${a.isGuest === true}`)
  } catch (e) {
    fail('guest-auth', scrub(e.message))
  }
  if (a) {
    try {
      b = await guest('rel01-smoke-b')
    } catch (e) {
      fail('guest-auth-b', scrub(e.message))
    }
  } else {
    notRun('guest-auth-b', 'first guest failed')
  }

  // --- 5. bearer auth: required, and honoured ---------------------------------
  if (a) {
    try {
      const anon = await http('GET', '/api/v1/me')
      const authed = await http('GET', '/api/v1/me', { token: a.accessToken })
      const problems = []
      if (anon.status !== 401) problems.push(`anonymous /me answered ${anon.status}, expected 401`)
      if (authed.status !== 200) problems.push(`authenticated /me answered ${authed.status}`)
      else if (authed.json?.accountId !== a.accountId) problems.push('/me returned a different account')
      if (problems.length) fail('bearer-auth', problems.join('; '))
      else pass('bearer-auth', '401 without a token, own account with one')
    } catch (e) {
      fail('bearer-auth', scrub(e.message))
    }
  } else {
    notRun('bearer-auth', 'no guest session')
  }

  // --- 6. room create + join --------------------------------------------------
  let code = null
  if (a) {
    try {
      const r = await http('POST', '/api/v1/rooms', { token: a.accessToken, body: { capacity: 4 } })
      if (r.status !== 201) fail('room-create', `HTTP ${r.status} ${scrub(r.text).slice(0, 160)}`)
      else if (!/^[A-Z0-9]{4,8}$/.test(r.json?.code ?? '')) fail('room-create', `odd code ${scrub(r.json?.code)}`)
      else {
        code = r.json.code
        pass('room-create', `code ${code} · capacity ${r.json.capacity} · ${r.json.status}`)
      }
    } catch (e) {
      fail('room-create', scrub(e.message))
    }
  } else {
    notRun('room-create', 'no guest session')
  }

  if (code && b) {
    try {
      const join = await http('POST', `/api/v1/rooms/${code}/join`, { token: b.accessToken, body: {} })
      if (join.status !== 200 && join.status !== 201)
        fail('room-join', `HTTP ${join.status} ${scrub(join.text).slice(0, 160)}`)
      else {
        const room = await http('GET', `/api/v1/rooms/${code}`, { token: a.accessToken })
        const members = room.json?.members?.length ?? -1
        if (room.status !== 200) fail('room-join', `GET room HTTP ${room.status}`)
        else if (members !== 2) fail('room-join', `expected 2 members, saw ${members}`)
        else pass('room-join', 'second seat joined, room reports 2 members')
      }
    } catch (e) {
      fail('room-join', scrub(e.message))
    }
  } else {
    notRun('room-join', code ? 'only one session' : 'no room')
  }

  // --- 7. the socket ----------------------------------------------------------
  if (typeof WebSocket === 'undefined') {
    notRun('ws-upgrade', 'this Node has no global WebSocket (needs 21+); the upgrade path is untested')
    notRun('ws-auth-required', 'this Node has no global WebSocket')
    notRun('ws-frame-dispatch', 'this Node has no global WebSocket')
  } else if (!a) {
    notRun('ws-upgrade', 'no guest session')
    notRun('ws-auth-required', 'no guest session')
    notRun('ws-frame-dispatch', 'no guest session')
  } else {
    const wsUrl = opts.base.replace(/^http/, 'ws') + '/api/v1/ws'

    // 7a. connect anonymously, authenticate with a frame, expect AUTHENTICATED.
    // The token is sent as the first frame, never in the URL — a token in a query
    // string ends up in every access log on the path (ONLINE_API.md).
    try {
      const frames = await new Promise((resolve) => {
        const seen = []
        let ws
        const done = (err) => {
          try { ws?.close() } catch {}
          resolve({ seen, err })
        }
        const timer = setTimeout(() => done('no AUTHENTICATED within 8 s'), 8000)
        try {
          ws = new WebSocket(wsUrl)
        } catch (e) {
          clearTimeout(timer)
          return resolve({ seen, err: `cannot open socket: ${e.message}` })
        }
        ws.addEventListener('open', () => {
          ws.send(JSON.stringify({ type: 'AUTH', accessToken: a.accessToken }))
        })
        ws.addEventListener('message', (ev) => {
          let frame
          try { frame = JSON.parse(String(ev.data)) } catch { return }
          seen.push(frame.type)
          if (frame.type === 'AUTHENTICATED') {
            // Same connection, one more frame type: a waiting room has no match, so
            // the correct answer to SUBSCRIBE is an ERROR — and an ERROR frame is
            // proof the dispatcher and the error envelope both work.
            ws.send(JSON.stringify({ type: 'SUBSCRIBE', code }))
            setTimeout(() => { clearTimeout(timer); done(null) }, 1500)
          }
          if (frame.type === 'CLOSED') { clearTimeout(timer); done(`server closed: ${frame.reason}`) }
        })
        ws.addEventListener('error', () => { clearTimeout(timer); done('socket error') })
      })
      if (frames.err) fail('ws-upgrade', scrub(frames.err))
      else if (!frames.seen.includes('AUTHENTICATED')) fail('ws-upgrade', `frames: ${frames.seen.join(',')}`)
      else pass('ws-upgrade', '101 Upgrade, AUTH frame accepted, connection stays open')
      if (!frames.err && frames.seen.includes('AUTHENTICATED')) {
        if (frames.seen.includes('ERROR') || frames.seen.includes('SUBSCRIBED'))
          pass('ws-frame-dispatch', `after SUBSCRIBE: ${frames.seen.join(' → ')}`)
        else fail('ws-frame-dispatch', `SUBSCRIBE produced no frame (saw ${frames.seen.join(',') || 'none'})`)
      } else {
        notRun('ws-frame-dispatch', 'socket did not authenticate')
      }
    } catch (e) {
      fail('ws-upgrade', scrub(e.message))
      notRun('ws-frame-dispatch', 'socket did not authenticate')
    }

    // 7b. no AUTH within 5 s must be refused, and a token in the query string must
    // not count as authenticating: the server must still close with auth_required.
    try {
      const outcome = await new Promise((resolve) => {
        let ws
        const finish = (v) => { try { ws?.close() } catch {}; resolve(v) }
        const timer = setTimeout(() => finish({ reason: 'timeout' }), 9000)
        try {
          ws = new WebSocket(`${wsUrl}?accessToken=${encodeURIComponent(a.accessToken)}`)
        } catch (e) {
          clearTimeout(timer)
          return resolve({ reason: `cannot open socket: ${e.message}` })
        }
        ws.addEventListener('message', (ev) => {
          let frame
          try { frame = JSON.parse(String(ev.data)) } catch { return }
          if (frame.type === 'AUTHENTICATED') { clearTimeout(timer); finish({ reason: 'accepted with no AUTH frame' }) }
          if (frame.type === 'CLOSED') { clearTimeout(timer); finish({ reason: frame.reason }) }
        })
        ws.addEventListener('close', (ev) => { clearTimeout(timer); finish({ reason: `close ${ev.code}` }) })
        ws.addEventListener('error', () => { clearTimeout(timer); finish({ reason: 'socket error' }) })
      })
      if (outcome.reason === 'auth_required') pass('ws-auth-required', 'closed auth_required; a query-string token is not honoured')
      else if (outcome.reason === 'timeout') fail('ws-auth-required', 'neither authenticated nor closed within 9 s')
      else fail('ws-auth-required', `expected auth_required, saw ${scrub(outcome.reason)}`)
    } catch (e) {
      fail('ws-auth-required', scrub(e.message))
    }
  }

  // --- 8. tidy up -------------------------------------------------------------
  if (code && a) {
    try {
      const r = await http('POST', `/api/v1/rooms/${code}/close`, { token: a.accessToken })
      if (r.status >= 400) notRun('room-close', `HTTP ${r.status} — the room expires on its own (ROOM_TTL_MINUTES)`)
    } catch { /* cleanup is best effort; it never changes the verdict */ }
  }
}

main()
  .catch((e) => {
    fail('unexpected', scrub(e?.stack || e?.message || e))
  })
  .finally(() => {
    const fails = results.filter((r) => r.state === 'FAIL').length
    const notRuns = results.filter((r) => r.state === 'NOT RUN').length
    const passes = results.filter((r) => r.state === 'PASS').length

    if (opts.json) {
      console.log(
        JSON.stringify(
          {
            base: opts.base,
            checks: results,
            passed: passes,
            failed: fails,
            notRun: notRuns,
            verdict: fails > 0 ? 'FAIL' : notRuns > 0 ? 'NOT ESTABLISHED' : 'PASS',
          },
          null,
          2,
        ),
      )
    } else {
      console.log(`\n${passes} passed, ${fails} failed, ${notRuns} not run`)
      if (fails > 0) console.log('VERDICT: FAIL')
      else if (notRuns > 0) console.log('VERDICT: NOT ESTABLISHED — a check that did not run is not a pass')
      else console.log('VERDICT: PASS')
    }
    process.exit(fails > 0 ? 1 : notRuns > 0 ? 2 : 0)
  })
