import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useOnline } from '../state/online'
import { emptyProfile, saveProfile } from '../state/profile'
// The real class, spread through the mock: a refusal has to be an `OnlineRefusal` instance for the
// store to treat it as one, which is exactly the distinction the store's error handling turns on.
import { OnlineRefusal } from '../transport/onlineApi'

/**
 * The online door's state machine, with the transport doubled.
 *
 * What this file owes is the behaviour a screen cannot show by itself: the lobby polls while there
 * is a room and **stops** polling when there is not; leaving clears everything; and a refusal is a
 * sentence, whether it arrived as a refusal or as an exception nobody expected.
 */

const signInGuest = vi.fn()
const createRoom = vi.fn()
const joinRoom = vi.fn()
const readRoom = vi.fn()
const setReady = vi.fn()
const removeMember = vi.fn()
const startMatch = vi.fn()
const connect = vi.fn()
const close = vi.fn()
const setActiveHostLink = vi.fn()

vi.mock('../transport/onlineApi', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../transport/onlineApi')
  return {
    ...actual,
    signInGuest: (...args: unknown[]) => signInGuest(...args),
    createRoom: (...args: unknown[]) => createRoom(...args),
    joinRoom: (...args: unknown[]) => joinRoom(...args),
    readRoom: (...args: unknown[]) => readRoom(...args),
    setReady: (...args: unknown[]) => setReady(...args),
    removeMember: (...args: unknown[]) => removeMember(...args),
    startMatch: (...args: unknown[]) => startMatch(...args),
    OnlineTransport: class {
      subscribeStatus = vi.fn()
      subscribeHost(events: { onView: (view: { playerId: string; phase: string }) => void }) {
        void Promise.resolve().then(() => events.onView({ playerId: 'account-1', phase: 'QUESTION_CREATION' }))
      }
      connect = connect
      close = close
    },
  }
})

vi.mock('../state/activeHost', () => ({
  setActiveHostLink: (...args: unknown[]) => setActiveHostLink(...args),
}))

const room = (overrides: Partial<Record<string, unknown>> = {}) => ({
  code: 'K7QM2X',
  status: 'WAITING',
  capacity: 6,
  members: [
    { accountId: 'account-1', nickname: 'Reem', role: 'OWNER', ready: false, isConnected: false },
    { accountId: 'account-2', nickname: 'Dara', role: 'PLAYER', ready: true, isConnected: true },
  ],
  ...overrides,
})

