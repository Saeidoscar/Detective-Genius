import { describe, expect, it, vi } from 'vitest'
import {
  OnlineRefusal,
  OnlineTransport,
  createRoom,
  joinRoom,
  readRoom,
  refreshSession,
  removeMember,
  setReady,
  signInGuest,
  socketUrl,
  startMatch,
  supportsProtocol,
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

  it('patches both the saved nickname and avatar when the server profile differs', async () => {
    const { impl, calls } = fakeFetch([
      () =>
        json(
          {
            accountId: 'account-9',
            isGuest: true,
            profile: { nickname: '', avatarId: 'detective', locale: 'en' },
            accessToken: 'dga_new',
            accessExpiresAt: '2026-12-24T18:33:11.412Z',
            refreshToken: 'dgr_new',
            refreshExpiresAt: '2027-01-23T18:18:11.412Z',
            sessionId: 'session-1',
          },
          201,
        ),
      () => json({ nickname: 'Reem', avatarId: 'owl' }),
    ])

    await signInGuest('http://localhost:8080', { nickname: 'Reem', avatarId: 'owl', frameId: 'frame-brass', backdropId: 'bg-ink', titleId: 'title-archivist', signatureStyleId: 'sig-typewriter', fetchImpl: impl })

    expect(calls[1]?.url).toBe('http://localhost:8080/api/v1/me/profile')
    expect(calls[1]?.init?.method).toBe('PATCH')
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({ nickname: 'Reem', avatarId: 'owl', frameId: 'frame-brass', backdropId: 'bg-ink', titleId: 'title-archivist', signatureStyleId: 'sig-typewriter' })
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

    sockets[0]!.receive({ type: 'AUTHENTICATED', accountId: 'account-1', protocolVersion: 3 })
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

  it('delivers private letters and call signals only to the intended seat', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets } = build({fetchImpl:impl})
    const events: HostEvent[] = []
    const signals = vi.fn()
    const unsubscribe = transport.onSignal(signals)
    transport.subscribeHost({onView:()=>undefined,onEvents:list=>events.push(...list),onStatus:()=>undefined})
    expect(()=>transport.signal('player-2','ring')).toThrow('Offline')
    const connected=transport.connect()
    const socket=sockets[0]!
    socket.onopen?.({}); socket.receive({type:'AUTHENTICATED'}); await connected
    socket.receive({type:'STATE',matchId:'match-1',stateVersion:1,view:wireView()})
    for (const frame of [
      {type:'LETTER',playerId:'player-2',recipientId:'another',text:'private'},
      {type:'LETTER',playerId:'player-2',text:'no destination'},
      {type:'CHAT',playerId:'player-2',recipientId:'player-1',text:'not public'},
      {type:'LETTER',playerId:'player-2',recipientId:'player-1',text:4},
      {type:'CALL',playerId:'player-1',recipientId:'player-2',text:'echo'},
    ]) socket.receive(frame)
    expect(events).toEqual([]); expect(signals).not.toHaveBeenCalled()
    socket.receive({type:'LETTER',playerId:'player-2',recipientId:'player-1',text:'private'})
    socket.receive({type:'LETTER',playerId:'player-1',recipientId:'player-2',text:'outgoing'})
    socket.receive({type:'CALL',playerId:'player-2',recipientId:'player-1',text:'ring'})
    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({senderId:'player-2',recipientId:'player-1',text:'private'})
    expect(signals).toHaveBeenCalledWith('player-2','ring')
    unsubscribe(); socket.receive({type:'CALL',playerId:'player-2',recipientId:'player-1',text:'end'})
    expect(signals).toHaveBeenCalledTimes(1)
    transport.signal('player-2','ring')
    expect(socket.frames().at(-1)).toEqual({type:'CALL',recipientId:'player-2',text:'ring'})
    expect(()=>transport.signal('stranger','ring')).toThrow('Offline')
    await transport.sendIntent({type:'chat',to:'player-2',text:'secret'})
    expect(socket.frames().at(-1)).toEqual({type:'LETTER',recipientId:'player-2',text:'secret'})
    transport.close()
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

describe('the room routes', () => {
  const wireRoom = {
    room: { code: 'K7QM2X', status: 'WAITING', visibility: 'CODE', capacity: 6, protocolVersion: 1 },
    members: [
      {
        accountId: 'account-1',
        nickname: 'Reem',
        avatarId: 'owl',
        role: 'OWNER',
        ready: false,
        joinedAt: '2026-12-24T18:00:00Z',
        isConnected: true,
      },
      {
        accountId: 'account-2',
        nickname: 'Dara',
        role: 'PLAYER',
        ready: true,
        joinedAt: '2026-12-24T18:01:00Z',
        isConnected: false,
      },
      { accountId: null, nickname: 'ghost' },
    ],
  }

  it('opens a room, joins one, reads one, and marks this seat ready — each with the bearer token', async () => {
    const { impl, calls } = fakeFetch([
      () => json(wireRoom, 201),
      () => json(wireRoom),
      () => json(wireRoom),
      () => json(wireRoom),
    ])
    const session = credentials()

    const created = await createRoom('http://localhost:8080', session, { fetchImpl: impl, capacity: 6 })
    const joined = await joinRoom('http://localhost:8080', session, 'K7QM2X', { fetchImpl: impl })
    const read = await readRoom('http://localhost:8080', session, 'K7QM2X', { fetchImpl: impl })
    const ready = await setReady('http://localhost:8080', session, 'K7QM2X', true, { fetchImpl: impl })

    expect(calls.map((call) => `${call.init?.method} ${call.url}`)).toEqual([
      'POST http://localhost:8080/api/v1/rooms',
      'POST http://localhost:8080/api/v1/rooms/K7QM2X/join',
      'GET http://localhost:8080/api/v1/rooms/K7QM2X',
      'PATCH http://localhost:8080/api/v1/rooms/K7QM2X/me',
    ])
    for (const call of calls) {
      expect((call.init?.headers as Record<string, string>).Authorization).toBe('Bearer dga_token')
    }
    expect(JSON.parse(String(calls[3]?.init?.body))).toEqual({ ready: true })
    // A member with no id is dropped rather than rendered as a seat nobody can be.
    expect(created.members.map((member) => member.accountId)).toEqual(['account-1', 'account-2'])
    expect(joined.code).toBe('K7QM2X')
    expect(read.members[0]?.role).toBe('OWNER')
    expect(ready.members[1]?.ready).toBe(true)
    // Presence is the server's answer, read as it arrives and never inferred here.
    expect(read.members.map((member) => member.isConnected)).toEqual([true, false])
    // The saved avatar is part of the member projection when the server sends it.
    expect(read.members[0]?.avatarId).toBe('owl')
  })

  it("removes a player on the host's behalf, and refuses to pretend it worked", async () => {
    const { impl, calls } = fakeFetch([
      () => json(wireRoom),
      () =>
        json(
          { error: { code: 'ROOM_FORBIDDEN', message: 'Only the host can remove a player.' } },
          403,
        ),
    ])
    const session = credentials()

    const after = await removeMember('http://localhost:8080', session, 'K7QM2X', 'account-2', {
      fetchImpl: impl,
    })

    expect(calls.map((call) => `${call.init?.method} ${call.url}`)).toEqual([
      'DELETE http://localhost:8080/api/v1/rooms/K7QM2X/members/account-2',
    ])
    expect((calls[0]?.init?.headers as Record<string, string>).Authorization).toBe('Bearer dga_token')
    // A removal is not a ban: the server's room still names the seats that remain.
    expect(after.members.map((member) => member.accountId)).toEqual(['account-1', 'account-2'])

    // A player who tries it gets the server's own sentence, in its own words.
    const refusal = await removeMember('http://localhost:8080', session, 'K7QM2X', 'account-1', {
      fetchImpl: impl,
    }).catch((error: unknown) => error)
    expect(refusal).toBeInstanceOf(OnlineRefusal)
    expect((refusal as OnlineRefusal).code).toBe('ROOM_FORBIDDEN')
    expect((refusal as OnlineRefusal).message).toBe('Only the host can remove a player.')
  })

  it('starts the case and parses the first projection', async () => {
    const { impl, calls } = fakeFetch([
      () =>
        json({
          matchId: 'match-1',
          playerId: 'player-1',
          stateVersion: 1,
          outcome: 'started',
          view: wireView(),
        }, 201),
    ])

    const started = await startMatch('http://localhost:8080', credentials(), 'K7QM2X', { fetchImpl: impl })

    expect(calls[0]?.url).toBe('http://localhost:8080/api/v1/rooms/K7QM2X/start')
    expect(started.matchId).toBe('match-1')
    expect(started.stateVersion).toBe(1)
    expect(started.view.phase).toBe('QUESTION_CREATION')
  })

  it('refuses a body it cannot read instead of inventing a room', async () => {
    const { impl } = fakeFetch([() => json({ room: { status: 'WAITING' } }), () => json({ matchId: 'm' })])
    const session = credentials()

    const badRoom = await readRoom('http://localhost:8080', session, 'K7QM2X', { fetchImpl: impl }).catch(
      (error: unknown) => error,
    )
    const badStart = await startMatch('http://localhost:8080', session, 'K7QM2X', { fetchImpl: impl }).catch(
      (error: unknown) => error,
    )

    expect((badRoom as OnlineRefusal).code).toBe('BAD_RESPONSE')
    expect((badStart as OnlineRefusal).code).toBe('BAD_RESPONSE')
  })

  it('renews a session, and refuses a renewal the server did not really make', async () => {
    const { impl } = fakeFetch([
      () =>
        json({
          accountId: 'account-1',
          accessToken: 'dga_new',
          accessExpiresAt: '2026-12-24T19:00:00.000Z',
          refreshToken: 'dgr_new',
        }),
      () => json({ accessToken: 'dga_only' }),
    ])

    const renewed = await refreshSession('http://localhost:8080', credentials(), { fetchImpl: impl })
    expect(renewed.accessToken).toBe('dga_new')
    expect(renewed.accessExpiresAt).toBe(Date.parse('2026-12-24T19:00:00.000Z'))

    const broken = await refreshSession('http://localhost:8080', credentials(), { fetchImpl: impl }).catch(
      (error: unknown) => error,
    )
    expect((broken as OnlineRefusal).code).toBe('BAD_RESPONSE')
  })

  it('knows which projection protocol it can render', () => {
    expect(supportsProtocol([3])).toBe(true)
    expect(supportsProtocol([2])).toBe(false)
  })
})

describe('OnlineTransport behaviour a happy path never reaches', () => {
  function build(fetchImpl: typeof fetch) {
    const sockets: FakeSocket[] = []
    const clock = fakeScheduler()
    const transport = new OnlineTransport({
      baseUrl: 'http://localhost:8080',
      code: 'K7QM2X',
      credentials: credentials(),
      fetchImpl,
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

  async function authenticated(fetchImpl: typeof fetch) {
    const built = build(fetchImpl)
    const connected = built.transport.connect()
    built.sockets[0]!.onopen?.({})
    built.sockets[0]!.receive({ type: 'AUTHENTICATED' })
    await connected
    return built
  }

  it('routes a chat line and a heartbeat to frames, and refuses to post a room action as an intent', async () => {
    const { impl, calls } = fakeFetch([])
    const { transport, sockets } = await authenticated(impl)

    await expect(transport.sendIntent({ type: 'chat', text: 'secret', to: 'p2' }))
      .rejects.toMatchObject({ code: 'PRIVATE_UNAVAILABLE' })
    expect(JSON.stringify(sockets[0])).not.toContain('secret')
    await transport.sendIntent({ type: 'chat', text: 'the lamp was lit twice' })
    await transport.sendIntent({ type: 'heartbeat' })
    await expect(transport.sendIntent({ type: 'start' })).rejects.toMatchObject({ code: 'NOT_A_MATCH_INTENT' })
    await expect(transport.sendIntent({ type: 'ready', isReady: true })).rejects.toMatchObject({
      code: 'NOT_A_MATCH_INTENT',
    })

    expect(sockets[0]!.frames().slice(-2)).toEqual([
      { type: 'CHAT', text: 'the lamp was lit twice' },
      { type: 'PING' },
    ])
    // Nothing above was a POST: room actions are room routes, and chat is a frame.
    expect(calls).toHaveLength(0)
  })

  it('ignores the older interface\'s `leave` and publishes a MatchView to a plain subscriber', async () => {
    const { impl, calls } = fakeFetch([])
    const { transport, sockets } = await authenticated(impl)
    const phases: string[] = []
    transport.subscribe((view) => phases.push(view.phase))

    transport.send({ type: 'leave' })
    expect(calls).toHaveLength(0)

    sockets[0]!.receive({ type: 'STATE', stateVersion: 1, view: wireView({ phase: 'INVESTIGATION' }) })

    expect(phases).toEqual(['investigation'])
  })

  it('surfaces a frame-level refusal without closing the connection', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets } = await authenticated(impl)
    const events: HostEvent[] = []
    transport.subscribeHost({ onView: () => undefined, onEvents: (list) => events.push(...list), onStatus: () => undefined })

    sockets[0]!.receive({ type: 'ERROR', code: 'MATCH_REJECTED', message: 'a question is too short' })

    expect(events).toContainEqual({
      type: 'error',
      code: 'MATCH_REJECTED',
      message: 'a question is too short',
    })
    expect(sockets[0]!.closed).toBe(false)
  })

  it('backs off when the server says `rate_limited` instead of giving up', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets, clock } = await authenticated(impl)
    const statuses: string[] = []
    transport.subscribeStatus((status) => statuses.push(status))

    sockets[0]!.receive({ type: 'CLOSED', reason: 'rate_limited' })

    expect(statuses).toEqual(['unstable'])
    // A retry is scheduled (the ping timer is pending too, which is why the delay is asserted).
    expect(clock.pending.some((entry) => !entry.cancelled && entry.ms === 10)).toBe(true)
  })

  it('stops for good when the token is not acceptable, rather than looping on it', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets, clock } = await authenticated(impl)
    const statuses: string[] = []
    const events: HostEvent[] = []
    transport.subscribeStatus((status) => statuses.push(status))
    transport.subscribeHost({ onView: () => undefined, onEvents: (list) => events.push(...list), onStatus: () => undefined })

    sockets[0]!.receive({ type: 'CLOSED', reason: 'auth_failed' })
    sockets[0]!.onclose?.({})

    expect(statuses).toEqual(['offline'])
    expect(events).toContainEqual({ type: 'closed', reason: 'auth_failed' })
    expect(clock.pending.filter((entry) => !entry.cancelled)).toHaveLength(0)
  })

  it('reports a socket that cannot be opened at all', async () => {
    const { impl } = fakeFetch([])
    const transport = new OnlineTransport({
      baseUrl: 'http://localhost:8080',
      code: 'K7QM2X',
      credentials: credentials(),
      fetchImpl: impl,
      socketFactory: () => {
        throw new Error('blocked by the browser')
      },
    })

    await expect(transport.connect()).rejects.toMatchObject({ code: 'UNREACHABLE' })
  })

  it('ignores a frame that is not JSON, and one that is not text', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets } = await authenticated(impl)
    const views: HostView[] = []
    transport.subscribeHost({ onView: (view) => views.push(view), onEvents: () => undefined, onStatus: () => undefined })

    sockets[0]!.onmessage?.({ data: 'not json at all' })
    sockets[0]!.onmessage?.({ data: new ArrayBuffer(4) })

    expect(views).toHaveLength(0)
  })

  it('refuses a stale intent with the server\'s own code, and keeps listening', async () => {
    const { impl } = fakeFetch([
      () => json({ error: { code: 'MATCH_STALE_STATE', message: 'the match moved to 7' } }, 409),
    ])
    const { transport } = await authenticated(impl)

    const failure = await transport.sendIntent({ type: 'skipWill' }).catch((error: unknown) => error)

    expect((failure as OnlineRefusal).code).toBe('MATCH_STALE_STATE')
    expect((failure as OnlineRefusal).message).toBe('the match moved to 7')
  })

  it('closes cleanly: a pending reconnect is cancelled and the socket is shut', async () => {
    const { impl } = fakeFetch([])
    const { transport, sockets, clock } = await authenticated(impl)

    sockets[0]!.onclose?.({})
    expect(clock.pending.filter((entry) => !entry.cancelled)).toHaveLength(1)

    transport.close()

    expect(clock.pending.filter((entry) => !entry.cancelled)).toHaveLength(0)
  })
})

