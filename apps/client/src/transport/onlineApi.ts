import {
  parseHostView,
  toMatchView,
  type HostChatEvent,
  type HostEvent,
  type HostIntent,
  type HostLink,
  type HostTransportEvents,
  type HostView,
} from './hostApi'
import type { ConnectionState, MatchIntent, MatchTransport, MatchView } from './types'

/**
 * The online transport: `/api/v1` over HTTP and one socket at `/api/v1/ws`.
 *
 * This is the second implementation of `HostLink` — the on-device pass-the-phone table
 * (`LocalPassAndPlayHost`) and the server. The screens cannot tell them apart, which is the
 * point: a rule cannot end up implemented once per transport if no transport contains one.
 * Everything the screens render arrives as a `HostView`, parsed by the same defensive parser,
 * from the same engine projection (`WireEncoding.encodeView`).
 *
 * Three things are genuinely different from the local host, and they are why this file exists:
 *
 *  1. **Identity is a session, not a room join.** A guest signs in once
 *     (`POST /auth/guest`) and the token travels in a header. It is never in a URL and never in a
 *     `VITE_*` variable. When it expires the client refreshes **once**; a second 401 is a refusal,
 *     not a retry (a refresh token presented twice is treated as theft by the server).
 *  2. **The socket is the state, and HTTP is the action.** `STATE` frames carry the same projection
 *     as `GET /match`; intents still go over HTTP because that is the route that answers with an
 *     outcome and a version. The client therefore never has to know whether a peer is on the socket.
 *  3. **A close has a reason.** `CLOSED {reason}` is the part a client can rely on (a WebSocket
 *     close code is best-effort by specification), and the three that matter are decisions:
 *     `match_over` (keep the final view, stop), `rate_limited` (back off, retry), and
 *     `auth_required`/`auth_failed` (refresh once, then give up honestly).
 */

/**
 * The engine protocol this client renders. 3 since the guess economy changed: a
 * server on 2 would send a ledger whose numbers mean the older arithmetic, so the
 * honest answer is to refuse it and say so rather than draw the wrong allowance.
 */
export const ONLINE_PROTOCOL = 3
/** Where a `npm run dev` client points when nobody says otherwise. */
export const DEFAULT_ONLINE_API = 'http://localhost:8080'
export const ONLINE_UNSTABLE_AFTER_FAILURES = 2
export const ONLINE_OFFLINE_AFTER_FAILURES = 5
export const ONLINE_MAX_BACKOFF_MS = 8000
/** Well inside the server's 15 s ping and 40 s timeout. */
export const ONLINE_PING_INTERVAL_MS = 10_000
export const SOCKET_PATH = '/api/v1/ws'

/** A refusal from the API, in the server's own vocabulary. */
export class OnlineRefusal extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(message)
    this.name = 'OnlineRefusal'
  }
}

/**
 * The tokens a guest session is worth.
 *
 * Held in memory by the store, and — only for the online door's own tab-scoped record — written to
 * `sessionStorage` so a reload lands on the same seat (`ONL-17`, and the argument in
 * `state/onlineResume.ts`). Never `localStorage`, never a cookie this client cannot clear.
 */
export interface OnlineCredentials {
  readonly accountId: string
  readonly nickname: string
  readonly accessToken: string
  readonly refreshToken: string
  /** Epoch ms, from `accessExpiresAt`. Used to refresh *before* a request fails. */
  readonly accessExpiresAt: number
  /**
   * Epoch ms, from `refreshExpiresAt`. The server always sends it; absent only when the response was
   * not one this parser understood, in which case a rememberer must not guess a lifetime.
   */
  readonly refreshExpiresAt?: number | null
}

export interface OnlineMember {
  readonly accountId: string
  readonly nickname: string
  readonly avatarId: string
  /** Equipped cosmetic frame/backdrop ids from the saved profile, when the server projects them. */
  readonly frameId: string | null
  readonly backdropId: string | null
  /** Equipped title (badge) and signature style (hand/typography), when projected. */
  readonly titleId: string | null
  readonly signatureStyleId: string | null
  readonly role: 'OWNER' | 'PLAYER'
  readonly ready: boolean
  /**
   * Presence as the server can see it: this account holds a socket subscribed to the room's current
   * match, in the process that answered. A waiting room has no match, so it is `false` for everybody
   * — a poll is not presence. The field is always present on the wire (`ONLINE_API.md`), and absent
   * here only if the server predates Phase 8, in which case "not connected" is the safe reading.
   */
  readonly isConnected: boolean
}

export interface OnlineRoom {
  readonly code: string
  readonly status: string
  readonly capacity: number
  readonly members: readonly OnlineMember[]
}

export interface OnlineStarted {
  readonly matchId: string
  readonly playerId: string
  readonly stateVersion: number
  readonly view: HostView
}

