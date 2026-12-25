import { describe, expect, it, vi } from 'vitest'
import {
  OnlineRefusal,
  OnlineTransport,
  socketUrl,
  signInGuest,
  toServerIntent,
  type OnlineCredentials,
  type SocketLike,
} from '../transport/onlineApi'
import type { HostEvent, HostView } from '../transport/hostApi'

/**
 * The online client, against the documented `/api/v1` contract.
 *
 * The server side is proven by the Kotlin suites (`MatchSocketTest`, `MatchIntentHttpTest`,
 * `LocalServerTest`), which run the real engine on a real PostgreSQL. What this file owes is the
 * other half: that the *client* reads that contract correctly, including the parts a happy path
 * never reaches — a 429 with `Retry-After`, a `401` that must refresh **once**, a socket that drops,
 * and a `CLOSED match_over` that must not be retried.
 */

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })

interface Call {
  readonly url: string
  readonly init: RequestInit | undefined
}

function fakeFetch(responses: Array<() => Response | Promise<Response>>) {
  const calls: Call[] = []
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    const next = responses.shift()
    if (!next) throw new Error(`unexpected request: ${String(input)}`)
    return next()
  }) as unknown as typeof fetch
  return { impl, calls }
}

/** A wire projection, shaped like `WireEncoding.encodeView`. */
const wireView = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  playerId: 'player-1',
  phase: 'QUESTION_CREATION',
  roomPin: 'K7QM2X',
  hostPlayerId: 'player-1',
  players: [
    { id: 'player-1', nickname: 'Host', avatarId: 'detective', isReady: true, isHost: true, role: 'DETECTIVE' },
    { id: 'player-2', nickname: 'Guest', avatarId: 'owl', isReady: true, isHost: false, role: 'DETECTIVE' },
  ],
  roundState: {
    currentRound: 'ROUND_1',
    originalPlayerCount: 4,
    durationMinutes: 20,
    startedAtEpochMillis: 1_000,
    deadlineEpochMillis: 1_201_000,
    isResolved: false,
  },
  assignedQuestionsToAnswer: [],
  receivedPackages: [],
  publiclyRevealedPackages: [],
  solvedChallenges: [],
  mistakes: 0,
  remainingMistakes: 2,
  bonusMistakeAllowance: 0,
  hasCorrectlyIdentifiedJoker: false,
  isEliminated: false,
  eliminationReason: null,
  winnerPlayerId: null,
  gameWinnerType: 'NONE',
  gameEndReason: null,
  publishedWills: [],
  pendingWill: null,
  isJoker: false,
  ...overrides,
})

const credentials = (overrides: Partial<OnlineCredentials> = {}): OnlineCredentials => ({
  accountId: 'account-1',
  nickname: 'Host',
  accessToken: 'dga_token',
  refreshToken: 'dgr_token',
  accessExpiresAt: Date.now() + 10 * 60_000,
  ...overrides,
})

