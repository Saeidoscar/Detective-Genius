#!/usr/bin/env node
// A stub of the backend's wire contract, used only to self-test the smoke test.
//
//   node scripts/rel01/fixtures/stub-server.mjs --port 18080 --mode good
//   node scripts/rel01/fixtures/stub-server.mjs --port 18080 --mode bad
//
// This is NOT evidence about the real backend — it shares no code with it and
// speaks the same shapes by hand from docs/online/ONLINE_API.md. Its purpose is
// narrower and still worth having: `scripts/rel01/selftest.sh` runs the smoke test
// against `good` and requires a pass, then against `bad` and requires a failure.
// That proves the smoke test can fail — a probe never shown to fail is a probe
// that may simply always pass.
//
// `bad` misbehaves in the three ways a deploy actually does: readiness reports a
// database that is not there, the socket accepts the upgrade but never answers
// AUTH, and the room route 500s.
'use strict'

import http from 'node:http'
import crypto from 'node:crypto'

const args = process.argv.slice(2)
let port = 18080
let mode = 'good'
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--port') port = Number(args[++i])
  else if (args[i] === '--mode') mode = args[++i]
}

const good = mode !== 'bad'
const accounts = new Map()
const rooms = new Map()
const sockets = new Set()

const json = (res, status, body, headers = {}) => {
  const text = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json', ...headers })
  res.end(text)
}

const token = (prefix) => `${prefix}_${crypto.randomBytes(18).toString('base64url')}`
const accountFor = (req) => {
  const auth = req.headers.authorization || ''
  const m = /^Bearer (\S+)$/.exec(auth)
  return m ? accounts.get(m[1]) : undefined
}

const readBody = (req) =>
  new Promise((resolve) => {
    let data = ''
    req.on('data', (c) => {
      data += c
      if (data.length > 1_000_000) req.destroy()
    })
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {})
      } catch {
        resolve(null)
      }
    })
  })

// --- minimal RFC 6455 server side (text frames only) --------------------------
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

function encodeFrame(text) {
  const payload = Buffer.from(text, 'utf8')
  const len = payload.length
  let header
  if (len < 126) {
    header = Buffer.from([0x81, len])
  } else if (len < 65536) {
    header = Buffer.alloc(4)
    header[0] = 0x81
    header[1] = 126
    header.writeUInt16BE(len, 2)
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x81
    header[1] = 127
    header.writeBigUInt64BE(BigInt(len), 2)
  }
  return Buffer.concat([header, payload])
}

function onUpgrade(req, socket) {
  const key = req.headers['sec-websocket-key']
  if (!key) {
    socket.destroy()
    return
  }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64')
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  )
  const state = { authed: false, socket, buffer: Buffer.alloc(0) }
  sockets.add(state)
  if (!good) {
    // `bad`: the upgrade succeeds and nothing is ever answered — the failure mode a
    // proxy with buffering on, or a server whose frame loop is broken, produces.
    socket.on('close', () => sockets.delete(state))
    socket.on('error', () => sockets.delete(state))
    return
  }
  socket.on('data', (chunk) => {
    state.buffer = Buffer.concat([state.buffer, chunk])
    for (;;) {
      const frame = takeFrame(state.buffer)
      if (!frame) return
      state.buffer = state.buffer.subarray(frame.consumed)
      if (frame.opcode === 0x8) {
        socket.end()
        sockets.delete(state)
        return
      }
      if (frame.opcode === 0x9) {
        socket.write(Buffer.from([0x8a, 0x00]))
        continue
      }
      if (frame.opcode !== 0x1) continue
      let msg
      try {
        msg = JSON.parse(frame.text)
      } catch {
        socket.write(encodeFrame(JSON.stringify({ type: 'ERROR', code: 'INVALID_JSON', message: 'strict JSON' })))
        continue
      }
      handleFrame(state, msg)
    }
  })
  socket.on('close', () => sockets.delete(state))
  socket.on('error', () => sockets.delete(state))

  setTimeout(() => {
    if (state.authed) return
    socket.write(encodeFrame(JSON.stringify({ type: 'ERROR', code: 'AUTH_REQUIRED', message: 'AUTH within 5 s' })))
    socket.write(encodeFrame(JSON.stringify({ type: 'CLOSED', reason: 'auth_required' })))
    socket.end(Buffer.from([0x88, 0x02, 0x03, 0xf0])) // 1008
  }, 1200)
}

