import { describe, expect, it, vi } from 'vitest'
import { HttpPollTransport, parseMatchView } from '../transport/HttpPollTransport'

/** Minimal fetch double that records calls and replays queued responses. */
function fakeFetch(responses: Array<() => Response>) {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = []
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    const next = responses.shift()
    if (!next) throw new Error('unexpected call')
    return next()
  }) as unknown as typeof fetch
  return { impl, calls }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const sessionToken = 'S'.repeat(43)

const hostPollBody = {
  status: 'ok',
  roomId: 'DG-PROTO',
  gameState: {
    phase: 'lobby',
    round: 1,
    players: [{ id: 'p1', nickname: 'Sherlock', avatarId: 'detective', isHost: true, isReady: true }],
  },
}

describe('HttpPollTransport', () => {
  it('adopts the server-assigned playerId instead of the one it sent', async () => {
    // The M4 prototype found /api/join ignores the client's id and assigns its own.
    const { impl } = fakeFetch([
      () => json({ status: 'ok', roomId: 'DG-PROTO', playerId: 'p_ASSIGNED', sessionToken, gameState: {} }),
      () => json(hostPollBody),
    ])
    const transport = new HttpPollTransport('http://host:8099', 'Browser', 10_000, impl)
    await transport.connect()
    expect(transport.assignedPlayerId).toBe('p_ASSIGNED')
    transport.close()
  })

  it('posts actions with the assigned id', async () => {
    const { impl, calls } = fakeFetch([
      () => json({ status: 'ok', roomId: 'DG-PROTO', playerId: 'p_ASSIGNED', sessionToken }),
      () => json(hostPollBody),
      () => json({ status: 'ok', roomId: 'DG-PROTO', gameState: hostPollBody.gameState }),
    ])
    const transport = new HttpPollTransport('http://host:8099', 'Browser', 10_000, impl)
    await transport.connect()
    transport.send({ type: 'ready', isReady: true })
    transport.close()

    const action = calls.find((c) => c.url.endsWith('/api/action'))
    const payload = JSON.parse(String(action?.init?.body))
    expect(payload.playerId).toBe('p_ASSIGNED')
    expect(payload.sessionToken).toBeUndefined()
    expect(new Headers(action?.init?.headers).get('Authorization')).toBe(`Bearer ${sessionToken}`)
    expect(payload.type).toBe('ready')
    expect(payload.payload).toEqual({ isReady: true })
  })

  it('fails loudly when the join response has no playerId', async () => {
    const { impl } = fakeFetch([() => json({ status: 'ok' })])
    const transport = new HttpPollTransport('http://host:8099', 'Browser', 10_000, impl)
    await expect(transport.connect()).rejects.toThrow(/playerId/)
  })

  it('throws if send() is called before connect()', () => {
    const transport = new HttpPollTransport('http://host:8099', 'Browser', 10_000)
    expect(() => transport.send({ type: 'start' })).toThrow(/before connect/)
  })

  it('polls with the assigned id and emits the parsed view', async () => {
    vi.useFakeTimers()
    const { impl, calls } = fakeFetch([
      () => json({ status: 'ok', roomId: 'DG-PROTO', playerId: 'p_ASSIGNED', sessionToken }),
      () => json(hostPollBody),
    ])
    const transport = new HttpPollTransport('http://host:8099', 'Browser', 50, impl)
    const seen: string[] = []
    transport.subscribe((view) => seen.push(`${view.phase}:${view.youId}`))
    await transport.connect()

    await vi.advanceTimersByTimeAsync(100)
    transport.close()
    vi.useRealTimers()

    const poll = calls.find((c) => c.url.includes('/api/poll?playerId=p_ASSIGNED'))
    expect(poll?.url).not.toContain(sessionToken)
    expect(new Headers(poll?.init?.headers).get('Authorization')).toBe(`Bearer ${sessionToken}`)
    expect(seen).toContain('lobby:p_ASSIGNED')
  })
})

