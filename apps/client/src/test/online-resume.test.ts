import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useOnline } from '../state/online'
import { emptyProfile, saveProfile } from '../state/profile'
import {
  ONLINE_MEMORY_KEY,
  ONLINE_MEMORY_TTL_MS,
  parseOnlineMemory,
  readOnlineMemory,
  saveOnlineMemory,
} from '../state/onlineResume'
// The real class, not the mock: a refusal has to be an `OnlineRefusal` instance for the store to tell
// "the server answered" apart from "the server was not there", which is the distinction this file is
// about.
import { OnlineRefusal } from '../transport/onlineApi'

/**
 * `ONL-17`: a reload lands back on the same seat, and a stale offer never becomes a new identity.
 *
 * The store is the seam worth testing here. The screen can only show what the store knows, and the
 * interesting claims are about an account id — one that must survive a reload, and one that must
 * *not* be quietly replaced by a fresh guest when the room is gone.
 */

const signInGuest = vi.fn()
const createRoom = vi.fn()
const joinRoom = vi.fn()
const readRoom = vi.fn()
const refreshSession = vi.fn()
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
    refreshSession: (...args: unknown[]) => refreshSession(...args),
    setReady: (...args: unknown[]) => setReady(...args),
    removeMember: (...args: unknown[]) => removeMember(...args),
    startMatch: (...args: unknown[]) => startMatch(...args),
    OnlineTransport: class {
      connect = connect
      close = close
    },
  }
})

vi.mock('../state/activeHost', () => ({
  setActiveHostLink: (...args: unknown[]) => setActiveHostLink(...args),
}))

const ADDRESS = 'http://localhost:8080'
const CODE = 'K7QM2X'

const room = () => ({
  code: CODE,
  status: 'WAITING',
  capacity: 6,
  members: [
    { accountId: 'account-1', nickname: 'Reem', role: 'OWNER', ready: false, isConnected: false },
    { accountId: 'account-2', nickname: 'Dara', role: 'PLAYER', ready: true, isConnected: false },
  ],
})

/** A record as a previous page load would have written one. */
function seed(overrides: Partial<Parameters<typeof saveOnlineMemory>[0]> = {}, savedAt?: number): void {
  saveOnlineMemory(
    {
      address: ADDRESS,
      nickname: 'Reem',
      roomCode: CODE,
      accountId: 'account-1',
      accessToken: 'dga_old',
      accessExpiresAt: Date.now() + 900_000,
      refreshToken: 'dgr_old',
      refreshExpiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
      ...overrides,
    },
    savedAt,
  )
}

/** A reload: the process keeps the storage and loses every in-memory answer. */
function reload(): void {
  useOnline.setState({
    credentials: null,
    code: null,
    members: [],
    isOwner: false,
    status: 'idle',
    error: null,
    busy: false,
    offer: null,
  })
}