// ------------------------------------------------------------------- parsing

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function bool(value: unknown): boolean {
  return value === true
}

/** `2026-12-24T18:18:11.412Z` -> epoch ms, or null if it is not a date. */
function instant(value: unknown): number | null {
  const text = str(value)
  if (text === null) return null
  const parsed = Date.parse(text)
  return Number.isFinite(parsed) ? parsed : null
}

function parseMember(raw: unknown): OnlineMember | null {
  const row = asRecord(raw)
  const accountId = row ? str(row.accountId) : null
  if (!row || accountId === null) return null
  return {
    accountId,
    nickname: str(row.nickname) ?? '',
    avatarId: str(row.avatarId) ?? '',
    frameId: str(row.frameId),
    backdropId: str(row.backdropId),
    titleId: str(row.titleId),
    signatureStyleId: str(row.signatureStyleId),
    role: row.role === 'OWNER' ? 'OWNER' : 'PLAYER',
    ready: bool(row.ready),
    isConnected: bool(row.isConnected),
  }
}

function parseRoom(raw: unknown): OnlineRoom | null {
  const root = asRecord(raw)
  if (!root) return null
  // Ktor RoomDto is flat. Older fixtures and adapters wrap the room metadata.
  const room = asRecord(root.room) ?? root
  const code = str(room.code)
  if (code === null) return null
  const members = Array.isArray(root.members) ? root.members : []
  return {
    code,
    status: str(room.status) ?? '',
    capacity: num(room.capacity) ?? 0,
    members: members
      .map(parseMember)
      .filter((member): member is OnlineMember => member !== null),
  }
}

// --------------------------------------------------------------------- HTTP

export interface RequestOptions {
  readonly fetchImpl?: typeof fetch
  readonly now?: () => number
}

interface Answer {
  readonly status: number
  readonly body: unknown
  readonly retryAfterSeconds: number | null
}

async function onlineRequest(
  baseUrl: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  options: RequestOptions & { readonly token?: string; readonly body?: unknown },
): Promise<Answer> {
  const fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args))
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token !== undefined) headers.Authorization = `Bearer ${options.token}`

  // `exactOptionalPropertyTypes` is on, so `body` is omitted rather than set to undefined:
  // a GET with `body: undefined` is a different object to `fetch` than a GET with no body.
  const init: RequestInit = { method, headers }
  if (options.body !== undefined) init.body = JSON.stringify(options.body)

  const controller = new AbortController()
  init.signal = controller.signal
  init.redirect = 'error'
  const deadline = setTimeout(() => controller.abort(), 15000)
  let response: Response
  let text: string
  try {
    response = await fetchImpl(`${baseUrl.replace(/\/+$/, '')}${path}`, init)
    text = await response.text()
  } catch {
    // The browser could not reach the server at all: a refusal with its own code so the
    // screens can say "cannot reach the server" instead of showing a raw TypeError.
    throw new OnlineRefusal('UNREACHABLE', 'the server could not be reached', 0)
  } finally {
    clearTimeout(deadline)
  }
  let body: unknown = null
  if (text !== '') {
    try {
      body = JSON.parse(text) as unknown
    } catch {
      body = null
    }
  }

  const retryAfterRaw = response.headers.get('retry-after')
  const retryAfterSeconds = retryAfterRaw === null ? null : Number(retryAfterRaw)
  return {
    status: response.status,
    body,
    retryAfterSeconds: retryAfterSeconds !== null && Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : null,
  }
}

/** The server's one error envelope: `{"error":{"code","message"}}`. */
function refusalFrom(answer: Answer): OnlineRefusal {
  const error = asRecord(asRecord(answer.body)?.error)
  const code = error ? str(error.code) : null
  const message = error ? str(error.message) : null
  return new OnlineRefusal(
    code ?? `HTTP_${answer.status}`,
    message ?? `the server answered ${answer.status}`,
    answer.status,
    answer.retryAfterSeconds,
  )
}

function expectOk(answer: Answer): unknown {
  if (answer.status < 200 || answer.status >= 300) throw refusalFrom(answer)
  return answer.body
}

