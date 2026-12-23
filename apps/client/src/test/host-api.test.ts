import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HOST_OFFLINE_AFTER_FAILURES,
  HOST_UNSTABLE_AFTER_FAILURES,
  HostApiTransport,
  isChatEvent,
  parseHostView,
  toMatchPhase,
  toMatchView,
  type HostView,
} from '../transport/hostApi'
import type { ConnectionState } from '../transport/types'

/**
 * The fetch double speaks the documented `/api/v2/*` JSON.
 *
 * The real server is proven by the Kotlin `host-http` suite (11 tests on real
 * sockets); what this file owes is that the *client* reads that contract
 * correctly, including the parts a happy-path server never exercises.
 */
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

interface Call {
  readonly url: string
  readonly init: RequestInit | undefined
}

function fakeFetch(
  responses: Array<() => Response | Promise<Response>>,
  /** Used once the queue is empty: a failing link never runs out of failures. */
  fallback: (() => Response | Promise<Response>) | null = null,
) {
  const calls: Call[] = []
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    const next = responses.shift()
    if (!next) {
      if (fallback !== null) return fallback()
      throw new Error(`unexpected request: ${String(input)}`)
    }
    return next()
  }) as unknown as typeof fetch
  return { impl, calls }
}

export const baseView = (overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> => ({
  playerId: 'p1',
  phase: 'LOBBY',
  roomPin: 'DG-0042',
  hostPlayerId: 'p1',
  players: [
    { id: 'p1', nickname: 'Host', avatarId: 'detective', isReady: true, isHost: true },
    { id: 'p2', nickname: 'Guest', avatarId: 'joker', isReady: false },
  ],
  roundState: null,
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

describe('parseHostView', () => {
  it('reads a projection and keeps absent fields absent rather than zero-filled', () => {
    const view = parseHostView(baseView())
    expect(view).not.toBeNull()
    expect(view?.roomPin).toBe('DG-0042')
    expect(view?.roundState).toBeNull()
    expect(view?.jokerCompleteDatabase).toBeNull()
    expect(view?.players.map((player) => player.nickname)).toEqual(['Host', 'Guest'])
  })

  it('refuses a payload with a phase this build does not know', () => {
    // A different protocol is a mismatch to report, not a board to guess at.
    expect(parseHostView(baseView({ phase: 'INTERMISSION' }))).toBeNull()
    expect(parseHostView(baseView({ phase: undefined }))).toBeNull()
    expect(parseHostView('nope')).toBeNull()
  })

  it('refuses a projection without a player id: the session cannot know who it is', () => {
    expect(parseHostView(baseView({ playerId: undefined }))).toBeNull()
  })

  it('drops a malformed player instead of rendering an empty seat', () => {
    const view = parseHostView(baseView({ players: [{ nickname: 'ghost' }, { id: 'p2' }] }))
    expect(view?.players.map((player) => player.id)).toEqual(['p2'])
  })

  it('reads the public stake every seat receives', () => {
    // The number the Joker needs, how many have gone, and whether the one-shot
    // half-wave is spent. Public by design: hiding it is what let a table vote
    // him out by acclamation without knowing why that was fatal.
    const view = parseHostView(
      baseView({ jokerTarget: 4, eligibleEliminationCount: 2, collectivePenaltyServed: true }),
    )
    expect(view?.jokerTarget).toBe(4)
    expect(view?.eligibleEliminationCount).toBe(2)
    expect(view?.collectivePenaltyServed).toBe(true)
    expect(view?.isJoker).toBe(false)
  })

  it('only ever gives the Joker the full database, because only the host sends it', () => {
    const detective = parseHostView(baseView({ jokerCompleteDatabase: undefined }))
    expect(detective?.jokerCompleteDatabase).toBeNull()
    const joker = parseHostView(
      baseView({
        isJoker: true,
        jokerCompleteDatabase: {
          allQuestions: [{ id: 'q1', authorNickname: 'A', text: 'Who?' }],
          allAnswers: [{ id: 'a1', answererNickname: 'B', text: 'Me' }],
          allPackages: [],
        },
      }),
    )
    expect(joker?.jokerCompleteDatabase?.allQuestions).toHaveLength(1)
  })
})

describe('HostApiTransport', () => {
  // The poll loop is a timer; fake time keeps the suite fast and deterministic.
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('joins with the pin, keeps the session token out of the URL, and publishes', async () => {
    const { impl, calls } = fakeFetch([
      () => json({ status: 'ok', session: 'S'.repeat(43), playerId: 'p_ASSIGNED', view: baseView() }),
    ])
    const transport = new HostApiTransport('http://host:8099/', 'Guest', 'DG-0042', null, impl)
    const views: unknown[] = []
    transport.subscribeHost({ onView: (view) => views.push(view), onEvents: () => {}, onStatus: () => {} })

    await transport.connect()

    expect(transport.playerId).toBe('p_ASSIGNED')
    expect(views).toHaveLength(1)
    expect(calls[0]?.url).toBe('http://host:8099/api/v2/join')
    expect(String(calls[0]?.init?.body)).toContain('DG-0042')
    expect(String(calls[0]?.url)).not.toContain('S'.repeat(43))
    transport.close()
  })

  it('refuses to pretend it joined when the host answers 401', async () => {
    const { impl } = fakeFetch([
      () => json({ status: 'error', message: 'INVALID_PIN' }, 403),
    ])
    const transport = new HostApiTransport('http://host:8099', 'Guest', 'WRONG', null, impl)
    await expect(transport.connect()).rejects.toThrow()
    expect(transport.playerId).toBeNull()
    transport.close()
  })

  it('polls with the session header and forwards chat events', async () => {
    const chat = {
      type: 'chat',
      id: 'm1',
      senderId: 'p2',
      senderNickname: 'Guest',
      recipientId: null,
      text: 'hello',
      timestamp: 5,
    }
    const { impl, calls } = fakeFetch([
      () => json({ status: 'ok', session: 'S'.repeat(43), playerId: 'p1', view: baseView() }),
      () =>
        json({
          status: 'ok',
          view: baseView({ phase: 'INVESTIGATION' }),
          events: [chat],
        }),
    ])
    const transport = new HostApiTransport('http://host:8099', 'Host', 'DG-0042', null, impl)
    const events: unknown[] = []
    const phases: string[] = []
    transport.subscribeHost({
      onView: (view) => phases.push(view.phase),
      onEvents: (incoming) => events.push(...incoming),
      onStatus: () => {},
    })

    await transport.connect()
    // The poll loop is a timer; drive one iteration explicitly.
    await vi.advanceTimersByTimeAsync(1000)

    expect(calls[1]?.url).toBe('http://host:8099/api/v2/state')
    expect(calls[1]?.init?.headers).toMatchObject({ 'X-DG-Session': 'S'.repeat(43) })
    expect(phases).toEqual(['LOBBY', 'INVESTIGATION'])
    expect(events).toHaveLength(1)
    expect(isChatEvent(events[0] as never)).toBe(true)
    transport.close()
  })

  it('sends an intent, applies the view it comes back with, and surfaces a refusal', async () => {
    const { impl, calls } = fakeFetch([
      () => json({ status: 'ok', session: 'S'.repeat(43), playerId: 'p1', view: baseView() }),
      () => json({ status: 'ok', view: baseView({ phase: 'QUESTION_CREATION' }), events: [] }),
      () => json({ status: 'error', message: 'NOT_YOUR_TURN' }, 409),
    ])
    const transport = new HostApiTransport('http://host:8099', 'Host', 'DG-0042', null, impl)
    const phases: string[] = []
    transport.subscribeHost({ onView: (view) => phases.push(view.phase), onEvents: () => {}, onStatus: () => {} })
    await transport.connect()

    await transport.sendIntent({ type: 'start' })
    expect(phases).toEqual(['LOBBY', 'QUESTION_CREATION'])
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({ type: 'start' })

    await expect(transport.sendIntent({ type: 'guess', challengeType: 'Q1_WHO_ANSWERED_MY_QUESTIONS' })).rejects.toThrow(
      'NOT_YOUR_TURN',
    )
    transport.close()
  })

  it('degrades the link instead of going silent when polls fail', async () => {
    const failing = (): never => {
      throw new Error('network down')
    }
    const { impl } = fakeFetch(
      [() => json({ status: 'ok', session: 'S'.repeat(43), playerId: 'p1', view: baseView() })],
      failing,
    )
    const transport = new HostApiTransport('http://host:8099', 'Host', 'DG-0042', null, impl)
    const statuses: ConnectionState[] = []
    transport.subscribeHost({ onView: () => {}, onEvents: () => {}, onStatus: (s) => statuses.push(s) })
    await transport.connect()

    for (let index = 0; index < HOST_OFFLINE_AFTER_FAILURES; index += 1) {
      await vi.advanceTimersByTimeAsync(8000)
    }

    expect(statuses).toContain('unstable')
    expect(statuses).toContain('offline')
    expect(statuses.indexOf('unstable')).toBeLessThan(statuses.indexOf('offline'))
    expect(HOST_UNSTABLE_AFTER_FAILURES).toBeLessThan(HOST_OFFLINE_AFTER_FAILURES)
    transport.close()
  })

  it('stops polling after close', async () => {
    const { impl, calls } = fakeFetch([
      () => json({ status: 'ok', session: 'S'.repeat(43), playerId: 'p1', view: baseView() }),
    ])
    const transport = new HostApiTransport('http://host:8099', 'Host', 'DG-0042', null, impl)
    await transport.connect()
    transport.close()
    await vi.advanceTimersByTimeAsync(10000)
    expect(calls).toHaveLength(1)
  })
})

describe('view translation for the older screens', () => {
  it('maps every host phase onto the vocabulary the lobby/table screens use', () => {
    expect(toMatchPhase('LOBBY')).toBe('lobby')
    expect(toMatchPhase('QUESTION_CREATION')).toBe('answering')
    expect(toMatchPhase('ANSWERING')).toBe('answering')
    expect(toMatchPhase('DISTRIBUTION')).toBe('investigation')
    expect(toMatchPhase('INVESTIGATION')).toBe('investigation')
    expect(toMatchPhase('FINISHED')).toBe('finished')
  })

  it('carries the host’s numbers across without deriving anything', () => {
    const host = parseHostView(
      baseView({
        phase: 'INVESTIGATION',
        roundState: { currentRound: 'ROUND_2', originalPlayerCount: 6, durationMinutes: 30, startedAtEpochMillis: 1, deadlineEpochMillis: 2, isResolved: false },
        players: [
          { id: 'p1', nickname: 'Host', avatarId: 'detective', isReady: true },
          { id: 'p2', nickname: 'Guest', nickname_ignored: true, isEliminated: true },
        ],
      }),
    ) as HostView
    const match = toMatchView(host)
    expect(match.phase).toBe('investigation')
    expect(match.round).toBe(2)
    expect(match.youId).toBe('p1')
    expect(match.players.map((player) => player.isEliminated)).toEqual([false, true])
    // A countdown is the host's deadline; this view does not invent one.
    expect(match.secondsLeft).toBeNull()
  })
})
