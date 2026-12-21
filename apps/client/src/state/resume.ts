/**
 * The one thing worth remembering across a process kill: which room you were in.
 *
 * V1 resumes a match after the app is closed; V2 lost the room, the nickname and
 * the host-assigned `playerId` with the process (register item CLI-2). What is
 * stored here is deliberately *not* game state:
 *
 *   - the host's address, so the guest does not retype it;
 *   - the nickname, so the host sees the same person;
 *   - the `playerId` the host assigned, offered back at join time. A host that
 *     still knows that id (ENG-2) puts the player back on their seat.
 *
 * Everything on screen after a resume comes from a fresh `/api/poll`. Caching a
 * match and re-rendering it would show a game that may no longer exist, which is
 * worse than a moment of "reconnecting" — the M6 rule, applied to resume.
 *
 * The record expires: a room from yesterday is not a room you are in.
 */

export const RESUME_KEY = 'dg:v2:resume'
export const RESUME_TTL_MS = 12 * 60 * 60 * 1000

export interface ResumeRecord {
  readonly address: string
  readonly nickname: string
  readonly playerId: string | null
  readonly roomCode: string
  readonly savedAt: number
}

interface StoredResume extends ResumeRecord {
  readonly v: 1
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    // Private mode or a locked-down WebView: remembering is a convenience, not
    // a requirement, and it must never break joining.
    return null
  }
}

export function saveResume(record: Omit<ResumeRecord, 'savedAt'>, now = Date.now()): void {
  const store = storage()
  if (store === null) return
  const value: StoredResume = { v: 1, ...record, savedAt: now }
  try {
    store.setItem(RESUME_KEY, JSON.stringify(value))
  } catch {
    /* quota or denied: nothing to do, the next join still works */
  }
}

/** Reads the record, discarding anything stale or malformed. */
export function readResume(now = Date.now()): ResumeRecord | null {
  const store = storage()
  if (store === null) return null
  let raw: string | null
  try {
    raw = store.getItem(RESUME_KEY)
  } catch {
    return null
  }
  if (raw === null) return null

  const parsed = parseResume(raw)
  if (parsed === null) {
    clearResume()
    return null
  }
  if (now - parsed.savedAt > RESUME_TTL_MS || parsed.savedAt > now) {
    clearResume()
    return null
  }
  return parsed
}

export function clearResume(): void {
  try {
    storage()?.removeItem(RESUME_KEY)
  } catch {
    /* nothing to do */
  }
}

/** Exported for tests: the strict validation, without touching storage. */
export function parseResume(raw: string): ResumeRecord | null {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  if (record.v !== 1) return null

  const { address, nickname, roomCode, playerId, savedAt } = record
  if (typeof address !== 'string' || address.trim() === '') return null
  if (typeof nickname !== 'string') return null
  if (typeof roomCode !== 'string') return null
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt)) return null
  if (playerId !== null && typeof playerId !== 'string') return null

  return {
    address,
    nickname,
    roomCode,
    playerId: typeof playerId === 'string' && playerId !== '' ? playerId : null,
    savedAt,
  }
}