/** A guest account: the first thing any client does, and the only unauthenticated POST. */
export async function signInGuest(
  baseUrl: string,
  options: RequestOptions & {
    readonly nickname?: string
    readonly avatarId?: string | undefined
    /** `''` clears the cosmetic server-side; `undefined` leaves it alone. */
    readonly frameId?: string | null | undefined
    readonly backdropId?: string | null | undefined
    readonly titleId?: string | null | undefined
    readonly signatureStyleId?: string | null | undefined
    readonly deviceLabel?: string
  } = {},
): Promise<OnlineCredentials> {
  const answer = await onlineRequest(baseUrl, 'POST', '/api/v1/auth/guest', {
    ...options,
    body: {
      deviceLabel: options.deviceLabel ?? 'web client',
      locale: 'en',
    },
  })
  const body = asRecord(expectOk(answer))
  const accountId = body ? str(body.accountId) : null
  const accessToken = body ? str(body.accessToken) : null
  const refreshToken = body ? str(body.refreshToken) : null
  const expiresAt = body ? instant(body.accessExpiresAt) : null
  const refreshExpiresAt = body ? instant(body.refreshExpiresAt) : null
  const profile = body ? asRecord(body.profile) : null
  if (!body || accountId === null || accessToken === null || refreshToken === null) {
    throw new OnlineRefusal('BAD_RESPONSE', 'the server did not issue a session', answer.status)
  }
  const nickname = options.nickname?.trim()
  const patch: {
    nickname?: string
    avatarId?: string
    frameId?: string
    backdropId?: string
    titleId?: string
    signatureStyleId?: string
  } = {
    ...(nickname && nickname !== profile?.nickname ? { nickname } : {}),
    ...(options.avatarId && options.avatarId !== profile?.avatarId ? { avatarId: options.avatarId } : {}),
  }
  // Frame/backdrop/title/signature-style are the profile cosmetics the backend
  // stores. An empty string clears one (a visibility choice); absent leaves alone.
  for (const field of ['frameId', 'backdropId', 'titleId', 'signatureStyleId'] as const) {
    const desired = options[field]
    if (desired === undefined) continue
    const wanted = desired ?? ''
    const current = profile?.[field]
    const currentValue = typeof current === 'string' && current !== '' ? current : ''
    if (wanted !== currentValue) patch[field] = wanted
  }
  if (Object.keys(patch).length > 0) {
    expectOk(await onlineRequest(baseUrl, 'PATCH', '/api/v1/me/profile', {
      ...options, token: accessToken, body: patch,
    }))
  }
  return {
    accountId,
    nickname: nickname || (profile ? str(profile.nickname) ?? 'Detective' : 'Detective'),
    accessToken,
    refreshToken,
    accessExpiresAt: expiresAt ?? (options.now?.() ?? Date.now()) + 15 * 60 * 1000,
    refreshExpiresAt,
  }
}

/** Exchanges a refresh token for a new pair. The old one dies here; presenting it twice revokes. */
export async function refreshSession(
  baseUrl: string,
  credentials: OnlineCredentials,
  options: RequestOptions = {},
): Promise<OnlineCredentials> {
  const answer = await onlineRequest(baseUrl, 'POST', '/api/v1/auth/refresh', {
    ...options,
    body: { refreshToken: credentials.refreshToken },
  })
  const body = asRecord(expectOk(answer))
  const accessToken = body ? str(body.accessToken) : null
  const refreshToken = body ? str(body.refreshToken) : null
  const expiresAt = body ? instant(body.accessExpiresAt) : null
  const refreshExpiresAt = body ? instant(body.refreshExpiresAt) : null
  if (!body || accessToken === null || refreshToken === null) {
    throw new OnlineRefusal('BAD_RESPONSE', 'the server did not renew the session', answer.status)
  }
  return {
    ...credentials,
    accessToken,
    refreshToken,
    accessExpiresAt: expiresAt ?? (options.now?.() ?? Date.now()) + 15 * 60 * 1000,
    refreshExpiresAt: refreshExpiresAt ?? credentials.refreshExpiresAt ?? null,
  }
}

export async function createRoom(
  baseUrl: string,
  credentials: OnlineCredentials,
  options: RequestOptions & { readonly capacity?: number } = {},
): Promise<OnlineRoom> {
  const answer = await onlineRequest(baseUrl, 'POST', '/api/v1/rooms', {
    ...options,
    token: credentials.accessToken,
    body: options.capacity === undefined ? {} : { capacity: options.capacity },
  })
  const room = parseRoom(expectOk(answer))
  if (room === null) throw new OnlineRefusal('BAD_RESPONSE', 'the server did not describe the room', answer.status)
  return room
}

export async function joinRoom(
  baseUrl: string,
  credentials: OnlineCredentials,
  code: string,
  options: RequestOptions = {},
): Promise<OnlineRoom> {
  const answer = await onlineRequest(baseUrl, 'POST', `/api/v1/rooms/${encodeURIComponent(code)}/join`, {
    ...options,
    token: credentials.accessToken,
  })
  const room = parseRoom(expectOk(answer))
  if (room === null) throw new OnlineRefusal('BAD_RESPONSE', 'the server did not describe the room', answer.status)
  return room
}