describe('the parsers, at their edges', () => {
  it('refuses a body that is not JSON at all, naming the status it saw', async () => {
    const impl = (async () => new Response('not json', { status: 500 })) as unknown as typeof fetch

    const failure = await readRoom('http://localhost:8080', credentials(), 'K7QM2X', { fetchImpl: impl }).catch(
      (error: unknown) => error,
    )

    expect((failure as OnlineRefusal).code).toBe('HTTP_500')
    expect((failure as OnlineRefusal).message).toBe('the server answered 500')
  })

  it('accepts a room whose members list is missing, and seats with no optional fields', async () => {
    const impl = (async () =>
      new Response(JSON.stringify({ room: { code: 'K7QM2X' }, members: [{ accountId: 'account-9' }, 'junk'] }), {
        status: 200,
      })) as unknown as typeof fetch

    const room = await readRoom('http://localhost:8080', credentials(), 'K7QM2X', { fetchImpl: impl })

    expect(room.status).toBe('')
    expect(room.capacity).toBe(0)
    // A server that predates presence says nothing, and "not connected" is the safe reading.
    expect(room.members).toEqual([
      { accountId: 'account-9', nickname: '', avatarId: '', frameId: null, backdropId: null, titleId: null, signatureStyleId: null, role: 'PLAYER', ready: false, isConnected: false },
    ])
  })

  it('falls back to the view\'s own ids when the start body omits them', async () => {
    const impl = (async () =>
      new Response(JSON.stringify({ view: wireView() }), { status: 201 })) as unknown as typeof fetch

    const started = await startMatch('http://localhost:8080', credentials(), 'K7QM2X', { fetchImpl: impl })

    expect(started.matchId).toBe('')
    expect(started.playerId).toBe('player-1')
    expect(started.stateVersion).toBe(1)
  })

  it('falls back to a nominal expiry when the server sends no usable date', async () => {
    const impl = (async () =>
      new Response(JSON.stringify({ accountId: 'a', accessToken: 'dga_x', refreshToken: 'dgr_x' }), {
        status: 201,
      })) as unknown as typeof fetch
    const before = Date.now()

    const session = await signInGuest('http://localhost:8080', { fetchImpl: impl, nickname: '  Reem  ' })

    expect(session.nickname).toBe('Reem')
    expect(session.accessExpiresAt).toBeGreaterThanOrEqual(before + 14 * 60_000)
  })

  it('names a guest from the profile when no nickname was asked for, and a default when even that is absent', async () => {
    const withProfile = (async () =>
      new Response(
        JSON.stringify({
          accountId: 'a',
          accessToken: 'dga_x',
          refreshToken: 'dgr_x',
          profile: { nickname: 'Detective-3F2A' },
        }),
        { status: 201 },
      )) as unknown as typeof fetch
    const withoutProfile = (async () =>
      new Response(JSON.stringify({ accountId: 'a', accessToken: 'dga_x', refreshToken: 'dgr_x' }), { status: 201 })) as unknown as typeof fetch

    expect((await signInGuest('http://localhost:8080', { fetchImpl: withProfile })).nickname).toBe('Detective-3F2A')
    expect((await signInGuest('http://localhost:8080', { fetchImpl: withoutProfile })).nickname).toBe('Detective')
  })

  it('builds a socket URL from a bare host, because people type those', () => {
    expect(socketUrl('localhost:8080')).toBe('localhost:8080/api/v1/ws')
  })

  it('omits the optional will fields a client did not set', () => {
    expect(
      toServerIntent({ type: 'will', willType: 'INFER_SOMETHING', payloadText: 'a hunch', isSelfInference: true }),
    ).toEqual({
      type: 'SUBMIT_WILL',
      willType: 'INFER_SOMETHING',
      payloadText: 'a hunch',
      isSelfInference: true,
    })
  })
})
