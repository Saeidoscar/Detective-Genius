import { describe, expect, it } from 'vitest'
import { isChatEvent, parseHostView } from '../transport/hostApi'

/**
 * The hostile-payload half of the parser.
 *
 * A host on a LAN is another device, and another device can send anything. None
 * of these payloads may crash the client, and none may be turned into a board
 * with invented numbers.
 */
const minimal = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  playerId: 'p1',
  phase: 'INVESTIGATION',
  ...overrides,
})

describe('parseHostView edge cases', () => {
  it('fills in what a projection may omit without inventing game facts', () => {
    const view = parseHostView(minimal())
    expect(view).not.toBeNull()
    expect(view?.roomPin).toBe('')
    expect(view?.players).toEqual([])
    expect(view?.mistakes).toBe(0)
    expect(view?.remainingMistakes).toBe(0)
    expect(view?.gameWinnerType).toBe('NONE')
    expect(view?.solvedChallenges).toEqual([])
    expect(view?.publishedWills).toEqual([])
    expect(view?.pendingWill).toBeNull()
    expect(view?.jokerReveal).toBeNull()
  })

  it('rejects a body that is an array or a primitive', () => {
    expect(parseHostView([])).toBeNull()
    expect(parseHostView(42)).toBeNull()
    expect(parseHostView(null)).toBeNull()
    expect(parseHostView(undefined)).toBeNull()
  })

  it('keeps a pending will even when the host omits its deadline', () => {
    // The default is the protocol's, not a rule the client invents.
    expect(parseHostView(minimal({ pendingWill: {} }))?.pendingWill).toEqual({
      deadlineSeconds: 45,
    })
    expect(parseHostView(minimal({ pendingWill: { deadlineSeconds: 30 } }))?.pendingWill).toEqual({
      deadlineSeconds: 30,
    })
  })

  it('drops a round it cannot name, rather than showing round zero', () => {
    expect(parseHostView(minimal({ roundState: { currentRound: 'ROUND_9' } }))?.roundState).toBeNull()
    expect(parseHostView(minimal({ roundState: 'soon' }))?.roundState).toBeNull()
    expect(
      parseHostView(minimal({ roundState: { currentRound: 'ROUND_3' } }))?.roundState?.currentRound,
    ).toBe('ROUND_3')
  })

  it('skips packages and wills without ids and keeps the ones with them', () => {
    const view = parseHostView(
      minimal({
        receivedPackages: [{ questions: ['no id'] }, { id: 'pkg1', questions: ['q'], answers: ['a'] }],
        publiclyRevealedPackages: [{ questions: [] }, { packageId: 'pkg2' }],
        publishedWills: [{ willType: 'REVELATION' }, { id: 'w1', payloadText: 'last words' }],
      }),
    )
    expect(view?.receivedPackages.map((pkg) => pkg.id)).toEqual(['pkg1'])
    expect(view?.receivedPackages[0]?.answers).toEqual(['a'])
    expect(view?.publiclyRevealedPackages.map((pkg) => pkg.packageId)).toEqual(['pkg2'])
    expect(view?.publiclyRevealedPackages[0]?.questions).toEqual([])
    expect(view?.publishedWills.map((will) => will.id)).toEqual(['w1'])
    expect(view?.publishedWills[0]?.answerText).toBeNull()
  })

  it('ignores a joker reveal that does not name the Joker', () => {
    expect(parseHostView(minimal({ jokerReveal: { jokerWon: true } }))?.jokerReveal).toBeNull()
    expect(parseHostView(minimal({ jokerReveal: 'yes' }))?.jokerReveal).toBeNull()
  })

  it('treats a database with junk rows as empty, not as text from nowhere', () => {
    const view = parseHostView(
      minimal({
        jokerCompleteDatabase: {
          allQuestions: [null, { text: 'no id' }, { id: 'q1', text: 'ok' }],
          allAnswers: 'not an array',
          allPackages: [null, { id: 'pkg', recipientIds: ['p1', 7] }],
        },
      }),
    )
    expect(view?.jokerCompleteDatabase?.allQuestions.map((q) => q.id)).toEqual(['q1'])
    expect(view?.jokerCompleteDatabase?.allAnswers).toEqual([])
    expect(view?.jokerCompleteDatabase?.allPackages[0]?.recipientIds).toEqual(['p1'])
    expect(view?.jokerCompleteDatabase?.allPackages[0]?.authorNickname).toBe('')
  })

  it('reads a player’s role, connection and package flag as the host wrote them', () => {
    const view = parseHostView(
      minimal({
        players: [
          {
            id: 'p2',
            nickname: 'Watson',
            avatarId: 'doctor',
            isConnected: false,
            isEliminated: true,
            solvedChallengesCount: 3,
            mistakes: 1,
            role: 'JOKER',
            eliminationReason: 'TOO_MANY_MISTAKES',
            hasPublicPackage: true,
          },
        ],
      }),
    )
    expect(view?.players[0]).toMatchObject({
      isConnected: false,
      isEliminated: true,
      solvedChallengesCount: 3,
      mistakes: 1,
      role: 'JOKER',
      eliminationReason: 'TOO_MANY_MISTAKES',
      hasPublicPackage: true,
    })
  })
})

describe('isChatEvent', () => {
  it('accepts a chat event and rejects everything else in the queue', () => {
    expect(
      isChatEvent({ type: 'chat', id: 'm1', senderId: 'p1', text: 'hi', senderNickname: 'A', recipientId: null, timestamp: 1 }),
    ).toBe(true)
    expect(isChatEvent({ type: 'guessResult' })).toBe(false)
    expect(isChatEvent({ type: 'chat', text: 'hi' })).toBe(false)
    expect(isChatEvent({ type: 'chat', senderId: 'p1' })).toBe(false)
  })
})