export async function readRoom(
  baseUrl: string,
  credentials: OnlineCredentials,
  code: string,
  options: RequestOptions = {},
): Promise<OnlineRoom> {
  const answer = await onlineRequest(baseUrl, 'GET', `/api/v1/rooms/${encodeURIComponent(code)}`, {
    ...options,
    token: credentials.accessToken,
  })
  const room = parseRoom(expectOk(answer))
  if (room === null) throw new OnlineRefusal('BAD_RESPONSE', 'the server did not describe the room', answer.status)
  return room
}

/**
 * The host removes a player. `DELETE …/members/{accountId}`.
 *
 * A removal is not a ban: the seat frees up and the player may rejoin, which is what a table wants
 * when somebody tapped the wrong row. The server decides who may do this — this function asks and
 * renders the answer, and the screen's owner-only button is an affordance, never the rule.
 */
export async function removeMember(
  baseUrl: string,
  credentials: OnlineCredentials,
  code: string,
  accountId: string,
  options: RequestOptions = {},
): Promise<OnlineRoom> {
  const answer = await onlineRequest(
    baseUrl,
    'DELETE',
    `/api/v1/rooms/${encodeURIComponent(code)}/members/${encodeURIComponent(accountId)}`,
    { ...options, token: credentials.accessToken },
  )
  const room = parseRoom(expectOk(answer))
  if (room === null) throw new OnlineRefusal('BAD_RESPONSE', 'the server did not describe the room', answer.status)
  return room
}

export async function setReady(
  baseUrl: string,
  credentials: OnlineCredentials,
  code: string,
  ready: boolean,
  options: RequestOptions = {},
): Promise<OnlineRoom> {
  const answer = await onlineRequest(baseUrl, 'PATCH', `/api/v1/rooms/${encodeURIComponent(code)}/me`, {
    ...options,
    token: credentials.accessToken,
    body: { ready },
  })
  const room = parseRoom(expectOk(answer))
  if (room === null) throw new OnlineRefusal('BAD_RESPONSE', 'the server did not describe the room', answer.status)
  return room
}

export async function startMatch(
  baseUrl: string,
  credentials: OnlineCredentials,
  code: string,
  options: RequestOptions = {},
): Promise<OnlineStarted> {
  const answer = await onlineRequest(baseUrl, 'POST', `/api/v1/rooms/${encodeURIComponent(code)}/start`, {
    ...options,
    token: credentials.accessToken,
  })
  const body = asRecord(expectOk(answer))
  const view = body ? parseHostView(body.view) : null
  if (!body || view === null) {
    throw new OnlineRefusal('BAD_RESPONSE', 'the server did not describe the match', answer.status)
  }
  return {
    matchId: str(body.matchId) ?? '',
    playerId: str(body.playerId) ?? view.playerId,
    stateVersion: num(body.stateVersion) ?? 1,
    view,
  }
}

// ------------------------------------------------------------------ intents

/**
 * A `HostIntent` in the server's vocabulary — or null when the intent is not an HTTP one.
 *
 * Kept pure and exported so the mapping is testable without a socket: a wrong field name here is
 * a `400 INVALID_BODY` in production, and the table in `ONLINE_API.md` is the contract.
 */
export function toServerIntent(intent: HostIntent): Record<string, unknown> | null {
  switch (intent.type) {
    case 'exchange':
      return { type:'EXCHANGE', action:intent.action, targetPlayerId:intent.targetPlayerId,
        exchangeMatch:intent.exchangeMatch, ...(intent.exchangeId ? {exchangeId:intent.exchangeId} : {}) }
    case 'questions':
      return { type: 'SUBMIT_QUESTIONS', questions: intent.questions }
    case 'answers':
      return { type: 'SUBMIT_ANSWERS', answers: intent.answers }
    case 'guess': {
      const body: Record<string, unknown> = { type: 'SUBMIT_GUESS', challengeType: intent.challengeType }
      if (intent.suspectId !== undefined) body.singleSuspectId = intent.suspectId
      if (intent.suspectPair !== undefined) body.suspectPair = intent.suspectPair
      return body
    }
    case 'accuseJoker':
      return { type: 'SUBMIT_JOKER_IDENTIFICATION', accusedPlayerId: intent.accusedPlayerId }
    case 'will':
      return {
        type: 'SUBMIT_WILL',
        willType: intent.willType,
        payloadText: intent.payloadText,
        ...(intent.targetPlayerId === undefined ? {} : { targetPlayerId: intent.targetPlayerId }),
        ...(intent.isSelfInference === undefined ? {} : { isSelfInference: intent.isSelfInference }),
      }
    case 'skipWill':
      return { type: 'SKIP_WILL' }
    // Room-level and socket-only intents are not HTTP requests; the caller decides.
    case 'ready':
    case 'start':
    case 'chat':
    case 'heartbeat':
      return null
  }
}

