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
      () => json({ status: 'ok', roomId: 'DG-PROTO', playerId: 'p_ASSIGNED', gameState: {} }),
      () => json(hostPollBody),
    ])
    const transport = new HttpPollTransport('http://host:8099', 'Browser', 10_000, impl)
    await transport.connect()
    expect(transport.assignedPlayerId).toBe('p_ASSIGNED')
    transport.close()
  })

  it('posts actions with the assigned id', async () => {
    const { impl, calls } = fakeFetch([
      () => json({ status: 'ok', roomId: 'DG-PROTO', playerId: 'p_ASSIGNED' }),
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
      () => json({ status: 'ok', roomId: 'DG-PROTO', playerId: 'p_ASSIGNED' }),
      () => json(hostPollBody),
    ])
    const transport = new HttpPollTransport('http://host:8099', 'Browser', 50, impl)
    const seen: string[] = []
    transport.subscribe((view) => seen.push(`${view.phase}:${view.youId}`))
    await transport.connect()

    await vi.advanceTimersByTimeAsync(100)
    transport.close()
    vi.useRealTimers()

    expect(calls.some((c) => c.url.includes('/api/poll?playerId=p_ASSIGNED'))).toBe(true)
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

  it('never fabricates a timer', () => {
    const view = parseMatchView({ roomId: 'R', gameState: { phase: 'lobby' } }, 'p1')
    expect(view?.secondsLeft).toBeNull()
  })
})