function takeFrame(buf) {
  if (buf.length < 2) return null
  const opcode = buf[0] & 0x0f
  const masked = (buf[1] & 0x80) !== 0
  let len = buf[1] & 0x7f
  let offset = 2
  if (len === 126) {
    if (buf.length < 4) return null
    len = buf.readUInt16BE(2)
    offset = 4
  } else if (len === 127) {
    if (buf.length < 10) return null
    len = Number(buf.readBigUInt64BE(2))
    offset = 10
  }
  const maskLen = masked ? 4 : 0
  if (buf.length < offset + maskLen + len) return null
  const mask = masked ? buf.subarray(offset, offset + 4) : null
  const payload = Buffer.from(buf.subarray(offset + maskLen, offset + maskLen + len))
  if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4]
  return { opcode, text: payload.toString('utf8'), consumed: offset + maskLen + len }
}

function handleFrame(state, msg) {
  if (msg.type === 'AUTH') {
    const acct = accounts.get(msg.accessToken)
    if (!acct) {
      state.socket.write(encodeFrame(JSON.stringify({ type: 'ERROR', code: 'SESSION_INVALID', message: 'no session' })))
      state.socket.write(encodeFrame(JSON.stringify({ type: 'CLOSED', reason: 'auth_failed' })))
      return
    }
    state.authed = true
    state.accountId = acct.accountId
    state.socket.write(encodeFrame(JSON.stringify({ type: 'AUTHENTICATED', accountId: acct.accountId, protocolVersion: 3 })))
    return
  }
  if (!state.authed) {
    state.socket.write(encodeFrame(JSON.stringify({ type: 'ERROR', code: 'AUTH_REQUIRED', message: 'send AUTH first' })))
    return
  }
  if (msg.type === 'SUBSCRIBE') {
    const room = rooms.get(msg.code)
    if (!room) {
      state.socket.write(encodeFrame(JSON.stringify({ type: 'ERROR', code: 'NOT_FOUND', message: 'no such room' })))
      return
    }
    if (room.status !== 'IN_MATCH') {
      // The real server's answer for a waiting room: there is no match to subscribe to.
      state.socket.write(encodeFrame(JSON.stringify({ type: 'ERROR', code: 'NO_MATCH', message: 'waiting rooms have no match' })))
      return
    }
    state.socket.write(encodeFrame(JSON.stringify({ type: 'SUBSCRIBED', matchId: room.matchId, stateVersion: 1 })))
    return
  }
  if (msg.type === 'PING') {
    state.socket.write(encodeFrame(JSON.stringify({ type: 'PONG' })))
  }
}