// ------------------------------------------------------------------- socket

/** The slice of `WebSocket` this client uses, so a test can hand it a fake. */
export interface SocketLike {
  send(data: string): void
  close(code?: number, reason?: string): void
  onopen: ((event: unknown) => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: ((event: unknown) => void) | null
  onerror: ((event: unknown) => void) | null
}

export interface OnlineTransportOptions {
  readonly hand?: () => string
  readonly baseUrl: string
  readonly code: string
  readonly credentials: OnlineCredentials
  readonly fetchImpl?: typeof fetch
  /** Injection seam for tests; production opens a real `WebSocket`. */
  readonly socketFactory?: (url: string) => SocketLike
  readonly reconnectBaseMs?: number
  readonly pingIntervalMs?: number
  /**
   * Called after every silent refresh, with the rotated pair.
   *
   * A refresh token presented twice is treated as theft, so anything that remembered the old one has
   * to be told: without this hook the stored record would replay a spent token on the next reload and
   * lose the session it was meant to keep (`ONL-17`).
   */
  readonly onCredentials?: (credentials: OnlineCredentials) => void
  readonly scheduler?: {
    setTimeout: (handler: () => void, ms: number) => unknown
    clearTimeout: (handle: unknown) => void
  }
}

/** The token is a frame field, never a query parameter: URLs end up in logs. */
export function socketUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, '')
  if (trimmed.startsWith('https://')) return `wss://${trimmed.slice('https://'.length)}${SOCKET_PATH}`
  if (trimmed.startsWith('http://')) return `ws://${trimmed.slice('http://'.length)}${SOCKET_PATH}`
  return trimmed + SOCKET_PATH
}

/**
 * The online host link: HTTP for actions, a socket for state.
 *
 * It publishes `HostView`s exactly like the local host, so every game screen works unchanged. It
 * also implements `MatchTransport` (the older, thinner interface); both views come from the
 * same frame.
 */
export class OnlineTransport implements MatchTransport, HostLink {
  playerId: string | null = null

  readonly serverEcho = true
  private receiveSignal: ((sender: string, text: string) => void) | undefined

  onSignal(handler: (sender: string, text: string) => void) {
    this.receiveSignal = handler
    return () => { if (this.receiveSignal === handler) this.receiveSignal = undefined }
  }

  signal(recipientId: string, text: string) {
    if (!this.socket || !this.lastView?.players.some(p => p.id === recipientId)) throw Error('Offline')
    this.socket.send(JSON.stringify({ type: 'CALL', recipientId, text }))
  }

  private readonly viewListeners = new Set<(view: MatchView) => void>()
  private readonly statusListeners = new Set<(status: ConnectionState) => void>()
  private hostListeners: HostTransportEvents | null = null
  private socket: SocketLike | null = null
  private closed = false
  private refreshing: Promise<void> | null = null
  /** Set while a reconnect is pending, so `close()` can cancel it. */
  private reconnectHandle: unknown = null
  private pingHandle: unknown = null
  private failures = 0
  private status: ConnectionState = 'connected'
  private credentials: OnlineCredentials
  private version = -1
  private lastView: HostView | null = null
  private readonly socketFactory: (url: string) => SocketLike
  private readonly setTimeoutImpl: (handler: () => void, ms: number) => unknown
  private readonly clearTimeoutImpl: (handle: unknown) => void

  constructor(private readonly options: OnlineTransportOptions) {
    this.credentials = options.credentials
    const factory = options.socketFactory
    if (factory) {
      this.socketFactory = factory
    } else {
      this.socketFactory = (url) => new WebSocket(url) as unknown as SocketLike
    }
    const scheduler = options.scheduler ?? {
      setTimeout: (handler, ms) => globalThis.setTimeout(handler, ms),
      clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
    }
    this.setTimeoutImpl = scheduler.setTimeout
    this.clearTimeoutImpl = scheduler.clearTimeout
  }

  get roomCode(): string {
    return this.options.code
  }

  get baseUrl(): string {
    return this.options.baseUrl
  }

  /** Opens the socket and authenticates. Resolves once the server has accepted the token. */
  async connect(): Promise<void> {
    await this.openSocket()
  }

  subscribe(onView: (view: MatchView) => void): () => void {
    this.viewListeners.add(onView)
    return () => this.viewListeners.delete(onView)
  }

  subscribeStatus(onStatus: (status: ConnectionState) => void): () => void {
    this.statusListeners.add(onStatus)
    return () => this.statusListeners.delete(onStatus)
  }

  subscribeHost(handlers: HostTransportEvents): () => void {
    this.hostListeners = handlers
    return () => {
      if (this.hostListeners === handlers) this.hostListeners = null
    }
  }

