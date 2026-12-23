import { afterEach, describe, expect, it } from 'vitest'
import { LocalPassAndPlayHost, type LocalSeat } from '../transport/LocalHostTransport'
import type { HostEvent, HostView } from '../transport/hostApi'

/**
 * A whole case, played on one phone, offline.
 *
 * This is the acceptance test for the pass-the-phone mode, and it is deliberately
 * an end-to-end one: it goes through the same transport the screens use, which
 * drives the canonical Kotlin engine compiled to JavaScript. If the compiled
 * engine and the client ever disagree about the protocol, or if a rule were
 * re-implemented on the JavaScript side, this suite is where it breaks.
 *
 * The rules in play are the real ones: six seats, one Joker, three questions
 * each, three answers to somebody else's questions, one evidence package each,
 * four mysteries worth a point apiece, and a detective who solves all four ends
 * the case immediately.
 */

const SEATS: LocalSeat[] = [
  { id: 's1', nickname: 'Ana', avatarId: 'detective' },
  { id: 's2', nickname: 'Ben', avatarId: 'fox' },
  { id: 's3', nickname: 'Cleo', avatarId: 'owl' },
  { id: 's4', nickname: 'Dev', avatarId: 'cat' },
  { id: 's5', nickname: 'Eli', avatarId: 'dog' },
  { id: 's6', nickname: 'Fay', avatarId: 'raven' },
]

let open: LocalPassAndPlayHost | null = null

afterEach(() => {
  open?.close()
  open = null
})

function watch(host: LocalPassAndPlayHost) {
  const views: HostView[] = []
  const events: HostEvent[] = []
  host.subscribeHost({
    onView: (view) => views.push(view),
    onEvents: (delivered) => events.push(...delivered),
    onStatus: () => {},
  })
  return { views, events }
}

async function deal(seed = 7): Promise<LocalPassAndPlayHost> {
  const host = new LocalPassAndPlayHost({ seats: SEATS, seed, pin: 'DG-4242' })
  open = host
  await host.connect()
  return host
}

/** Writes three questions as whoever is holding the phone, handing over each time. */
async function writeQuestions(host: LocalPassAndPlayHost): Promise<void> {
  for (const seat of SEATS) {
    expect(host.playerId).toBe(seat.id)
    expect(host.turn?.awaitingHandover).toBe(true)
    host.revealTurn()
    expect(host.turn?.awaitingHandover).toBe(false)
    await host.sendIntent({
      type: 'questions',
      questions: [`${seat.nickname} asks one?`, `${seat.nickname} asks two?`, `${seat.nickname} asks three?`],
    })
  }
}

/** Answers the three questions the engine assigned to whoever holds the phone. */
async function writeAnswers(host: LocalPassAndPlayHost): Promise<void> {
  for (const seat of SEATS) {
    expect(host.playerId).toBe(seat.id)
    host.revealTurn()
    const view = host.currentView()
    expect(view).not.toBeNull()
    const assigned = view?.assignedQuestionsToAnswer ?? []
    expect(assigned).toHaveLength(3)
    const answers: Record<string, string> = {}
    for (const question of assigned) answers[question.id] = `answered by ${seat.nickname}`
    await host.sendIntent({ type: 'answers', answers })
  }
}