/** A socket the test drives by hand: nothing here is a browser. */
class FakeSocket implements SocketLike {
  readonly sent: string[] = []
  onopen: ((event: unknown) => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: ((event: unknown) => void) | null = null
  onerror: ((event: unknown) => void) | null = null
  closed = false

  send(data: string): void {
    this.sent.push(data)
  }

  close(): void {
    this.closed = true
  }

  /** What a server frame does to a client. */
  receive(frame: unknown): void {
    this.onmessage?.({ data: JSON.stringify(frame) })
  }

  frames(): Array<Record<string, unknown>> {
    return this.sent.map((line) => JSON.parse(line) as Record<string, unknown>)
  }
}

/** A scheduler whose timers only fire when the test says so. */
function fakeScheduler() {
  const pending: Array<{ handler: () => void; ms: number; cancelled: boolean }> = []
  return {
    scheduler: {
      setTimeout: (handler: () => void, ms: number) => {
        const entry = { handler, ms, cancelled: false }
        pending.push(entry)
        return entry
      },
      clearTimeout: (handle: unknown) => {
        const entry = handle as { cancelled: boolean } | null
        if (entry !== null) entry.cancelled = true
      },
    },
    pending,
    /** Fires the last scheduled timer that has not been cancelled. */
    runNext(): number {
      const entry = [...pending].reverse().find((candidate) => !candidate.cancelled)
      if (!entry) throw new Error('no pending timer')
      entry.cancelled = true
      entry.handler()
      return entry.ms
    },
  }
}

describe('toServerIntent', () => {
  it('translates every in-match intent into the documented body', () => {
    expect(toServerIntent({ type: 'questions', questions: ['a?', 'b?', 'c?'] })).toEqual({
      type: 'SUBMIT_QUESTIONS',
      questions: ['a?', 'b?', 'c?'],
    })
    expect(toServerIntent({ type: 'answers', answers: { q7: 'the butler' } })).toEqual({
      type: 'SUBMIT_ANSWERS',
      answers: { q7: 'the butler' },
    })
    expect(
      toServerIntent({ type: 'guess', challengeType: 'Q1_WHO_ANSWERED_MY_QUESTIONS', suspectId: 'p2' }),
    ).toEqual({
      type: 'SUBMIT_GUESS',
      challengeType: 'Q1_WHO_ANSWERED_MY_QUESTIONS',
      singleSuspectId: 'p2',
    })
    expect(toServerIntent({ type: 'guess', challengeType: 'Q2', suspectPair: ['p2', 'p3'] })).toEqual({
      type: 'SUBMIT_GUESS',
      challengeType: 'Q2',
      suspectPair: ['p2', 'p3'],
    })
    expect(toServerIntent({ type: 'accuseJoker', accusedPlayerId: 'p3' })).toEqual({
      type: 'SUBMIT_JOKER_IDENTIFICATION',
      accusedPlayerId: 'p3',
    })
    expect(
      toServerIntent({ type: 'will', willType: 'REVEAL_ONE_ANSWER', payloadText: 'say it', targetPlayerId: 'p2' }),
    ).toEqual({
      type: 'SUBMIT_WILL',
      willType: 'REVEAL_ONE_ANSWER',
      payloadText: 'say it',
      targetPlayerId: 'p2',
    })
    expect(toServerIntent({ type: 'skipWill' })).toEqual({ type: 'SKIP_WILL' })
  })

  it('does not invent an HTTP request for a room action or a socket-only intent', () => {
    // Ready/start are room routes, chat and heartbeat are frames: sending them as an intent
    // body would be a `400 INVALID_BODY` from a server that is behaving correctly.
    expect(toServerIntent({ type: 'ready', isReady: true })).toBeNull()
    expect(toServerIntent({ type: 'start' })).toBeNull()
    expect(toServerIntent({ type: 'chat', text: 'hello' })).toBeNull()
    expect(toServerIntent({ type: 'heartbeat' })).toBeNull()
  })
})

describe('signInGuest', () => {
  it('reads the session the server issues', async () => {
    const { impl, calls } = fakeFetch([
      () =>
        json(
          {
            accountId: 'account-9',
            isGuest: true,
            profile: { nickname: 'Detective-9F2A', avatarId: 'detective', locale: 'en' },
            accessToken: 'dga_new',
            accessExpiresAt: '2026-12-24T18:33:11.412Z',
            refreshToken: 'dgr_new',
            refreshExpiresAt: '2027-01-23T18:18:11.412Z',
            sessionId: 'session-1',
          },
          201,
        ),
    ])

    const session = await signInGuest('http://localhost:8080/', { fetchImpl: impl })

    expect(calls[0]?.url).toBe('http://localhost:8080/api/v1/auth/guest')
    expect(session.accountId).toBe('account-9')
    expect(session.nickname).toBe('Detective-9F2A')
    expect(session.accessToken).toBe('dga_new')
    expect(session.accessExpiresAt).toBe(Date.parse('2026-12-24T18:33:11.412Z'))
    // The token never travels in a URL, and sign-in carries no Authorization header.
    expect(String(calls[0]?.url)).not.toContain('dga_')
    expect((calls[0]?.init?.headers as Record<string, string>).Authorization).toBeUndefined()
  })

  it('turns the server envelope into a refusal with its code and status', async () => {
    const { impl } = fakeFetch([
      () => json({ error: { code: 'RATE_LIMITED', message: 'too many guests' } }, 429, { 'Retry-After': '42' }),
    ])

    const failure = await signInGuest('http://localhost:8080', { fetchImpl: impl }).catch(
      (error: unknown) => error,
    )

    expect(failure).toBeInstanceOf(OnlineRefusal)
    expect((failure as OnlineRefusal).code).toBe('RATE_LIMITED')
    expect((failure as OnlineRefusal).status).toBe(429)
    expect((failure as OnlineRefusal).retryAfterSeconds).toBe(42)
    expect((failure as OnlineRefusal).message).toBe('too many guests')
  })

  it('reports an unreachable server as such instead of throwing a TypeError', async () => {
    const impl = (async () => {
      throw new TypeError('failed to fetch')
    }) as unknown as typeof fetch

    const failure = await signInGuest('http://localhost:8080', { fetchImpl: impl }).catch(
      (error: unknown) => error,
    )

    expect((failure as OnlineRefusal).code).toBe('UNREACHABLE')
  })
})

describe('socketUrl', () => {
  it('speaks ws to an http server and wss to an https one', () => {
    expect(socketUrl('http://localhost:8080')).toBe('ws://localhost:8080/api/v1/ws')
    expect(socketUrl('https://play.example.com/')).toBe('wss://play.example.com/api/v1/ws')
  })
})

describe('OnlineTransport', () => {
  function build(overrides: {
    fetchImpl: typeof fetch
    expiresAt?: number
  }) {
    const sockets: FakeSocket[] = []
    const clock = fakeScheduler()
    const transport = new OnlineTransport({
      baseUrl: 'http://localhost:8080',
      code: 'K7QM2X',
      credentials: credentials(
        overrides.expiresAt === undefined ? {} : { accessExpiresAt: overrides.expiresAt },
      ),
      fetchImpl: overrides.fetchImpl,
      socketFactory: () => {
        const socket = new FakeSocket()
        sockets.push(socket)
        return socket
      },
      scheduler: clock.scheduler,
      reconnectBaseMs: 10,
    })
    return { transport, sockets, clock }
  }

  it('authenticates in the first frame, then subscribes, and publishes the projection', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets } = build({ fetchImpl: impl })
    const views: HostView[] = []
    transport.subscribeHost({ onView: (view) => views.push(view), onEvents: () => undefined, onStatus: () => undefined })

    const connected = transport.connect()
    sockets[0]!.onopen?.({})
    expect(sockets[0]!.frames()[0]).toEqual({ type: 'AUTH', accessToken: 'dga_token' })

    sockets[0]!.receive({ type: 'AUTHENTICATED', accountId: 'account-1', protocolVersion: 2 })
    await connected
    expect(sockets[0]!.frames()[1]).toEqual({ type: 'SUBSCRIBE', code: 'K7QM2X' })

    sockets[0]!.receive({ type: 'SUBSCRIBED', matchId: 'match-1', stateVersion: 1 })
    sockets[0]!.receive({
      type: 'STATE',
      matchId: 'match-1',
      stateVersion: 1,
      outcome: null,
      finished: false,
      view: wireView(),
    })

    expect(views).toHaveLength(1)
    expect(views[0]?.phase).toBe('QUESTION_CREATION')
    expect(views[0]?.playerId).toBe('player-1')
    expect(views[0]?.roundState?.currentRound).toBe('ROUND_1')
  })