  /**
   * The older interface's intents (`ready`, `start`, `leave`) as well as the host's.
   *
   * `leave` has no online equivalent on this link — leaving a room is a room route and closing
   * the socket — so it is ignored here rather than sent as something the server would refuse.
   */
  send(intent: HostIntent | MatchIntent): void {
    if (!('type' in intent) || intent.type === 'leave') return
    void this.sendIntent(intent).catch(() => undefined)
  }

  /** Sends one intent, resolving with the projection it produced. Throws `OnlineRefusal`. */
  async sendIntent(intent: HostIntent, retry = true): Promise<HostView | null> {
    if (this.closed) throw new OnlineRefusal('CLOSED', 'This connection has ended.', 0)
    if (intent.type === 'chat') {
      if (intent.to !== undefined && !this.lastView?.players.some(p => p.id === intent.to && p.id !== this.playerId)) {
        throw new OnlineRefusal('PRIVATE_UNAVAILABLE', 'Private chat is unavailable on this server.', 0)
      }
      if (!this.socket) throw new OnlineRefusal('OFFLINE', 'Reconnect before chatting.', 0)
      this.socket.send(JSON.stringify(intent.to === undefined
        ? { type: 'CHAT', text: intent.text }
        : { type: 'LETTER', hand:this.options.hand?.(), recipientId: intent.to, text: intent.text }))
      return this.lastView
    }
    if (intent.type === 'heartbeat') {
      this.sendFrame({ type: 'PING' })
      return this.lastView
    }
    if (intent.type === 'ready' || intent.type === 'start') {
      // Room-level, and the lobby screen calls the room routes directly: a Start sent as an
      // intent would be a second way to start a match, with its own bugs.
      throw new OnlineRefusal('NOT_A_MATCH_INTENT', `${intent.type} is a room action`, 0)
    }

    const body = toServerIntent(intent)
    if (body === null) throw new OnlineRefusal('NOT_A_MATCH_INTENT', intent.type, 0)

    if (this.options.hand && (intent.type === 'questions' || intent.type === 'answers')) body.hand = this.options.hand()
    // Tie a guess to the board that was visible when the player tapped.
    if (this.version >= 0 && (intent.type === 'exchange' || intent.type === 'guess' || intent.type === 'accuseJoker')) {
      body.expectedVersion = this.version
    }
    const answer = await onlineRequest(
      this.baseUrl,
      'POST',
      `/api/v1/rooms/${encodeURIComponent(this.options.code)}/match/intents`,
      { body, token: this.credentials.accessToken, ...this.requestOptions() },
    )
    if (answer.status === 401 && retry) {
      await this.refreshCredentials()
      return this.sendIntent(intent, false)
    }
    const raw = asRecord(expectOk(answer))
    const view = raw ? parseHostView(raw.view) : null
    if (view !== null) this.publish(view, num(raw?.stateVersion))
    return view
  }

  close(): void {
    this.closed = true
    this.stopPing()
    if (this.reconnectHandle !== null) {
      this.clearTimeoutImpl(this.reconnectHandle)
      this.reconnectHandle = null
    }
    const socket = this.socket
    this.socket = null
    if (socket !== null) {
      socket.onopen = null
      socket.onmessage = null
      socket.onclose = null
      socket.onerror = null
      socket.close(1000, 'client closed')
    }
    this.viewListeners.clear()
    this.statusListeners.clear()
    this.hostListeners = null
  }

  // --- the socket's own protocol -------------------------------------------

  private requestOptions(): RequestOptions {
    return this.options.fetchImpl ? { fetchImpl: this.options.fetchImpl } : {}
  }

  private openSocket(): Promise<void> {
    return new Promise((resolve, reject) => {
      const url = socketUrl(this.baseUrl)
      let socket: SocketLike
      try {
        socket = this.socketFactory(url)
      } catch {
        reject(new OnlineRefusal('UNREACHABLE', 'the socket could not be opened', 0))
        return
      }
      this.socket = socket
      let settled = false

      socket.onopen = () => {
        this.sendFrame({ type: 'AUTH', accessToken: this.credentials.accessToken })
      }
      socket.onmessage = (event) => {
        if (this.closed || socket !== this.socket) return
        const frame = this.parseFrame(event.data)
        if (frame === null) return
        const type = str(frame.type)
        if (type === 'AUTHENTICATED') {
          this.sendFrame({ type: 'SUBSCRIBE', code: this.options.code })
          this.bumpFailures(true)
          this.startPing()
          if (!settled) {
            settled = true
            resolve()
          }
          return
        }
        this.handleFrame(frame, type)
      }
      socket.onerror = () => {
        if (!settled) {
          settled = true
          reject(new OnlineRefusal('UNREACHABLE', 'the socket failed', 0))
        }
      }
      socket.onclose = () => {
        if (!settled) {
          settled = true
          reject(new OnlineRefusal('UNREACHABLE', 'the socket closed before authenticating', 0))
        }
        if (this.socket !== socket) return
        this.socket = null
        if (this.closed) return
        this.onDrop()
      }
    })
  }

