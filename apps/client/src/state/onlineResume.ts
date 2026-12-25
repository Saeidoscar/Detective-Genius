/**
 * What the online door remembers across a reload — and the argument for remembering it at all
 * (`ONL-17`).
 *
 * The cost of forgetting is visible to a player: a reload, a phone browser evicting the tab, or an
 * accidental refresh signs them in as a *new* guest, which means a new account, a new seat, and a
 * room they can no longer get back into. The server never lost the seat — `POST /rooms/{code}/join`
 * puts the same account back on it — so what was missing was a client-side way to say "I was in room
 * K7QM2X, as this account".
 *
 * Four rules, all of them in this file rather than at a call site:
 *
 *  1. **`sessionStorage`, never `localStorage`.** It dies with the tab and is not shared between
 *     tabs, so the blast radius of a stolen record is a world that already has the tab open. Guest
 *     tokens do not survive the tab, the browser, or a device backup, which is the promise the
 *     memory-only default was making.
 *  2. **One record, not two.** The credentials and the room are written together and read together,
 *     because two keys can disagree: a stored token with no room is a session the player cannot use,
 *     and a stored room with a spent token is an offer that can only fail. A single record cannot be
 *     half-true.
 *  3. **The record is untrusted.** Anything on the origin can write to storage, so `read` parses,
 *     validates, and drops a record whose refresh token has expired or whose twelve hours are up.
 *  4. **It is a convenience, never a requirement.** Every entry point returns `null` instead of
 *     throwing when storage is denied (private mode, a locked-down WebView, a quota error). A reload
 *     that cannot resume falls back to exactly today's behaviour: a fresh guest.
 *
 * What it does *not* do is store the case. Everything on screen after a resume comes from the
 * server's own view of the room, for the same reason `resume.ts` refuses to cache a LAN match: a
 * re-rendered stale match is worse than a moment of "rejoining".
 */

import type { OnlineCredentials } from '../transport/onlineApi'

/** Tab-scoped, and separate from the LAN door's `dg:v2:resume`: the two doors want different things. */
export const ONLINE_MEMORY_KEY = 'dg:v2:online'
/** Twelve hours, the same window `resume.ts` uses: a room from yesterday is not a room you are in. */
export const ONLINE_MEMORY_TTL_MS = 12 * 60 * 60 * 1000

/** The minimum of the `Storage` interface this module needs, so a test can supply one. */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface OnlineMemory {
  readonly address: string
  readonly nickname: string
  readonly roomCode: string
  readonly accountId: string
  readonly accessToken: string
  readonly accessExpiresAt: number
  readonly refreshToken: string
  /** Epoch ms. The server's own answer for when the refresh token dies, never a guess. */
  readonly refreshExpiresAt: number | null
  readonly savedAt: number
}

interface StoredOnlineMemory extends OnlineMemory {
  readonly v: 1
}

/**
 * `sessionStorage` when the platform allows it, `null` when it does not.
 *
 * Reading `globalThis.sessionStorage` can itself throw in a locked-down context, which is why the
 * access is inside the `try` rather than beside it.
 */
function storage(): KeyValueStorage | null {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 ? value : null
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** `null` for anything that is not a complete, well-typed record. */
export function parseOnlineMemory(raw: unknown): OnlineMemory | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  if (record.v !== 1) return null

  const address = nonEmptyString(record.address)
  const nickname = nonEmptyString(record.nickname)
  const roomCode = nonEmptyString(record.roomCode)
  const accountId = nonEmptyString(record.accountId)
  const accessToken = nonEmptyString(record.accessToken)
  const refreshToken = nonEmptyString(record.refreshToken)
  const accessExpiresAt = finiteNumber(record.accessExpiresAt)
  const savedAt = finiteNumber(record.savedAt)

  if (
    address === null ||
    nickname === null ||
    roomCode === null ||
    accountId === null ||
    accessToken === null ||
    refreshToken === null ||
    accessExpiresAt === null ||
    savedAt === null
  ) {
    return null
  }

  // The refresh expiry is the one optional field: a server that did not send one leaves us with only
  // the twelve-hour window, which is stricter anyway.
  const refreshExpiresAt = record.refreshExpiresAt === null ? null : finiteNumber(record.refreshExpiresAt)

  return {
    address,
    nickname,
    roomCode,
    accountId,
    accessToken,
    accessExpiresAt,
    refreshToken,
    refreshExpiresAt,
    savedAt,
  }
}

/** True when the record can no longer lead anywhere: the tab's window passed, or the refresh died. */
export function onlineMemoryExpired(memory: OnlineMemory, now: number = Date.now()): boolean {
  if (now - memory.savedAt > ONLINE_MEMORY_TTL_MS) return true
  if (memory.savedAt > now) return true
  return memory.refreshExpiresAt !== null && memory.refreshExpiresAt <= now
}

/**
 * Writes the record. Never throws: remembering is a convenience, and a refused write must not turn a
 * successful join into an error.
 */
export function saveOnlineMemory(
  memory: Omit<OnlineMemory, 'savedAt'>,
  now: number = Date.now(),
): void {
  const store = storage()
  if (store === null) return
  const value: StoredOnlineMemory = { v: 1, ...memory, savedAt: now }
  try {
    store.setItem(ONLINE_MEMORY_KEY, JSON.stringify(value))
  } catch {
    /* quota or denied: the next reload signs in again, which is the old behaviour, not a failure */
  }
}

/** The record, or `null` — and a record that fails validation is removed rather than left to fail twice. */
export function readOnlineMemory(now: number = Date.now()): OnlineMemory | null {
  const store = storage()
  if (store === null) return null

  let raw: string | null
  try {
    raw = store.getItem(ONLINE_MEMORY_KEY)
  } catch {
    return null
  }
  if (raw === null) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    clearOnlineMemory()
    return null
  }

  const memory = parseOnlineMemory(parsed)
  if (memory === null) {
    clearOnlineMemory()
    return null
  }
  if (onlineMemoryExpired(memory, now)) {
    clearOnlineMemory()
    return null
  }
  return memory
}

export function clearOnlineMemory(): void {
  try {
    storage()?.removeItem(ONLINE_MEMORY_KEY)
  } catch {
    /* nothing to do: a record we cannot delete will fail validation on its own terms */
  }
}

/** The credentials half of a record, in the shape the transport takes. */
export function memoryToCredentials(memory: OnlineMemory): OnlineCredentials {
  return {
    accountId: memory.accountId,
    nickname: memory.nickname,
    accessToken: memory.accessToken,
    refreshToken: memory.refreshToken,
    accessExpiresAt: memory.accessExpiresAt,
    refreshExpiresAt: memory.refreshExpiresAt,
  }
}

/** The record half, from a session and the room it belongs to. */
export function memoryFrom(
  credentials: OnlineCredentials,
  address: string,
  roomCode: string,
): Omit<OnlineMemory, 'savedAt'> | null {
  const accountId = nonEmptyString(credentials.accountId)
  const accessToken = nonEmptyString(credentials.accessToken)
  const refreshToken = nonEmptyString(credentials.refreshToken)
  if (accountId === null || accessToken === null || refreshToken === null) return null
  if (!Number.isFinite(credentials.accessExpiresAt)) return null

  return {
    address,
    nickname: credentials.nickname,
    roomCode,
    accountId,
    accessToken,
    accessExpiresAt: credentials.accessExpiresAt,
    refreshToken,
    refreshExpiresAt:
      typeof credentials.refreshExpiresAt === 'number' && Number.isFinite(credentials.refreshExpiresAt)
        ? credentials.refreshExpiresAt
        : null,
  }
}
