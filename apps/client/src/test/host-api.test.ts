import { describe, expect, it } from 'vitest'
import {
  parseHostView,
  toMatchPhase,
  toMatchView,
  type HostView,
} from '../transport/hostApi'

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