describe('the online door across a reload', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    try {
      sessionStorage.clear()
    } catch {
      /* storage may be denied */
    }
    saveProfile({ ...emptyProfile(), nickname: 'Reem', avatarId: 'owl' })
    signInGuest.mockResolvedValue({
      accountId: 'account-1',
      nickname: 'Reem',
      accessToken: 'dga_token',
      refreshToken: 'dgr_token',
      accessExpiresAt: Date.now() + 900_000,
      refreshExpiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    })
    createRoom.mockResolvedValue(room())
    joinRoom.mockResolvedValue(room())
    readRoom.mockResolvedValue(room())
    refreshSession.mockResolvedValue({
      accountId: 'account-1',
      nickname: 'Reem',
      accessToken: 'dga_new',
      refreshToken: 'dgr_new',
      accessExpiresAt: Date.now() + 900_000,
      refreshExpiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    })
  })

  afterEach(() => {
    useOnline.getState().leave()
    vi.useRealTimers()
  })

  it('remembers the session and the room it is for, as one record in the tab', async () => {
    await useOnline.getState().createRoom(ADDRESS)

    expect(readOnlineMemory()).toMatchObject({
      address: ADDRESS,
      roomCode: CODE,
      accountId: 'account-1',
    })
  })

  it('offers the room back after a reload and rejoins as the same account, without signing in again', async () => {
    await useOnline.getState().createRoom(ADDRESS)
    reload()

    await useOnline.getState().findResume()
    expect(useOnline.getState().offer).toMatchObject({ roomCode: CODE, address: ADDRESS })

    await expect(useOnline.getState().resume()).resolves.toBe(true)

    // The claim in one line: the *remembered* account is what the server is asked to seat.
    expect(joinRoom).toHaveBeenCalledWith(
      ADDRESS,
      expect.objectContaining({ accountId: 'account-1' }),
      CODE,
    )
    expect(signInGuest).toHaveBeenCalledTimes(1)
    expect(useOnline.getState().status).toBe('lobby')
    expect(useOnline.getState().credentials?.accountId).toBe('account-1')
    expect(useOnline.getState().offer).toBeNull()
  })

  it('refreshes an access token that died with the tab, and remembers the rotated pair', async () => {
    seed({ accessExpiresAt: Date.now() - 1_000 })
    reload()

    await useOnline.getState().findResume()
    await expect(useOnline.getState().resume()).resolves.toBe(true)

    expect(refreshSession).toHaveBeenCalledTimes(1)
    expect(joinRoom).toHaveBeenCalledWith(
      ADDRESS,
      expect.objectContaining({ accessToken: 'dga_new' }),
      CODE,
    )
    // A refresh token presented twice is treated as theft, so the record must carry the new pair —
    // otherwise the *next* reload replays a spent token and loses the session this was meant to keep.
    expect(readOnlineMemory()).toMatchObject({ accessToken: 'dga_new', refreshToken: 'dgr_new' })
  })

  it('ends the offer when the room is gone, and does not quietly become a new guest', async () => {
    seed()
    reload()
    await useOnline.getState().findResume()

    joinRoom.mockRejectedValueOnce(new OnlineRefusal('ROOM_NOT_FOUND', 'that room has closed', 404))
    await expect(useOnline.getState().resume()).resolves.toBe(false)

    expect(useOnline.getState().error).toBe('that room has closed')
    expect(useOnline.getState().offer).toBeNull()
    expect(useOnline.getState().credentials).toBeNull()
    // The line the issue asked for: a stale offer is never silently replaced by a fresh identity.
    expect(signInGuest).not.toHaveBeenCalled()
    expect(readOnlineMemory()).toBeNull()
  })

  it('keeps the offer when the server was simply not reachable, because that is not an answer', async () => {
    seed()
    reload()
    await useOnline.getState().findResume()

    joinRoom.mockRejectedValueOnce(new OnlineRefusal('UNREACHABLE', 'the server is not answering', 0))
    await expect(useOnline.getState().resume()).resolves.toBe(false)

    expect(useOnline.getState().error).toBe('the server is not answering')
    expect(readOnlineMemory()).not.toBeNull()
    expect(useOnline.getState().offer).toMatchObject({ roomCode: CODE })
  })

  it('forgets the record on leave and on request, so the door stops asking', async () => {
    await useOnline.getState().createRoom(ADDRESS)
    useOnline.getState().leave()
    expect(readOnlineMemory()).toBeNull()

    seed()
    await useOnline.getState().findResume()
    useOnline.getState().forgetResume()
    expect(readOnlineMemory()).toBeNull()
    expect(useOnline.getState().offer).toBeNull()
  })

  it('drops a record past its window instead of offering a room nobody is in', async () => {
    seed({}, Date.now() - ONLINE_MEMORY_TTL_MS - 60_000)

    await useOnline.getState().findResume()

    expect(useOnline.getState().offer).toBeNull()
    expect(readOnlineMemory()).toBeNull()
    expect(sessionStorage.getItem(ONLINE_MEMORY_KEY)).toBeNull()
  })

  it('removes a malformed record rather than failing on it twice', () => {
    sessionStorage.setItem(ONLINE_MEMORY_KEY, '{"v":1,"address":"http://localhost:8080"}')

    expect(readOnlineMemory()).toBeNull()
    expect(sessionStorage.getItem(ONLINE_MEMORY_KEY)).toBeNull()
  })
})

describe('the remembered record', () => {
  it('accepts only a complete record', () => {
    expect(parseOnlineMemory(null)).toBeNull()
    expect(parseOnlineMemory([])).toBeNull()
    expect(parseOnlineMemory({ v: 2 })).toBeNull()
    expect(
      parseOnlineMemory({
        v: 1,
        address: ADDRESS,
        nickname: 'Reem',
        roomCode: CODE,
        accountId: 'account-1',
        accessToken: 'dga_old',
        accessExpiresAt: 1,
        refreshToken: 'dgr_old',
        refreshExpiresAt: null,
        savedAt: 1,
      }),
    ).toMatchObject({ roomCode: CODE, refreshExpiresAt: null })
  })
})
