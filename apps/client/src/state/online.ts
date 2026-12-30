import { create } from 'zustand'
import { onlineApiDefault } from '../config'
import {
  DEFAULT_ONLINE_API,
  deskRequest,
  type Desk,
  OnlineRefusal,
  OnlineTransport,
  createRoom as createRoomRequest,
  joinRoom as joinRoomRequest,
  leaveRoom,
  readRoom as readRoomRequest,
  refreshSession,
  removeMember as removeMemberRequest,
  setReady as setReadyRequest,
  signInGuest,
  startMatch as startMatchRequest,
  type OnlineCredentials,
  type OnlineMember,
  type OnlineRoom,
} from '../transport/onlineApi'
import { setActiveHostLink } from './activeHost'
import { equippedAsset, readInventory } from './cosmetics'
import { readProfile } from './profile'
import {
  clearOnlineMemory,
  memoryFrom,
  memoryToCredentials,
  readOnlineMemory,
  saveOnlineMemory,
} from './onlineResume'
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
 *     subscribe to, so the lobby polls `GET /rooms/{code}` once a second and the socket opens
 *     when `POST /start` returns the first projection.
 *
 * One thing is persisted, and only in the tab (`ONL-17`): the session and the room it belongs to, in
 * `sessionStorage`, so a reload lands back on the same seat instead of signing in as a stranger.
 * `state/onlineResume.ts` argues the trade; this file's job is to write the record at the three
 * moments it changes — a join, a rotated refresh token, and a leave — and to offer it back on the way
 * in. Nothing durable ever goes to `localStorage`.
 */

export type OnlineStatus = 'idle' | 'busy' | 'lobby' | 'playing'

/** What the door offers back after a reload: where the server was, and which room. */
export interface OnlineResumeOffer {
  readonly address: string
  readonly nickname: string
  readonly roomCode: string
}

export interface OnlineState {
  /** Where the online server is, from build-time configuration. */
  readonly address: string
  readonly credentials: OnlineCredentials | null
  readonly code: string | null
  readonly members: readonly OnlineMember[]
  readonly capacity: number
  readonly seats: Record<string,number>
  readonly isOwner: boolean
  readonly status: OnlineStatus
  /** The last refusal, already a sentence the server wrote for a player. */
  readonly error: string | null
  /** The server's machine-readable refusal code, when it sent one. */
  readonly errorCode: string | null
  readonly busy: boolean
  /**
   * A room this tab was in before the page reloaded, if the server may still have a seat in it.
   *
   * An offer, not a claim: the room may have been closed, expired, started or filled in the
   * meantime, and only the server can say. Accepting it re-joins the *same* account — the account id
   * comes from the remembered session, so a resume never becomes a new identity.
   */
  readonly offer: OnlineResumeOffer | null

  desk: (address: string, request: Desk, signal?: AbortSignal) => Promise<boolean>
  createRoom: (address: string) => Promise<boolean>
  joinRoom: (address: string, code: string, password?: string) => Promise<boolean>
  toggleReady: () => Promise<void>
  /**
   * The host removes a player. The server is the authority: it refuses a player who tried this,
   * and its sentence is what the store shows. A removal is not a ban — the seat frees up and the
   * player may rejoin.
   */
  remove: (accountId: string) => Promise<void>
  start: () => Promise<boolean>
  depart: () => Promise<boolean>
  leave: () => void
  setError: (error: string | null) => void
  /**
   * Reads the tab's record once, at the door: sets `offer` when a reload could land back in a room.
   * Called by the screen rather than by this module's initialiser, so importing the store never
   * touches storage.
   */
  findResume: () => Promise<void>
  /**
   * Accepts the offer: same account, same room, a fresh `POST /join`.
   *
   * A refusal (the room closed, started, filled, or the session revoked) ends the offer and says so
   * — it does not quietly sign in as somebody new, because an empty table under a familiar banner is
   * a worse lie than a sentence. A network failure keeps the offer for a retry.
   */
  resume: () => Promise<boolean>
  /** Drops the offer and forgets the record: "I am not going back to that room." */
  forgetResume: () => void
}

/** The lobby's poll: a room has no socket until its match starts. */
const LOBBY_POLL_MS = 1000

/** Refresh a minute early: a token that expires mid-flight is a refusal the player would see. */
const REFRESH_SLACK_MS = 60_000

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

