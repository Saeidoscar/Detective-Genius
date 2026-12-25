import { create } from 'zustand'
import { onlineApiDefault } from '../config'
import {
  DEFAULT_ONLINE_API,
  OnlineRefusal,
  OnlineTransport,
  createRoom as createRoomRequest,
  joinRoom as joinRoomRequest,
  readRoom as readRoomRequest,
  removeMember as removeMemberRequest,
  setReady as setReadyRequest,
  signInGuest,
  startMatch as startMatchRequest,
  type OnlineCredentials,
  type OnlineMember,
  type OnlineRoom,
} from '../transport/onlineApi'
import { setActiveHostLink } from './lanJoin'
import { useSession } from './session'

/**
 * The online lobby: sign in, open or join a room, ready up, start.
 *
 * Two rules hold this file together, and both are the same rule as everywhere else in the client:
 *
 *  1. **No rules.** Which rooms may start, whether this seat may start one, and what a full room
 *     means are the server's answers. This store renders `members` as they arrive and shows the
 *     server's refusal verbatim; it never computes "4 or more and even and all ready".
 *  2. **The socket starts with the match, not before.** A room before a match has no `STATE` to
 *     subscribe to, so the lobby polls `GET /rooms/{code}` (one request a second, the same cadence
 *     the LAN host uses) and the socket opens when `POST /start` returns the first projection.
 *
 * Nothing here is persisted: a reload signs in again, and the refresh token never reaches
 * `localStorage`. Keeping a guest's tokens out of storage is not an accident of the first version —
 * they are 15-minute credentials for an account nobody has claimed yet.
 */

export type OnlineStatus = 'idle' | 'busy' | 'lobby' | 'playing'

export interface OnlineState {
  /** Where the server is, as typed. Remembered in memory so a retry does not retype it. */
  readonly address: string
  readonly credentials: OnlineCredentials | null
  readonly code: string | null
  readonly members: readonly OnlineMember[]
  readonly isOwner: boolean
  readonly status: OnlineStatus
  /** The last refusal, already a sentence the server wrote for a player. */
  readonly error: string | null
  readonly busy: boolean

  createRoom: (address: string, nickname: string) => Promise<boolean>
  joinRoom: (address: string, nickname: string, code: string) => Promise<boolean>
  toggleReady: () => Promise<void>
  /**
   * The host removes a player. The server is the authority: it refuses a player who tried this,
   * and its sentence is what the store shows. A removal is not a ban — the seat frees up and the
   * player may rejoin.
   */
  remove: (accountId: string) => Promise<void>
  start: () => Promise<boolean>
  leave: () => void
  setError: (error: string | null) => void
}

/** The lobby's poll: a room has no socket until its match starts. */
const LOBBY_POLL_MS = 1000

let pollHandle: ReturnType<typeof setInterval> | null = null
let transport: OnlineTransport | null = null

function stopPolling(): void {
  if (pollHandle !== null) {
    clearInterval(pollHandle)
    pollHandle = null
  }
}

/** The message a player sees: the server's own sentence, or a plain one when there is none. */
function describe(error: unknown): string {
  if (error instanceof OnlineRefusal) return error.message
  if (error instanceof Error) return error.message
  return 'the server refused the request'
}

export const useOnline = create<OnlineState>()((set, get) => {
  /** Applies a room view: members, ownership, and the address the sign-in used. */
  function applyRoom(room: OnlineRoom): void {
    const accountId = get().credentials?.accountId ?? null
    const own = room.members.find((member) => member.accountId === accountId)
    set({
      code: room.code,
      members: room.members,
      isOwner: own?.role === 'OWNER',
      status: 'lobby',
    })
  }

  /** Polls the room until the match starts or the player leaves. */
  function startPolling(address: string, credentials: OnlineCredentials, code: string): void {
    stopPolling()
    pollHandle = setInterval(() => {
      void readRoomRequest(address, credentials, code)
        .then(applyRoom)
        .catch((error: unknown) => {
          // A room that is gone (closed, expired, cancelled by its owner) is not a link problem:
          // stop polling and say so. A transient failure keeps the loop running.
          if (error instanceof OnlineRefusal && error.status !== 0) {
            stopPolling()
            set({ error: describe(error), status: 'idle', code: null, members: [] })
          }
        })
    }, LOBBY_POLL_MS)
  }

  async function enter(
    address: string,
    nickname: string,
    join: (credentials: OnlineCredentials) => Promise<OnlineRoom>,
  ): Promise<boolean> {
    stopPolling()
    const baseUrl = address.trim() === '' ? DEFAULT_ONLINE_API : address.trim()
    set({ busy: true, error: null, address: baseUrl, status: 'busy' })
    try {
      const credentials = await signInGuest(baseUrl, { nickname, deviceLabel: 'web client' })
      const room = await join(credentials)
      set({ credentials })
      applyRoom(room)
      startPolling(baseUrl, credentials, room.code)
      return true
    } catch (error) {
      set({ error: describe(error), status: 'idle', credentials: null, code: null, members: [] })
      return false
    } finally {
      set({ busy: false })
    }
  }

  return {
    address: onlineApiDefault(),
    credentials: null,
    code: null,
    members: [],
    isOwner: false,
    status: 'idle',
    error: null,
    busy: false,

    createRoom: (address, nickname) =>
      enter(address, nickname, (credentials) => createRoomRequest(get().address, credentials)),

    joinRoom: (address, nickname, code) =>
      enter(address, nickname, (credentials) =>
        joinRoomRequest(get().address, credentials, code.trim().toUpperCase()),
      ),

    toggleReady: async () => {
      const { address, credentials, code, members } = get()
      if (credentials === null || code === null) return
      const own = members.find((member) => member.accountId === credentials.accountId)
      try {
        const room = await setReadyRequest(address, credentials, code, !(own?.ready ?? false))
        applyRoom(room)
      } catch (error) {
        set({ error: describe(error) })
      }
    },

    remove: async (accountId) => {
      const { address, credentials, code } = get()
      if (credentials === null || code === null) return
      try {
        applyRoom(await removeMemberRequest(address, credentials, code, accountId))
      } catch (error) {
        set({ error: describe(error) })
      }
    },

    start: async () => {
      const { address, credentials, code } = get()
      if (credentials === null || code === null) return false
      set({ busy: true, error: null })
      try {
        const started = await startMatchRequest(address, credentials, code)
        const link = new OnlineTransport({
          baseUrl: address,
          code,
          credentials,
          // The socket is opened here rather than at join time: before a match there is
          // nothing to subscribe to, and a subscription to nothing is an error to explain.
        })
        await link.connect()
        // Replaces whatever host was active; two answers to `sendHostIntent` is one too many.
        setActiveHostLink(link)
        transport = link
        useSession.getState().setHost(started.view)
        stopPolling()
        set({ status: 'playing' })
        return true
      } catch (error) {
        set({ error: describe(error), busy: false })
        return false
      } finally {
        set({ busy: false })
      }
    },

    leave: () => {
      stopPolling()
      transport?.close()
      transport = null
      setActiveHostLink(null)
      set({
        credentials: null,
        code: null,
        members: [],
        isOwner: false,
        status: 'idle',
        error: null,
        busy: false,
      })
    },

    setError: (error) => set({ error }),
  }
})

/** The active online link, for tests and for a screen that needs its own identity. */
export function activeOnlineTransport(): OnlineTransport | null {
  return transport
}