describe('pass-the-phone game, offline', () => {
  it('deals a case where nobody is told who the Joker is', async () => {
    const host = await deal()
    const first = host.currentView()
    expect(first?.phase).toBe('QUESTION_CREATION')
    expect(first?.roomPin).toBe('DG-4242')
    expect(first?.players).toHaveLength(SEATS.length)
    expect(first?.players.every((player) => player.role === 'DETECTIVE')).toBe(true)
    expect(first?.isJoker).toBe(false)
    // The cover is down until the first detective lifts it.
    expect(host.turn?.awaitingHandover).toBe(true)
  })

  it('moves the phone on by itself while questions and answers are owed', async () => {
    const host = await deal()
    await writeQuestions(host)
    expect(host.currentView()?.phase).toBe('ANSWERING')
    expect(host.turn?.awaitingHandover).toBe(true)
    await writeAnswers(host)
    expect(host.currentView()?.phase).toBe('INVESTIGATION')
    const view = host.currentView()
    expect(view?.receivedPackages).toHaveLength(1)
    expect(view?.roundState?.currentRound).toBe('ROUND_1')
  })

  it('refuses a second submission in the same phase instead of silently overwriting', async () => {
    const host = await deal()
    host.revealTurn()
    await host.sendIntent({
      type: 'questions',
      questions: ['first one?', 'second one?', 'third one?'],
    })
    // The phone has moved to the next seat; that seat may submit its own.
    expect(host.playerId).toBe('s2')
    host.revealTurn()
    await host.sendIntent({ type: 'questions', questions: ['second seat one?', 'second seat two?', 'second seat three?'] })
    // Going back to the first seat and asking again must be refused by the engine.
    const back = host as unknown as { moveTo: (id: string) => void }
    back.moveTo('s1')
    await expect(
      host.sendIntent({ type: 'questions', questions: ['again?', 'again?', 'again?'] }),
    ).rejects.toThrow()
  })

  it('runs a full case to a detective victory, with every rule the engine owns', async () => {
    const host = await deal(11)
    const { events } = watch(host)
    await writeQuestions(host)
    await writeAnswers(host)

    // Walk the table once to learn who the Joker is. Only the Joker's own
    // projection says so — this is the same information the device has.
    const jokerSeat = (() => {
      for (const seat of SEATS) {
        while (host.playerId !== seat.id) host.passPhone()
        if (host.currentView()?.isJoker === true) return seat
      }
      return null
    })()
    expect(jokerSeat).not.toBeNull()

    // The Joker sees the whole database; that is how the test knows the truth.
    const jokerView = host.currentView()
    expect(jokerView?.jokerCompleteDatabase).not.toBeNull()
    const database = jokerView?.jokerCompleteDatabase
    const detective = SEATS.find((seat) => seat.id !== jokerSeat?.id)
    expect(detective).toBeDefined()
    const detectiveId = detective?.id ?? ''

    const packageOf = (predicate: (pkg: NonNullable<typeof database>['allPackages'][number]) => boolean) =>
      database?.allPackages.find(predicate)
    const held = packageOf((pkg) => pkg.recipientIds.includes(detectiveId))
    const authored = packageOf((pkg) => pkg.authorNickname === detective?.nickname)
    const answered = packageOf((pkg) => pkg.answererNickname === detective?.nickname)
    expect(held).toBeDefined()
    expect(authored).toBeDefined()
    expect(answered).toBeDefined()

    while (host.playerId !== detectiveId) host.passPhone()
    expect(host.currentView()?.isJoker).toBe(false)

    const deductions = [
      { challengeType: 'Q1_WHO_ANSWERED_MY_QUESTIONS', suspectId: authored?.answererNickname },
      { challengeType: 'Q2_WHOSE_QUESTIONS_DID_I_ANSWER', suspectId: answered?.authorNickname },
      { challengeType: 'Q3_WHOSE_QUESTIONS_AM_I_HOLDING', suspectId: held?.authorNickname },
      { challengeType: 'Q4_WHOSE_ANSWERS_AM_I_HOLDING', suspectId: held?.answererNickname },
    ]

    for (const deduction of deductions) {
      const suspectId = SEATS.find((seat) => seat.nickname === deduction.suspectId)?.id
      expect(suspectId).toBeDefined()
      await host.sendIntent({
        type: 'guess',
        challengeType: deduction.challengeType,
        suspectId: suspectId ?? '',
      })
    }

    const finished = host.currentView()
    expect(finished?.phase).toBe('FINISHED')
    expect(finished?.winnerPlayerId).toBe(detectiveId)
    expect(finished?.gameWinnerType).toBe('REGULAR')
    expect(finished?.solvedChallenges).toHaveLength(4)
    // Every deduction the engine judged came back as an event, not as a
    // conclusion the client drew for itself.
    const verdicts = events.filter((event) => event.type === 'guess')
    expect(verdicts.length).toBeGreaterThanOrEqual(deductions.length)
    expect(verdicts.every((event) => event.isCorrect === true)).toBe(true)
    // And the reveal is public once the case is closed.
    expect(finished?.players.some((player) => player.role === 'JOKER')).toBe(true)
    expect(finished?.jokerReveal?.jokerPlayerId).toBe(jokerSeat?.id)
  })

  it('charges a mistake for a wrong deduction and shows the host count, not its own', async () => {
    const host = await deal(5)
    await writeQuestions(host)
    await writeAnswers(host)
    const before = host.currentView()
    expect(before?.mistakes).toBe(0)
    const other = SEATS.find((seat) => seat.id !== host.playerId)?.id ?? 's2'
    await host.sendIntent({ type: 'guess', challengeType: 'Q1_WHO_ANSWERED_MY_QUESTIONS', suspectId: other })
    const after = host.currentView()
    // Either the guess happened to be right on this seed, or a mistake was
    // charged. What must never happen is the client inventing the number.
    if (after?.mistakes === 0) {
      expect(after?.solvedChallenges.length).toBeGreaterThanOrEqual(1)
    } else {
      expect(after?.mistakes).toBe(1)
      expect(after?.remainingMistakes).toBeLessThan(before?.remainingMistakes ?? 0)
    }
  })

  it('keeps the Joker out of the mystery hunts and out of accusation', async () => {
    const host = await deal(3)
    await writeQuestions(host)
    await writeAnswers(host)
    let jokerId: string | null = null
    for (const seat of SEATS) {
      while (host.playerId !== seat.id) host.passPhone()
      if (host.currentView()?.isJoker === true) jokerId = seat.id
    }
    expect(jokerId).not.toBeNull()
    while (host.playerId !== jokerId) host.passPhone()
    const jokerView = host.currentView()
    expect(jokerView?.isJoker).toBe(true)
    // The Joker's projection carries the database, and no detective can guess.
    expect(jokerView?.jokerCompleteDatabase?.allPackages.length).toBe(SEATS.length)
    await expect(
      host.sendIntent({
        type: 'guess',
        challengeType: 'Q1_WHO_ANSWERED_MY_QUESTIONS',
        suspectId: SEATS[0]?.id ?? 's1',
      }),
    ).rejects.toThrow()
  })
})