/** The machine-readable refusal code, if the failure carried one. */
function refusalCode(error: unknown): string | null {
  if (error instanceof OnlineRefusal) return error.code
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { readonly code?: unknown }).code
    return typeof code === 'string' ? code : null
  }
  return null
}

export const useOnline = create<OnlineState>()((set, get) => {
  /** Applies a room view: members, ownership, and the address the sign-in used. */
  function applyRoom(room: OnlineRoom): void {
    const accountId = get().credentials?.accountId ?? null
    const own = room.members.find((member) => member.accountId === accountId)
    set({
      code: room.code,
      members: room.members,
      capacity: room.capacity,
      seats: get().code === room.code ? get().seats : {},
      isOwner: own?.role === 'OWNER',
      status: 'lobby',
    })
  }

  /**
   * Writes the tab's record — the session and the room it is for, together.
   *
   * Called at the three moments the pair changes: a join, a rotated refresh token, and (by way of
   * `clearOnlineMemory`) a leave. There is no fourth path, which is what keeps the record from
   * describing a session or a room that is no longer true.
   */
  function remember(credentials: OnlineCredentials, code: string): void {
    const memory = memoryFrom(credentials, get().address, code)
    if (memory !== null) saveOnlineMemory(memory)
  }

  // AUTH alone does not mean we have a seat. Wait for the first personal STATE.
  async function follow(address: string, credentials: OnlineCredentials, code: string): Promise<void> {
    const link = new OnlineTransport({
      hand: () => equippedAsset('signature-style', readInventory()),
      baseUrl: address, credentials, code,
      onCredentials: (next) => {
        if (transport !== link) return
        set({ credentials: next })
        remember(next, code)
      },
    })
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await new Promise<void>((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('No match update received. The online server may be unavailable.')), 15000)
        link.subscribeHost({
          onView: (view) => {
            if (transport !== link) {
              if (get().credentials !== credentials || get().code !== code) {
                reject(new Error('Room changed'))
                return
              }
              stopPolling()
              setActiveHostLink(link)
              transport = link
              useSession.getState().setChat([])
              set({ status: 'playing', error: null })
              useSession.getState().setConnection('connected')
            }
            useSession.getState().setHost(view)
            if (view.phase === 'FINISHED') clearOnlineMemory()
            resolve()
          },
          onEvents: (events) => {
            if (transport === link) useSession.getState().pushEvents(events)
            else reject(new Error('Room subscription refused'))
          },
          onStatus: (status) => {
            if (transport === link) useSession.getState().setConnection(status)
          },
        })
        link.subscribeStatus((status) => {
          if (transport === link) useSession.getState().setConnection(status)
        })
        void link.connect().catch(reject)
      })
    } catch (error) {
      link.close()
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  function startPolling(address: string, credentials: OnlineCredentials, code: string): void {
    stopPolling()
    let pending = false
    let missed = 0
    const handle = setInterval(async () => {
      if (pending || get().busy || handle !== pollHandle) return
      pending = true
      try {
        if (credentials.accessExpiresAt - REFRESH_SLACK_MS <= Date.now()) {
          const next = await refreshSession(address, credentials)
          if (handle !== pollHandle) return
          credentials = next
          remember(next, code)
          set({ credentials: next })
        }
        const room = await readRoomRequest(address, credentials, code)
        if (handle !== pollHandle || get().busy) return
        if (missed > 0) {
          missed = 0
          useSession.getState().setConnection('connected')
        }
        if (room.status === 'IN_PROGRESS') {
          set({ busy: true })
          try { await follow(address, credentials, code) }
          finally { set({ busy: false }) }
        } else if (['FINISHED', 'CANCELLED', 'EXPIRED'].includes(room.status)) {
          stopPolling()
          clearOnlineMemory()
          set({ status: 'idle', code: null, members: [], credentials: null, error: room.status, errorCode: room.status })
        } else applyRoom(room)
      } catch (error) {
        if (handle !== pollHandle) return
        if (error instanceof OnlineRefusal && [401, 403, 404].includes(error.status)) {
          stopPolling()
          set({ error: describe(error), errorCode: refusalCode(error), status: 'idle', code: null, members: [] })
        } else if (error instanceof OnlineRefusal && error.status === 0) {
          if (++missed >= 2) useSession.getState().setConnection('unstable')
        } else set({ error: describe(error), errorCode: refusalCode(error) })
      } finally { pending = false }
    }, LOBBY_POLL_MS)
    pollHandle = handle
  }

  let unused: {base: string; nickname: string; avatarId: string | undefined; frameId: string; backdropId: string; titleId: string; signatureStyleId: string; session: OnlineCredentials} | null = null
  async function enter(
    address: string,
    join: (credentials: OnlineCredentials) => Promise<OnlineRoom>,
    signal?: AbortSignal,
  ): Promise<boolean> {
    if (get().busy || get().status === 'lobby') return false
    stopPolling()
    // The saved profile is the single source of truth for Online identity. Room
    // entry never asks for a second name or avatar; the screen routes a missing
    // display name to the existing profile screen before calling this.
    const profile = readProfile()
    const nickname = profile.nickname.trim()
    const avatarId = profile.visibility === 'minimal' ? undefined : profile.avatarId
    // Equipped frame/backdrop travel with the avatar (the backend stores both);
    // minimal visibility clears them server-side instead of leaving a stale look.
    const inventory = readInventory()
    const frameId = profile.visibility === 'minimal' ? '' : equippedAsset('frame', inventory)
    const backdropId = profile.visibility === 'minimal' ? '' : equippedAsset('background', inventory)
    // Title follows the profile's own sharing rule (`publicIdentity`): only a
    // full-visibility player broadcasts a title. The signature hand travels
    // with the avatar tiers. `title-none` is the catalog's "no title" — clear.
    const equippedTitle = equippedAsset('title', inventory)
    const titleId = profile.visibility === 'full' && equippedTitle !== 'title-none' ? equippedTitle : ''
    const signatureStyleId = profile.visibility === 'minimal' ? '' : equippedAsset('signature-style', inventory)
    if (nickname === '') {
      set({ error: null, errorCode: 'PROFILE_INCOMPLETE', status: 'idle', busy: false })
      return false
    }
    const baseUrl = address.trim() === '' ? DEFAULT_ONLINE_API : address.trim()
    set({ busy: true, error: null, errorCode: null, address: baseUrl, status: 'busy' })
    try {
      const credentials = unused?.base === baseUrl && unused.nickname === nickname && unused.avatarId === avatarId &&
        unused.frameId === frameId && unused.backdropId === backdropId &&
        unused.titleId === titleId && unused.signatureStyleId === signatureStyleId &&
        unused.session.accessExpiresAt > Date.now() + REFRESH_SLACK_MS ? unused.session :
        await signInGuest(baseUrl, { nickname, avatarId, frameId, backdropId, titleId, signatureStyleId, deviceLabel: 'web client' })
      unused = {base: baseUrl, nickname, avatarId, frameId, backdropId, titleId, signatureStyleId, session: credentials}
      const room = signal?.aborted ? null : await join(credentials)
      if (!room) {
        set({ status: 'idle', error: signal?.aborted ? null : 'NO_MATCH', errorCode: signal?.aborted ? null : 'NO_MATCH' })
        return false
      }
      unused = null
      if (signal?.aborted && room.status === 'WAITING') {
        try {
          await leaveRoom(baseUrl, credentials, room.code)
          set({status: 'idle'})
          return false
        } catch { /* Keep the seat visible if cancellation was not confirmed. */ }
      }
      if (location.hash.startsWith('#room=')) history.replaceState(null, '', location.pathname)
      set({ credentials })
      applyRoom(room)
      startPolling(baseUrl, credentials, room.code)
      remember(credentials, room.code)
      return true
    } catch (error) {
      set({ error: describe(error), errorCode: refusalCode(error), status: 'idle', credentials: null, code: null, members: [] })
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
    capacity: 4, seats: {},
    isOwner: false,
    status: 'idle',
    error: null,
    errorCode: null,
    busy: false,
    offer: null,

    desk: (address, request, signal) =>
      enter(address, credentials => deskRequest(get().address, credentials, request), signal),
    createRoom: (address) =>
      enter(address, (credentials) => createRoomRequest(get().address, credentials)),

    joinRoom: (address, code, password = '') =>
      enter(address, (credentials) => {
        const roomCode = code.trim().toUpperCase()
        return password
          ? deskRequest(get().address, credentials, { action: 'join', code: roomCode, password })
          : joinRoomRequest(get().address, credentials, roomCode)
      }),

    toggleReady: async () => {
      const { address, credentials, code, members } = get()
      if (credentials === null || code === null) return
      const own = members.find((member) => member.accountId === credentials.accountId)
      try {
        const room = await setReadyRequest(address, credentials, code, !(own?.ready ?? false))
        if (get().status === 'lobby' && get().credentials === credentials) applyRoom(room)
      } catch (error) {
        set({ error: describe(error), errorCode: refusalCode(error) })
      }
    },

    remove: async (accountId) => {
      const { address, credentials, code } = get()
      if (credentials === null || code === null) return
      try {
        const updated = await removeMemberRequest(address, credentials, code, accountId)
        if (get().status === 'lobby' && get().credentials === credentials) applyRoom(updated)
      } catch (error) {
        set({ error: describe(error), errorCode: refusalCode(error) })
      }
    },

    start: async () => {
      const { address, credentials, code } = get()
      if (credentials === null || code === null) return false
      set({ busy: true, error: null, errorCode: null })
      try {
        await startMatchRequest(address, credentials, code)
        if (get().credentials !== credentials) return false
        await follow(address, credentials, code)
        return true
      } catch (error) {
        set({ error: describe(error), errorCode: refusalCode(error), busy: false })
        return false
      } finally {
        set({ busy: false })
      }
    },

    depart: async () => {
      const { address, credentials, code, busy } = get()
      if (busy || !credentials || !code) return false
      set({ busy: true })
      try {
        await leaveRoom(address, credentials, code)
        get().leave()
        return true
      } catch (error) {
        set({ error: describe(error), errorCode: refusalCode(error) })
        return false
      } finally { set({ busy: false }) }
    },

    leave: () => {
      unused = null
      stopPolling()
      transport?.close()
      transport = null
      setActiveHostLink(null)
      // A deliberate departure is the one thing a resume must never undo.
      clearOnlineMemory()
      set({
        credentials: null,
        code: null,
        members: [],
        isOwner: false,
        status: 'idle',
        error: null,
        errorCode: null,
        busy: false,
        offer: null,
      })
    },

    setError: (error) => set({ error, errorCode: error === null ? null : get().errorCode }),

    findResume: async () => {
      const memory = readOnlineMemory()
      set({
        offer:
          memory === null
            ? null
            : { address: memory.address, nickname: memory.nickname, roomCode: memory.roomCode },
      })
    },

    resume: async () => {
      const memory = readOnlineMemory()
      if (memory === null) {
        set({ offer: null })
        return false
      }

      stopPolling()
      set({ busy: true, error: null, errorCode: null, address: memory.address, status: 'busy' })

      let credentials = memoryToCredentials(memory)
      try {
        // The account is the remembered one, so the server puts the seat back where it was. If the
        // access token aged out while the tab was closed, the refresh token buys a new pair before
        // the join — a spent refresh token revokes, which is why the record is rewritten below.
        if (credentials.accessExpiresAt - REFRESH_SLACK_MS <= Date.now()) {
          credentials = await refreshSession(memory.address, credentials)
        }
        remember(credentials, memory.roomCode)
        const current = await readRoomRequest(memory.address, credentials, memory.roomCode)
        const room = current.status === 'IN_PROGRESS' ? current :
          await joinRoomRequest(memory.address, credentials, memory.roomCode)
        set({ credentials, offer: null })
        applyRoom(room)
        startPolling(memory.address, credentials, room.code)
        remember(credentials, room.code)
        return true
      } catch (error) {
        // A refusal is an answer: the room closed, started, filled, or the session was revoked. The
        // offer ends there, and this does NOT fall through to a fresh guest — an empty table under
        // the room's name would be a worse lie than the server's sentence.
        if (error instanceof OnlineRefusal && error.status !== 0) {
          clearOnlineMemory()
          set({ offer: null })
        }
        set({ error: describe(error), errorCode: refusalCode(error), status: 'idle', credentials: null, code: null, members: [] })
        return false
      } finally {
        set({ busy: false })
      }
    },

    forgetResume: () => {
      clearOnlineMemory()
      set({ offer: null })
    },
  }
})

/** The active online link, for tests and for a screen that needs its own identity. */
export function activeOnlineTransport(): OnlineTransport | null {
  return transport
}