// --- HTTP ---------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)
  const path = url.pathname
  const method = req.method

  if (method === 'GET' && path === '/health/live') return json(res, 200, { status: 'alive' })
  if (method === 'GET' && path === '/health/ready')
    return good
      ? json(res, 200, { status: 'ready', checks: { database: 'ok' } })
      : json(res, 503, { status: 'not-ready', checks: { database: 'unreachable' } })

  if (method === 'GET' && path === '/api/v1/meta')
    return json(res, 200, {
      service: 'detective-genius-backend',
      apiVersion: 'v1',
      protocolVersions: [3],
      buildVersion: good ? 'stub-good' : 'stub-bad',
      features: { guestAccounts: true, rooms: true, matches: true, realtime: good, matchHistory: false },
    })

  if (method === 'POST' && path === '/api/v1/auth/guest') {
    const body = (await readBody(req)) ?? {}
    const accountId = crypto.randomUUID()
    const accessToken = token('dga')
    const refreshToken = token('dgr')
    accounts.set(accessToken, { accountId })
    return json(res, 201, {
      accountId,
      isGuest: true,
      profile: { nickname: `Detective-${accountId.slice(0, 4).toUpperCase()}`, avatarId: 'detective', locale: body.locale || 'en' },
      accessToken,
      accessExpiresAt: new Date(Date.now() + 900_000).toISOString(),
      refreshToken,
      refreshExpiresAt: new Date(Date.now() + 2_592_000_000).toISOString(),
      sessionId: crypto.randomUUID(),
    })
  }

  if (method === 'GET' && path === '/api/v1/me') {
    const acct = accountFor(req)
    if (!acct) return json(res, 401, { code: 'UNAUTHENTICATED', message: 'bearer token required' })
    return json(res, 200, { accountId: acct.accountId, isGuest: true, profile: { nickname: 'Stub', avatarId: 'detective', locale: 'en' } })
  }

  if (method === 'POST' && path === '/api/v1/rooms') {
    const acct = accountFor(req)
    if (!acct) return json(res, 401, { code: 'UNAUTHENTICATED', message: 'bearer token required' })
    const body = (await readBody(req)) ?? {}
    const code = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6)
    const room = {
      code,
      status: 'WAITING',
      visibility: 'CODE',
      capacity: body.capacity ?? 6,
      protocolVersion: 3,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7_200_000).toISOString(),
      members: [{ accountId: acct.accountId, nickname: 'Stub', role: 'OWNER', ready: false, joinedAt: new Date().toISOString(), isConnected: false }],
      owner: acct.accountId,
    }
    rooms.set(code, room)
    const { owner, ...rest } = room
    return json(res, 201, rest)
  }

  let m = /^\/api\/v1\/rooms\/([A-Z0-9]+)\/join$/.exec(path)
  if (method === 'POST' && m) {
    if (!good) return json(res, 500, { code: 'INTERNAL', message: 'stub failure' })
    const acct = accountFor(req)
    if (!acct) return json(res, 401, { code: 'UNAUTHENTICATED', message: 'bearer token required' })
    const room = rooms.get(m[1])
    if (!room) return json(res, 404, { code: 'ROOM_NOT_FOUND', message: 'no such room' })
    if (!room.members.some((x) => x.accountId === acct.accountId)) {
      room.members.push({ accountId: acct.accountId, nickname: 'Stub2', role: 'PLAYER', ready: false, joinedAt: new Date().toISOString(), isConnected: false })
    }
    return json(res, 200, { code: room.code, status: room.status, members: room.members })
  }

  m = /^\/api\/v1\/rooms\/([A-Z0-9]+)\/close$/.exec(path)
  if (method === 'POST' && m) {
    const room = rooms.get(m[1])
    if (!room) return json(res, 404, { code: 'ROOM_NOT_FOUND', message: 'no such room' })
    room.status = 'CLOSED'
    return json(res, 200, { code: room.code, status: room.status })
  }

  m = /^\/api\/v1\/rooms\/([A-Z0-9]+)$/.exec(path)
  if (method === 'GET' && m) {
    const room = rooms.get(m[1])
    if (!room) return json(res, 404, { code: 'ROOM_NOT_FOUND', message: 'no such room' })
    const { owner, ...rest } = room
    return json(res, 200, rest)
  }

  return json(res, 404, { code: 'NOT_FOUND', message: `${method} ${path}` })
})

server.on('upgrade', (req, socket) => {
  if (!req.url.startsWith('/api/v1/ws')) {
    socket.destroy()
    return
  }
  onUpgrade(req, socket)
})

server.listen(port, '127.0.0.1', () => {
  console.log(`stub-server: ${mode} mode on http://127.0.0.1:${port}`)
})

const shutdown = () => {
  for (const s of sockets) {
    try { s.socket.destroy() } catch {}
  }
  server.close(() => process.exit(0))
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