describe('useOnline', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    useOnline.getState().leave()
    saveProfile({ ...emptyProfile(), nickname: 'Reem', avatarId: 'owl' })
    signInGuest.mockResolvedValue({
      accountId: 'account-1',
      nickname: 'Reem',
      accessToken: 'dga_token',
      refreshToken: 'dgr_token',
      accessExpiresAt: Date.now() + 900_000,
    })
    createRoom.mockResolvedValue(room())
    joinRoom.mockResolvedValue(room())
    readRoom.mockResolvedValue(room())
    startMatch.mockResolvedValue({
      matchId: 'match-1',
      playerId: 'account-1',
      stateVersion: 1,
      view: { playerId: 'account-1', phase: 'QUESTION_CREATION' },
    })
    connect.mockResolvedValue(undefined)
  })

  afterEach(() => {
    useOnline.getState().leave()
    vi.useRealTimers()
  })

  it('opens a room, then keeps the roster current by polling — and stops when told to', async () => {
    await useOnline.getState().createRoom('http://localhost:8080')
    expect(useOnline.getState().code).toBe('K7QM2X')
    expect(useOnline.getState().isOwner).toBe(true)

    readRoom.mockResolvedValueOnce(room({ members: [{ accountId: 'account-1', nickname: 'Reem', role: 'OWNER', ready: true, isConnected: false }] }))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(useOnline.getState().members).toHaveLength(1)

    useOnline.getState().leave()
    readRoom.mockClear()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(readRoom).not.toHaveBeenCalled()
  })

  it('ends the lobby when the room is gone, rather than polling a room that no longer exists', async () => {
    await useOnline.getState().joinRoom('http://localhost:8080', 'K7QM2X')

    readRoom.mockRejectedValueOnce(new OnlineRefusal('ROOM_NOT_FOUND', 'the room expired', 404))
    await vi.advanceTimersByTimeAsync(1_000)

    expect(useOnline.getState().status).toBe('idle')
    expect(useOnline.getState().error).toBe('the room expired')

    readRoom.mockClear()
    await vi.advanceTimersByTimeAsync(3_000)
    expect(readRoom).not.toHaveBeenCalled()
  })

  it('keeps polling through a link failure, because a dropped poll is not a closed room', async () => {
    await useOnline.getState().joinRoom('http://localhost:8080', 'K7QM2X')

    readRoom.mockRejectedValueOnce(new OnlineRefusal('UNREACHABLE', 'unreachable', 0))
    await vi.advanceTimersByTimeAsync(1_000)
    expect(useOnline.getState().status).toBe('lobby')
    expect(useOnline.getState().error).toBeNull()

    readRoom.mockClear()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(readRoom).toHaveBeenCalledTimes(1)
  })

  it('starts the case, installs the link, and hands the first projection to the session', async () => {
    await useOnline.getState().createRoom('http://localhost:8080')

    await useOnline.getState().start()

    expect(startMatch).toHaveBeenCalledWith('http://localhost:8080', expect.anything(), 'K7QM2X')
    expect(connect).toHaveBeenCalledTimes(1)
    // The link is installed as the active host, so `sendHostIntent` reaches the socket.
    expect(setActiveHostLink).toHaveBeenCalledWith(expect.objectContaining({ connect: expect.any(Function) }))
    expect(useOnline.getState().status).toBe('playing')
  })

  it('reports a refused start and stays in the lobby, so the table is not lost', async () => {
    await useOnline.getState().createRoom('http://localhost:8080')
    startMatch.mockRejectedValueOnce(new OnlineRefusal('MATCH_NOT_STARTABLE', 'the table needs four seats', 409))

    await expect(useOnline.getState().start()).resolves.toBe(false)

    expect(useOnline.getState().status).toBe('lobby')
    expect(useOnline.getState().error).toBe('the table needs four seats')
    expect(useOnline.getState().busy).toBe(false)
  })

  it('says something a player can read even when the failure is not one it modelled', async () => {
    createRoom.mockRejectedValueOnce(new TypeError('boom'))
    await useOnline.getState().createRoom('http://localhost:8080')
    expect(useOnline.getState().error).toBe('boom')

    createRoom.mockRejectedValueOnce('a string, not an error')
    await useOnline.getState().createRoom('http://localhost:8080')
    expect(useOnline.getState().error).toBe('the server refused the request')
  })

  it('does nothing when asked to act without a session or a room', async () => {
    await useOnline.getState().toggleReady()
    await expect(useOnline.getState().start()).resolves.toBe(false)
    expect(setReady).not.toHaveBeenCalled()
    expect(startMatch).not.toHaveBeenCalled()
  })

  it('toggles this seat readiness from the roster it was given', async () => {
    await useOnline.getState().createRoom('http://localhost:8080')
    setReady.mockResolvedValueOnce(room({ members: [{ accountId: 'account-1', nickname: 'Reem', role: 'OWNER', ready: true, isConnected: false }] }))

    await useOnline.getState().toggleReady()

    expect(setReady).toHaveBeenCalledWith('http://localhost:8080', expect.anything(), 'K7QM2X', true)
    expect(useOnline.getState().members[0]?.ready).toBe(true)
  })

  it('points at the loopback server when the address field is empty', async () => {
    await useOnline.getState().createRoom('   ')
    expect(signInGuest).toHaveBeenCalledWith('http://localhost:8080', expect.objectContaining({ nickname: 'Reem', avatarId: 'owl' }))
    expect(useOnline.getState().address).toBe('http://localhost:8080')
  })

  it('clears a message on request, and forgets everything on leave', async () => {
    await useOnline.getState().createRoom('http://localhost:8080')
    useOnline.getState().setError('a message')
    expect(useOnline.getState().error).toBe('a message')

    useOnline.getState().leave()

    expect(useOnline.getState()).toMatchObject({
      credentials: null,
      code: null,
      members: [],
      isOwner: false,
      status: 'idle',
      error: null,
    })
    // Leaving is not just clearing state: the link's socket has to be shut too.
    expect(setActiveHostLink).toHaveBeenLastCalledWith(null)
  })

  it("removes a player through the server, and reports a refusal instead of editing the table locally", async () => {
    vi.useFakeTimers()
    const store = useOnline
    signInGuest.mockResolvedValueOnce({
      accountId: 'account-1',
      nickname: 'Reem',
      accessToken: 'dga_token',
      refreshToken: 'dgr_token',
      accessExpiresAt: Date.now() + 900_000,
    })
    createRoom.mockResolvedValueOnce(room())
    await store.getState().createRoom('http://localhost:8080')

    removeMember.mockResolvedValueOnce(room({ members: [room().members[0]] }))
    await store.getState().remove('account-2')

    expect(removeMember).toHaveBeenCalledWith('http://localhost:8080', expect.anything(), 'K7QM2X', 'account-2')
    expect(store.getState().members.map((member) => member.accountId)).toEqual(['account-1'])

    removeMember.mockRejectedValueOnce(new OnlineRefusal('ROOM_FORBIDDEN', 'Only the host can remove a player.', 403))
    await store.getState().remove('account-2')

    // The store shows the sentence and keeps the seats the server last described.
    expect(store.getState().error).toBe('Only the host can remove a player.')
    expect(store.getState().members.map((member) => member.accountId)).toEqual(['account-1'])
    store.getState().leave()
  })
})