describe('parseMatchView', () => {
  it('parses a real host payload', () => {
    const view = parseMatchView(hostPollBody, 'p1')
    expect(view?.phase).toBe('lobby')
    expect(view?.roomCode).toBe('DG-PROTO')
    expect(view?.players).toHaveLength(1)
    expect(view?.players[0]?.isReady).toBe(true)
  })

  it('rejects shapes it does not understand instead of inventing state', () => {
    expect(parseMatchView(null, 'p1')).toBeNull()
    expect(parseMatchView({}, 'p1')).toBeNull()
    expect(parseMatchView({ roomId: 'X', gameState: { phase: 'nonsense' } }, 'p1')).toBeNull()
    expect(parseMatchView({ gameState: { phase: 'lobby' } }, 'p1')).toBeNull() // no roomId
  })

  it('skips malformed players rather than crashing', () => {
    const view = parseMatchView(
      { roomId: 'R', gameState: { phase: 'lobby', players: [{ id: 'p1' }, { nickname: 'no id' }, 42] } },
      'p1',
    )
    expect(view?.players).toHaveLength(1)
  })

  it('reads V1 live state, whose field names differ from the Kotlin server', () => {
    // Shape taken from app/src/main/assets/www/index.html (realPlayers/avatar/
    // currentRound). A parser written against `players` alone silently produced
    // an empty lobby here.
    const v1LiveState = {
      roomId: 'DG-4829',
      hostIp: '192.168.43.1',
      hostPort: 8099,
      phase: 'investigation',
      currentRound: 2,
      realPlayers: [
        { id: 'p1', nickname: 'Sherlock', avatar: 'detective', isHost: true, isReady: true, wrongGuesses: 1, maxMistakes: 3 },
        { id: 'p2', nickname: 'Watson', avatar: 'owl', isHost: false, isReady: false, wrongGuesses: 0, maxMistakes: 3 },
      ],
    }
    const view = parseMatchView({ status: 'ok', roomId: 'DG-4829', gameState: v1LiveState }, 'p2')
    expect(view?.players).toHaveLength(2)
    expect(view?.players[1]?.avatarId).toBe('owl')
    expect(view?.round).toBe(2)
    // 1 wrong guess of 3 is not an elimination the client may compute.
    expect(view?.players[0]?.isEliminated).toBe(false)
  })

  it('never fabricates a timer', () => {
    const view = parseMatchView({ roomId: 'R', gameState: { phase: 'lobby' } }, 'p1')
    expect(view?.secondsLeft).toBeNull()
  })
})

/**
 * Link health and retry behaviour (register item CLI-7).
 *
 * A dropped poll used to be swallowed and the UI said nothing. These tests pin
 * the contract: the transport says what happened, retries with a growing delay,
 * and re-joins when the host no longer knows the player (ENG-2).
 */
describe('HttpPollTransport link health', () => {
  /** Answers by call number: join first, then whatever `poll` decides. */
  function scripted(join: () => Response, poll: (n: number) => Response) {
    let polls = 0
    const calls: string[] = []
    const impl = (async (input: RequestInfo | URL) => {
      const url = String(input)
      calls.push(url)
      if (url.endsWith('/api/join')) return join()
      if (url.includes('/api/poll')) {
        polls += 1
        return poll(polls)
      }
      return json({ status: 'ok' })
    }) as unknown as typeof fetch
    return { impl, calls, pollCount: () => polls }
  }

  const joinOk = () => json({ status: 'ok', roomId: 'DG-PROTO', playerId: 'p1', sessionToken })
  const pollOk = () => json(hostPollBody)
  const network = () => {
    throw new Error('network down')
  }

  it('reports unstable after two failures and offline after five', async () => {
    vi.useFakeTimers()
    const { impl } = scripted(joinOk, (n) => (n <= 5 ? network() : pollOk()))
    const transport = new HttpPollTransport('http://host:8099', 'B', 10, impl)
    const seen: string[] = []
    transport.subscribeStatus((status) => seen.push(status))

    await transport.connect()
    // Emitted eagerly on subscribe, so the screen never renders an unknown state.
    expect(seen[0]).toBe('connected')

    // Two failures: 10 ms apart, then the retry interval starts growing.
    await vi.advanceTimersByTimeAsync(60)
    expect(seen).toContain('unstable')
    expect(seen).not.toContain('offline')

    // Three more failures reach the offline threshold.
    await vi.advanceTimersByTimeAsync(300)
    expect(seen).toContain('offline')

    // A successful poll recovers the link, and the UI is told.
    await vi.advanceTimersByTimeAsync(2_000)
    expect(seen.at(-1)).toBe('connected')

    transport.close()
    vi.useRealTimers()
  })

  it('backs off instead of polling a host that has gone away', async () => {
    vi.useFakeTimers()
    const slow = scripted(joinOk, () => network())
    const transport = new HttpPollTransport('http://host:8099', 'B', 10, slow.impl)
    await transport.connect()

    // A fixed 10 ms interval would be six polls in 60 ms. With 10 -> 20 -> 40 ms
    // of backoff it is three.
    await vi.advanceTimersByTimeAsync(60)
    expect(slow.pollCount()).toBe(3)
    transport.close()

    // ... and the delay never grows past the cap, so recovery stays quick: a
    // 4 s interval capped at 8 s is ~25 polls in 200 s, not thousands.
    const capped = scripted(joinOk, () => network())
    const many = new HttpPollTransport('http://host:8099', 'B', 4_000, capped.impl)
    await many.connect()
    await vi.advanceTimersByTimeAsync(200_000)
    expect(capped.pollCount()).toBeLessThan(60)

    many.close()
    vi.useRealTimers()
  })

  it('re-joins once when the host answers 409', async () => {
    const joins: Array<{ body: Record<string, unknown>; headers: Headers }> = []
    const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/join')) {
        joins.push({
          body: JSON.parse(String(init?.body)) as Record<string, unknown>,
          headers: new Headers(init?.headers),
        })
        return json({ status: 'ok', roomId: 'DG', playerId: `p_${joins.length}`, sessionToken })
      }
      if (url.includes('/api/poll')) return json(hostPollBody)
      return json({ status: 'error', code: 'UNKNOWN_PLAYER' }, 409)
    }) as unknown as typeof fetch

    const transport = new HttpPollTransport('http://host:8099', 'B', 10_000, impl)
    await transport.connect()
    expect(joins).toHaveLength(1)
    expect(joins[0]?.body.sessionToken).toBeUndefined()
    expect(joins[0]?.headers.get('Authorization')).toBeNull()

    transport.send({ type: 'ready', isReady: true })
    await vi.waitFor(() => expect(joins).toHaveLength(2))
    expect(joins[1]?.body.sessionToken).toBeUndefined()
    expect(joins[1]?.headers.get('Authorization')).toBe(`Bearer ${sessionToken}`)
    // The new id from the second join is adopted, not the one we started with.
    expect(transport.assignedPlayerId).toBe('p_2')
    transport.close()
  })

  it('offers a previous id at join time but adopts the host’s answer', async () => {
    const bodies: Array<Record<string, unknown>> = []
    const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/join')) {
        bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
        // An old host ignores the id and assigns its own.
        return json({ status: 'ok', roomId: 'DG', playerId: 'p_FROM_HOST', sessionToken })
      }
      return json(hostPollBody)
    }) as unknown as typeof fetch

    const transport = new HttpPollTransport('http://host:8099', 'B', 10_000, impl, 'p_OLD')
    await transport.connect()
    expect(bodies[0]?.playerId).toBe('p_OLD')
    expect(transport.assignedPlayerId).toBe('p_FROM_HOST')
    transport.close()
  })
})