  it('carries a chat frame as table talk, with the speaker the server named', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets } = build({ fetchImpl: impl })
    const events: HostEvent[] = []
    transport.subscribeHost({ onView: () => undefined, onEvents: (list) => events.push(...list), onStatus: () => undefined })

    const connected = transport.connect()
    sockets[0]!.onopen?.({})
    sockets[0]!.receive({ type: 'AUTHENTICATED' })
    await connected

    sockets[0]!.receive({
      type: 'CHAT',
      playerId: 'player-2',
      nickname: 'Guest',
      text: 'the lamp was lit twice',
      at: 1_700_000_000_000,
    })

    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      type: 'chat',
      senderId: 'player-2',
      senderNickname: 'Guest',
      text: 'the lamp was lit twice',
      recipientId: null,
    })
  })

  it('sends an in-match intent over HTTP with the bearer token and publishes the answer', async () => {
    const { impl, calls } = fakeFetch([
      () =>
        json({
          matchId: 'match-1',
          playerId: 'player-1',
          stateVersion: 2,
          outcome: 'questions_submitted',
          finished: false,
          view: wireView(),
        }),
    ])
    const { transport, sockets } = build({ fetchImpl: impl })
    const views: HostView[] = []
    transport.subscribeHost({ onView: (view) => views.push(view), onEvents: () => undefined, onStatus: () => undefined })

    const connected = transport.connect()
    sockets[0]!.onopen?.({})
    sockets[0]!.receive({ type: 'AUTHENTICATED' })
    await connected

    const view = await transport.sendIntent({ type: 'questions', questions: ['a?', 'b?', 'c?'] })

    expect(calls[0]?.url).toBe('http://localhost:8080/api/v1/rooms/K7QM2X/match/intents')
    expect(calls[0]?.init?.method).toBe('POST')
    expect((calls[0]?.init?.headers as Record<string, string>).Authorization).toBe('Bearer dga_token')
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
      type: 'SUBMIT_QUESTIONS',
      questions: ['a?', 'b?', 'c?'],
    })
    expect(view?.phase).toBe('QUESTION_CREATION')
    expect(views).toHaveLength(1)
  })

  it('refreshes exactly once when the access token has expired, then repeats the intent', async () => {
    const { impl, calls } = fakeFetch([
      () => json({ error: { code: 'SESSION_EXPIRED', message: 'the session has expired' } }, 401),
      () =>
        json(
          {
            accountId: 'account-1',
            accessToken: 'dga_fresh',
            accessExpiresAt: new Date(Date.now() + 900_000).toISOString(),
            refreshToken: 'dgr_fresh',
          },
          200,
        ),
      () => json({ matchId: 'match-1', playerId: 'player-1', stateVersion: 2, outcome: 'will_submitted', view: wireView() }),
    ])
    const { transport, sockets } = build({ fetchImpl: impl })
    transport.subscribeHost({ onView: () => undefined, onEvents: () => undefined, onStatus: () => undefined })

    const connected = transport.connect()
    sockets[0]!.onopen?.({})
    sockets[0]!.receive({ type: 'AUTHENTICATED' })
    await connected

    await transport.sendIntent({ type: 'skipWill' })

    expect(calls.map((call) => call.url)).toEqual([
      'http://localhost:8080/api/v1/rooms/K7QM2X/match/intents',
      'http://localhost:8080/api/v1/auth/refresh',
      'http://localhost:8080/api/v1/rooms/K7QM2X/match/intents',
    ])
    // The refresh token is the one that was exchanged, and the retry uses the new access token.
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({ refreshToken: 'dgr_token' })
    expect((calls[2]?.init?.headers as Record<string, string>).Authorization).toBe('Bearer dga_fresh')
  })

  it('re-authenticates after a drop, because a dropped socket is not a lost seat', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets, clock } = build({ fetchImpl: impl })
    const statuses: string[] = []
    transport.subscribeStatus((status) => statuses.push(status))

    const connected = transport.connect()
    sockets[0]!.onopen?.({})
    sockets[0]!.receive({ type: 'AUTHENTICATED' })
    await connected

    // One drop is not a degraded link: the transport retries quietly, and only a second
    // consecutive failure is what a player is told about (`ONLINE_UNSTABLE_AFTER_FAILURES`).
    sockets[0]!.onclose?.({})
    expect(statuses).toEqual([])

    clock.runNext()
    await vi.waitFor(() => expect(sockets).toHaveLength(2))
    sockets[1]!.onclose?.({})
    expect(statuses).toEqual(['unstable'])

    // And the retry authenticates again rather than assuming the old handshake still holds.
    clock.runNext()
    await vi.waitFor(() => expect(sockets).toHaveLength(3))
    sockets[2]!.onopen?.({})

    expect(sockets[2]!.frames()[0]).toEqual({ type: 'AUTH', accessToken: 'dga_token' })
  })

  it('does not retry a finished match: `match_over` is final', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets, clock } = build({ fetchImpl: impl })
    const events: HostEvent[] = []
    transport.subscribeHost({ onView: () => undefined, onEvents: (list) => events.push(...list), onStatus: () => undefined })

    const connected = transport.connect()
    sockets[0]!.onopen?.({})
    sockets[0]!.receive({ type: 'AUTHENTICATED' })
    await connected

    sockets[0]!.receive({ type: 'CLOSED', matchId: 'match-1', reason: 'match_over' })
    sockets[0]!.onclose?.({})

    expect(events).toContainEqual({ type: 'closed', reason: 'match_over' })
    // No timer was scheduled, so there is nothing to fire and nothing to reconnect.
    expect(clock.pending.filter((entry) => !entry.cancelled)).toHaveLength(0)
    expect(sockets).toHaveLength(1)
  })
})