  private parseFrame(data: unknown): Record<string, unknown> | null {
    if (typeof data !== 'string') return null
    try {
      return asRecord(JSON.parse(data) as unknown)
    } catch {
      return null
    }
  }

  private handleFrame(frame: Record<string, unknown>, type: string | null): void {
    switch (type) {
      case 'STATE': {
        const view = parseHostView(frame.view)
        if (view !== null) this.publish(view, num(frame.stateVersion))
        return
      }
      case 'CALL':
      case 'LETTER':
      case 'CHAT': {
        const recipientId = str(frame.recipientId)
        if (type !== 'CHAT') {
          if (!recipientId || !this.playerId || (this.playerId !== recipientId && this.playerId !== frame.playerId)) return
        } else if (recipientId !== null) return
        const playerId = str(frame.playerId)
        const text = str(frame.text)
        if (playerId === null || text === null) return
        if (type === 'CALL') {
          if (recipientId === this.playerId) this.receiveSignal?.(playerId, text)
          return
        }
        const at = num(frame.at) ?? Date.now()
        const event: HostChatEvent = {
          type: 'chat',
          id: `${playerId}:${at}:${text.length}`,
          senderId: playerId,
          senderNickname: str(frame.nickname) ?? '',
          recipientId,
          ...(typeof frame.hand === "string" ? {hand:frame.hand} : {}),
          text,
          timestamp: at,
        }
        this.hostListeners?.onEvents([event as HostEvent])
        return
      }
      case 'PONG':
        this.bumpFailures(true)
        return
      case 'ERROR':
        // A refusal that keeps the connection open (an intent the engine rejected over the
        // socket, a bad frame). It is the caller's sentence to show, already translated.
        this.hostListeners?.onEvents([
          { type: 'error', code: str(frame.code) ?? 'ERROR', message: str(frame.message) ?? '' },
        ])
        return
      case 'CLOSED': {
        const reason = str(frame.reason) ?? 'subscription_ended'
        this.onClosedByServer(reason)
        return
      }
      default:
        return
    }
  }

  private onClosedByServer(reason: string): void {
    // A finished match is a fact, not a failure: keep the last view (it is final) and stop.
    if (reason === 'match_over' || reason === 'subscription_ended') {
      this.closed = true
      this.stopPing()
      this.hostListeners?.onEvents([{ type: 'closed', reason }])
      this.setStatus('offline')
      return
    }
    if (reason === 'rate_limited') {
      // The server is telling us to slow down, not that we are wrong: back off and retry.
      this.setStatus('unstable')
      this.scheduleReconnect()
      return
    }
    // auth_required / auth_failed / FRAME_TOO_LARGE: retrying the same token cannot help.
    this.closed = true
    this.stopPing()
    this.setStatus('offline')
    this.hostListeners?.onEvents([{ type: 'closed', reason }])
  }

  private onDrop(): void {
    this.stopPing()
    this.bumpFailures(false)
    // Offline describes the banner. Wi-Fi can return after a long interruption.
    this.scheduleReconnect()
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectHandle !== null) return
    const base = this.options.reconnectBaseMs ?? 500
    const delay = Math.min(base * 2 ** Math.max(0, this.failures - 1), ONLINE_MAX_BACKOFF_MS)
    this.reconnectHandle = this.setTimeoutImpl(() => {
      this.reconnectHandle = null
      void this.reconnect().catch(() => this.scheduleReconnect())
    }, delay)
  }

  private async reconnect(): Promise<void> {
    if (this.closed) return
    // The token may have died while the link was down; refresh before re-authenticating so a
    // reconnect does not spend a round trip on a request certain to be refused.
    if (Date.now() > this.credentials.accessExpiresAt - 30_000) {
      await this.refreshCredentials()
    }
    if (!this.closed && this.socket === null) await this.openSocket()
  }

  private refreshCredentials(): Promise<void> {
    // A reconnect and an intent must never spend the same rotating token twice.
    this.refreshing ??= refreshSession(this.baseUrl, this.credentials, this.requestOptions())
      .then((credentials) => {
        if (this.closed) return
        this.credentials = credentials
        this.options.onCredentials?.(credentials)
      })
      .finally(() => { this.refreshing = null })
    return this.refreshing
  }

  private sendFrame(frame: Record<string, unknown>): void {
    const socket = this.socket
    if (socket === null) return
    try {
      socket.send(JSON.stringify(frame))
    } catch {
      // A send on a closing socket throws in some browsers; the close handler will reconnect.
    }
  }

  private startPing(): void {
    this.stopPing()
    const interval = this.options.pingIntervalMs ?? ONLINE_PING_INTERVAL_MS
    this.pingHandle = this.setTimeoutImpl(() => {
      this.pingHandle = null
      this.sendFrame({ type: 'PING' })
      this.startPing()
    }, interval)
  }

  private stopPing(): void {
    if (this.pingHandle !== null) {
      this.clearTimeoutImpl(this.pingHandle)
      this.pingHandle = null
    }
  }

  private bumpFailures(healthy: boolean): void {
    if (healthy) {
      this.failures = 0
      this.setStatus('connected')
      return
    }
    this.failures += 1
    if (this.failures >= ONLINE_OFFLINE_AFTER_FAILURES) this.setStatus('offline')
    else if (this.failures >= ONLINE_UNSTABLE_AFTER_FAILURES) this.setStatus('unstable')
  }

  private setStatus(status: ConnectionState): void {
    if (this.status === status) return
    this.status = status
    this.statusListeners.forEach((listener) => listener(status))
  }

  private publish(view: HostView, version: number | null): void {
    if (this.closed || (version !== null && version < this.version)) return
    if (version !== null) this.version = version
    this.lastView = view
    this.playerId = view.playerId
    this.bumpFailures(true)
    this.hostListeners?.onView(view)
    const match = toMatchView(view)
    this.viewListeners.forEach((listener) => listener(match))
  }
}