/**
 * Conditional polling (register item V-6, server half): the host can answer 304
 * when nothing changed, and that is a *success*, not a dropped poll.
 */
describe('HttpPollTransport conditional polling', () => {
  function hosting(polls: Array<() => Response>) {
    const seen: Array<RequestInit | undefined> = []
    const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/api/join')) return json({ status: 'ok', roomId: 'DG', playerId: 'p1', sessionToken })
      seen.push(init)
      const next = polls.shift()
      if (!next) throw new Error('unexpected poll')
      return next()
    }) as unknown as typeof fetch
    return { impl, seen }
  }

  const withEtag = (etag: string) =>
    new Response(JSON.stringify(hostPollBody), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ETag: etag },
    })

  it('sends the previous ETag back and treats 304 as healthy', async () => {
    vi.useFakeTimers()
    const { impl, seen } = hosting([
      () => withEtag('"s-abc"'),
      () => new Response(null, { status: 304 }),
    ])
    const transport = new HttpPollTransport('http://host:8099', 'B', 1000, impl)
    const statuses: string[] = []
    transport.subscribeStatus((status) => statuses.push(status))

    await transport.connect()
    await vi.advanceTimersByTimeAsync(0) // first poll: 200 + ETag
    await vi.advanceTimersByTimeAsync(1000) // second poll: 304

    // The first poll carried no conditional header; the second carried the ETag.
    expect(new Headers(seen[0]?.headers).get('Authorization')).toBe(`Bearer ${sessionToken}`)
    expect(new Headers(seen[0]?.headers).get('If-None-Match')).toBeNull()
    expect(new Headers(seen[1]?.headers).get('Authorization')).toBe(`Bearer ${sessionToken}`)
    expect(new Headers(seen[1]?.headers).get('If-None-Match')).toBe('"s-abc"')

    // A 304 is not a failure: the link never degrades, and no view is emitted.
    expect(statuses).toEqual(['connected'])
    expect(transport.currentStatus).toBe('connected')

    transport.close()
    vi.useRealTimers()
  })

  it('recovers from a broken link on a 304', async () => {
    vi.useFakeTimers()
    const { impl } = hosting([
      () => withEtag('"s-abc"'),
      () => {
        throw new Error('host gone')
      },
      () => {
        throw new Error('host gone')
      },
      () => new Response(null, { status: 304 }),
    ])
    const transport = new HttpPollTransport('http://host:8099', 'B', 10, impl)
    const statuses: string[] = []
    transport.subscribeStatus((status) => statuses.push(status))

    await transport.connect()
    // Polls at t=0 (200), 10 and 20 (both fail → unstable), 40 (304 → recovered).
    await vi.advanceTimersByTimeAsync(45)
    expect(statuses).toContain('unstable')
    expect(transport.currentStatus).toBe('connected')
    transport.close()
    vi.useRealTimers()
  })
})
