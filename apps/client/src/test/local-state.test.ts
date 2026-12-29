import { beforeEach, describe, expect, it } from 'vitest'
import {
  activeLocalHost,
  isLocalTable,
  leaveLocalGame,
  localCaseCode,
  seatsFor,
  startLocalGame,
} from '../state/localGame'
import { activeHostTransport, sendHostIntent } from '../state/activeHost'
import { useSession } from '../state/session'

/**
 * The glue between the setup screen, the session store and the local host.
 *
 * The rules are tested elsewhere; this is about the two things that go wrong in
 * wiring: a store that still thinks a case is open after it was left, and
 * intents that reach no host because the active link was never installed.
 */

const SEATS = [
  { nickname: 'Ana', avatarId: 'detective' },
  { nickname: 'Ben', avatarId: 'owl' },
  { nickname: 'Cleo', avatarId: 'fox' },
  { nickname: 'Dev', avatarId: 'cat' },
]

beforeEach(() => {
  leaveLocalGame()
  useSession.setState({ screen: 'home', host: null, local: null, match: null })
})

describe('local game state', () => {
  it('mints positional seat ids from typed names', () => {
    expect(seatsFor(SEATS).map((seat) => seat.id)).toEqual(['s1', 's2', 's3', 's4'])
    // Names are trimmed: a trailing space is a typo, not an identity.
    expect(seatsFor([{ nickname: '  Ana  ', avatarId: 'detective' }])[0]?.nickname).toBe('Ana')
  })

  it('reports no case before one is dealt', () => {
    expect(isLocalTable()).toBe(false)
    expect(activeLocalHost()).toBeNull()
    expect(localCaseCode()).toBeNull()
    expect(activeHostTransport()).toBeNull()
  })

  it('deals a case, installs it as the active host, and puts the cover up', async () => {
    const result = await startLocalGame(SEATS, { seed: 9 })
    expect(result).toEqual({ ok: true })
    expect(isLocalTable()).toBe(true)
    expect(activeHostTransport()).toBe(activeLocalHost())
    expect(localCaseCode()).toMatch(/^DG-\d{4}·\d+$/)
    expect(useSession.getState().local?.awaitingHandover).toBe(true)
    expect(useSession.getState().host?.phase).toBe('QUESTION_CREATION')
  })

  it('routes screen intents to the local table', async () => {
    await startLocalGame(SEATS, { seed: 9 })
    useSession.getState().setLocalTurn({ ...useSession.getState().local!, awaitingHandover: false })
    const host = activeLocalHost()
    host?.revealTurn()
    expect(await sendHostIntent({ type: 'heartbeat' })).toBe(true)
    // Chat is a real intent on a local table now, and what the seat may read is
    // whatever the host hands back in the projection.
    expect(await sendHostIntent({ type: 'chat', text: 'hello' })).toBe(true)
    expect(useSession.getState().chat.map((line) => line.text)).toEqual(['hello'])
    // A refusal is still surfaced as an action error rather than thrown at the screen.
    expect(await sendHostIntent({ type: 'chat', text: '   ' })).toBe(false)
    expect(useSession.getState().actionError).toMatch(/empty/i)
  })

  it('forgets everything when the table is left', async () => {
    await startLocalGame(SEATS, { seed: 9 })
    leaveLocalGame()
    expect(isLocalTable()).toBe(false)
    expect(activeHostTransport()).toBeNull()
    expect(localCaseCode()).toBeNull()
    expect(useSession.getState().local).toBeNull()
  })

  it('reports a table the engine refuses to seat instead of half-dealing it', async () => {
    const result = await startLocalGame(SEATS.slice(0, 2), { seed: 9 })
    expect(result.ok).toBe(false)
    expect(isLocalTable()).toBe(false)
  })

  it('opens the setup screen and clears any previous game', () => {
    useSession.setState({ host: null })
    useSession.getState().startLocal()
    const state = useSession.getState()
    expect(state.screen).toBe('local')
    expect(state.host).toBeNull()
    expect(state.local).toBeNull()
    expect(state.actionError).toBeNull()
  })
})