describe('the local host as a host', () => {
  it('has no table before the case is dealt', async () => {
    const host = new LocalPassAndPlayHost({ seats: SEATS, seed: 1 })
    open = host
    expect(host.currentView()).toBeNull()
    await expect(host.sendIntent({ type: 'start' })).rejects.toThrow(/not been dealt/i)
  })

  it('reports a working link immediately and never invents a drop', async () => {
    const host = await deal()
    const statuses: string[] = []
    host.subscribeStatus((status) => statuses.push(status))
    expect(statuses).toEqual(['connected'])
  })

  it('refuses to deal a table the engine will not seat', async () => {
    const host = new LocalPassAndPlayHost({ seats: SEATS.slice(0, 2), seed: 2 })
    open = host
    await expect(host.connect()).rejects.toThrow()
  })

  it('passes the phone round the table and back again', async () => {
    const host = await deal()
    await writeQuestions(host)
    await writeAnswers(host)
    const seen: (string | null)[] = [host.playerId]
    for (let step = 0; step < SEATS.length; step += 1) {
      host.passPhone()
      seen.push(host.playerId)
    }
    expect(seen[0]).toBe('s1')
    expect(new Set(seen.slice(0, SEATS.length)).size).toBe(SEATS.length)
    // One full lap returns to the first detective.
    expect(seen[SEATS.length]).toBe('s1')
    // Every pass puts the cover back up.
    expect(host.turn?.awaitingHandover).toBe(true)
  })

  it('hands the phone to the seat the holder names, skipping the ones in between', async () => {
    // Reported from play: the phone went hand to hand, and a detective who had
    // nothing to do still got it. The holder now chooses.
    const host = await deal()
    await writeQuestions(host)
    await writeAnswers(host)

    host.passPhone('s1')
    host.revealTurn()
    host.passPhone('s5')
    expect(host.playerId).toBe('s5')
    expect(host.turn?.awaitingHandover).toBe(true)

    // s2, s3 and s4 never got the phone.
    host.passPhone('s2')
    expect(host.playerId).toBe('s2')

    // Naming a seat that is not at this table does nothing at all.
    host.passPhone('nobody')
    expect(host.playerId).toBe('s2')
  })

  it('lifts the cover once per hand', async () => {
    const host = await deal()
    const turns: boolean[] = []
    host.subscribeTurn((turn) => turns.push(turn.awaitingHandover))
    expect(turns.at(-1)).toBe(true)
    host.revealTurn()
    expect(host.turn?.awaitingHandover).toBe(false)
    host.revealTurn()
    expect(turns.at(-1)).toBe(false)
  })

  it('carries a public room and a private line, decided by the host', async () => {
    const host = await deal()
    host.revealTurn()

    await host.sendIntent({ type: 'chat', text: 'the hall clock is fast' })
    const publicLines = host.currentView()?.chatMessages ?? []
    expect(publicLines).toHaveLength(1)
    expect(publicLines[0]?.text).toBe('the hall clock is fast')
    expect(publicLines[0]?.recipientId).toBeNull()

    await host.sendIntent({ type: 'chat', text: 'meet me by the piano', to: 's3' })
    // The sender keeps their own line...
    expect((host.currentView()?.chatMessages ?? []).map((line) => line.text)).toEqual([
      'the hall clock is fast',
      'meet me by the piano',
    ])

    // ...and the recipient reads it after the phone changes hands...
    host.passPhone('s3')
    host.revealTurn()
    expect((host.currentView()?.chatMessages ?? []).map((line) => line.text)).toEqual([
      'the hall clock is fast',
      'meet me by the piano',
    ])

    // ...but a third detective never does.
    host.passPhone('s4')
    host.revealTurn()
    expect((host.currentView()?.chatMessages ?? []).map((line) => line.text)).toEqual([
      'the hall clock is fast',
    ])
  })

  it('refuses a chat line with nothing in it', async () => {
    const host = await deal()
    host.revealTurn()
    await expect(host.sendIntent({ type: 'chat', text: '   ' })).rejects.toThrow(/empty/i)
  })

  it('answers malformed deductions with a reason, not a lost life', async () => {
    const host = await deal()
    await writeQuestions(host)
    await writeAnswers(host)
    await expect(
      host.sendIntent({ type: 'guess', challengeType: 'Q9_NOT_A_MYSTERY', suspectId: 's2' }),
    ).rejects.toThrow(/challenge/i)
    await expect(
      host.sendIntent({ type: 'guess', challengeType: 'Q1_WHO_ANSWERED_MY_QUESTIONS', suspectId: 'nobody' }),
    ).rejects.toThrow(/not in this room/i)
    await expect(
      host.sendIntent({ type: 'guess', challengeType: 'Q1_WHO_ANSWERED_MY_QUESTIONS' }),
    ).rejects.toThrow(/needs a suspect/i)
    // None of those charged the player: the host counted no mistake.
    expect(host.currentView()?.mistakes).toBe(0)
  })

  it('accepts a pair only when it is two different players in the room', async () => {
    const host = await deal()
    await writeQuestions(host)
    await writeAnswers(host)
    await expect(
      host.sendIntent({
        type: 'guess',
        challengeType: 'Q3_WHOSE_QUESTIONS_AM_I_HOLDING',
        suspectPair: ['s2', 's2'],
      }),
    ).rejects.toThrow()
    await expect(
      host.sendIntent({
        type: 'guess',
        challengeType: 'Q3_WHOSE_QUESTIONS_AM_I_HOLDING',
        suspectPair: ['s2', 'ghost'],
      }),
    ).rejects.toThrow(/not in this room/i)
  })

  it('stops talking once the table is closed', async () => {
    const host = await deal()
    await writeQuestions(host)
    await writeAnswers(host)
    expect(host.currentView()?.phase).toBe('INVESTIGATION')
    expect(host.currentView()?.roundState?.currentRound).toBe('ROUND_1')

    // Closing stops the clock and silences the listeners; an action arriving
    // afterwards must not paint a screen that is no longer on the table.
    const seen: number[] = []
    host.subscribeHost({ onView: () => seen.push(1), onEvents: () => {}, onStatus: () => {} })
    host.close()
    await host.sendIntent({ type: 'heartbeat' })
    expect(seen.length).toBe(0)
  })

  it('unsubscribes cleanly', async () => {
    const host = await deal()
    const seen: number[] = []
    const stop = host.subscribeHost({
      onView: () => seen.push(1),
      onEvents: () => {},
      onStatus: () => {},
    })
    stop()
    await host.sendIntent({ type: 'heartbeat' })
    expect(seen.length).toBe(0)
  })
})