/** The version this client understands. A server that speaks another one is a clean refusal. */
export function supportsProtocol(serverVersions: readonly number[]): boolean {
  return serverVersions.includes(ONLINE_PROTOCOL)
}

export async function leaveRoom(base: string, credentials: OnlineCredentials, code: string): Promise<void> {
  expectOk(await onlineRequest(base, 'POST', '/api/v1/rooms/' + encodeURIComponent(code) + '/leave', {
    token: credentials.accessToken,
  }))
}

export interface Listing {
  code: string
  name: string
  host?: string
  count: number
  capacity: number
  language: string
  locked: boolean
}
export interface Desk {
  action: 'join' | 'create'
  name?: string
  language?: string
  listed?: boolean
  password?: string
  capacity?: number
  code?: string
}
export async function browse(base: string): Promise<Listing[]> {
  const data = expectOk(await onlineRequest(base, 'GET', '/api/v1/desk', {}))
  if (!Array.isArray(data)) throw new Error('Invalid directory')
  return data
    .filter(r => r && typeof r.name === 'string' && typeof r.code === 'string'
      && typeof r.count === 'number' && typeof r.capacity === 'number')
    .map(r => ({
      code: r.code as string,
      name: r.name as string,
      ...(typeof r.host === 'string' && r.host !== '' ? { host: r.host } : {}),
      count: r.count as number,
      capacity: r.capacity as number,
      language: typeof r.language === 'string' ? r.language : 'en',
      locked: r.locked === true,
    }))
}
export async function deskRequest(base: string, session: OnlineCredentials, request: Desk): Promise<OnlineRoom> {
  const { action, ...body } = request
  const answer = await onlineRequest(base, 'POST', '/api/v1/desk/' + action, {token:session.accessToken, body})
  const room = parseRoom(expectOk(answer))
  if (!room) throw new OnlineRefusal('BAD_RESPONSE', 'Invalid room', answer.status)
  return room
}

export type SalonAction = {kind:'poll'} | {kind:'seat'; seat:number} | {kind:'letter'|'call';to:string;text:string}
export interface SalonMessage { from:string; to:string; text:string }
export interface SalonSnapshot {
  seats: Record<string,number>
  letters: SalonMessage[]
  signals: SalonMessage[]
}

export async function salonRequest(address:string, credentials:OnlineCredentials, code:string, body:SalonAction): Promise<SalonSnapshot> {
  const reply=asRecord(expectOk(await onlineRequest(address,'POST','/api/v1/rooms/'+encodeURIComponent(code)+'/salon',{
    token:credentials.accessToken,body
  })))
  const map=asRecord(reply?.seats)
  if(!map || !Array.isArray(reply?.letters) || !Array.isArray(reply.signals)) throw Error('Invalid lobby response')
  const seats:Record<string,number>={}
  for(const [id,n] of Object.entries(map)) {
    if(typeof n==='number' && Number.isInteger(n) && n>=1 && n<=20) seats[id]=n
  }
  function message(row: unknown): row is SalonMessage {
    const m=asRecord(row)
    return !!m && typeof m.from==='string' && typeof m.to==='string' && typeof m.text==='string'
  }
  return {seats,letters:reply.letters.filter(message),signals:reply.signals.filter(message)}
}
