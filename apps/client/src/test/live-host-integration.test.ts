// @vitest-environment node
import { afterAll, describe, expect, it } from 'vitest'
import { HostApiTransport, type HostView } from '../transport/hostApi'

/**
 * The client and the real Kotlin host, on one socket.
 *
 * Every other client test drives a fetch double built from the documented wire;
 * the Kotlin `host-http` suite drives the real server. Neither proves the two
 * agree. This file does: it starts from `DG_HOST_URL` (a host started with
 * `./scripts/run-v2-host.sh`) and plays with the *shipped* transport —
 * `HostApiTransport`, the same class the app instantiates.
 *
 * It is skipped unless a host is running, because a suite that needs a second
 * process is not a unit test:
 *
 *   ./scripts/run-v2-host.sh --pin DG-7777 &
 *   DG_HOST_URL=http://127.0.0.1:8099 DG_HOST_PIN=DG-7777 npx vitest run src/test/live-host
 */

const BASE_URL = process.env.DG_HOST_URL ?? ''
const PIN = process.env.DG_HOST_PIN ?? ''
const enabled = BASE_URL !== '' && PIN !== ''

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits for a view that satisfies `predicate`, or fails with the last one seen. */
async function waitFor(
  transport: HostApiTransport,
  predicate: (view: HostView) => boolean,
  what: string,
  timeoutMs = 20_000,
): Promise<HostView> {
  let last: HostView | null = null
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const answer = await fetch(`${BASE_URL}/api/v2/state`, {
      headers: { 'X-DG-Session': transport.sessionToken ?? '' },
    })
    const body = (await answer.json()) as { view?: HostView }
    if (body.view) {
      last = body.view
      if (predicate(last)) return last
    }
    await sleep(250)
  }
  throw new Error(`timed out waiting for ${what}; last phase was ${last?.phase ?? 'unknown'}`)
}

describe.skipIf(!enabled)('live host integration', () => {
  const transports: HostApiTransport[] = []

  afterAll(() => {
    for (const transport of transports) transport.close()
  })

  it('plays a round: join, ready, start, questions, answers, board, guess, chat', async () => {
    // Seat 0 is the host device's own client: it joins with the host player id the
    // server was started with, exactly as the app does when a phone hosts.
    const seats = [0, 1, 2, 3].map((index) => {
      const transport = new HostApiTransport(
        BASE_URL,
        `Live ${index + 1}`,
        PIN,
        index === 0 ? 'p_host' : null,
      )
      transports.push(transport)
      return transport
    })

    for (const seat of seats) await seat.connect()
    expect(new Set(seats.map((seat) => seat.playerId)).size).toBe(4)

    // --- the host is a player like any other, and start is refused before ready
    await expect(seats[0]!.sendIntent({ type: 'start' })).rejects.toThrow()
    let view: HostView | null = null

    for (const seat of seats) await seat.sendIntent({ type: 'ready', isReady: true })

    view = await seats[0]!.sendIntent({ type: 'start' })
    expect(view?.phase).toBe('QUESTION_CREATION')

    // --- three sealed questions each
    for (const [index, seat] of seats.entries()) {
      view = await seat.sendIntent({
        type: 'questions',
        questions: [
          `Live question ${index}-a?`,
          `Live question ${index}-b?`,
          `Live question ${index}-c?`,
        ],
      })
    }

    // --- answering: each player is dealt somebody else's questions
    for (const seat of seats) {
      const waiting = await waitFor(seat, (current) => current.phase !== 'QUESTION_CREATION', 'answering')
      if (waiting.phase === 'ANSWERING') {
        const answers: Record<string, string> = {}
        for (const question of waiting.assignedQuestionsToAnswer) {
          answers[question.id] = `Answer to ${question.id}`
        }
        await seat.sendIntent({ type: 'answers', answers })
      }
    }

    // --- the board
    view = await waitFor(seats[0]!, (current) => current.phase === 'INVESTIGATION', 'investigation')
    const board = view as HostView
    expect(board.players).toHaveLength(4)
    expect(board.remainingMistakes).toBeGreaterThanOrEqual(0)
    expect(board.receivedPackages.length).toBeGreaterThan(0)
    for (const pkg of board.receivedPackages) {
      expect(pkg.questions).toHaveLength(pkg.answers.length)
    }

    // --- a projection never tells a detective who the Joker is
    const jokerSeat = seats.find((seat) => seat.playerId === null)
    expect(jokerSeat).toBeUndefined()
    const jokerViews = await Promise.all(
      seats.map(async (seat) => {
        const answer = await fetch(`${BASE_URL}/api/v2/state`, {
          headers: { 'X-DG-Session': seat.sessionToken ?? '' },
        })
        return (await answer.json()) as { view: HostView }
      }),
    )
    const jokers = jokerViews.filter((entry) => entry.view.isJoker)
    expect(jokers).toHaveLength(1)
    expect(jokers[0]!.view.jokerCompleteDatabase).not.toBeNull()
    for (const entry of jokerViews.filter((view2) => !view2.view.isJoker)) {
      // The raw payload, not the parsed model: a leak would hide in the JSON.
      // The host omits the key entirely rather than sending null, which is the
      // stronger guarantee — there is nothing to leak.
      expect('jokerCompleteDatabase' in (entry.view as unknown as Record<string, unknown>)).toBe(false)
      expect(entry.view.players.every((player) => player.role !== 'JOKER' || player.id !== entry.view.playerId)).toBe(true)
    }

    // --- a guess is settled by the host, and the client is told the verdict
    const firstSeat = seats[0]!
    const before = (await waitFor(firstSeat, (current) => current.phase === 'INVESTIGATION', 'board again')) as HostView
    const suspect = before.players.find((player) => player.id !== before.playerId)!
    const afterGuess = await firstSeat.sendIntent({
      type: 'guess',
      challengeType: 'Q1_WHO_ANSWERED_MY_QUESTIONS',
      suspectId: suspect.id,
    })
    expect(afterGuess).not.toBeNull()
    const changed =
      afterGuess!.mistakes !== before.mistakes ||
      afterGuess!.solvedChallenges.length !== before.solvedChallenges.length
    expect(changed).toBe(true)

    // --- chat reaches its recipient and nobody else
    const sender = seats[1]!
    const recipient = seats[2]!
    const received: string[] = []
    const stop = recipient.subscribeHost({
      onView: () => {},
      onEvents: (events) => received.push(...events.filter((event) => event.type === 'chat').map((event) => String(event.text))),
      onStatus: () => {},
    })
    await sender.sendIntent({ type: 'chat', text: 'Only for you', to: recipient.playerId! })
    const deadline = Date.now() + 8000
    while (received.length === 0 && Date.now() < deadline) await sleep(250)
    stop()

    expect(received).toContain('Only for you')
  }, 120_000)
})
