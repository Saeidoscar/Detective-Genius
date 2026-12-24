/**
 * One place that talks to `localStorage`, so nothing else has to.
 *
 * Three failure modes decided this file. A store can be **absent** (a browser
 * that refuses storage, a private window that clears it), **corrupt** (a
 * half-written value, a hand-edited one, a JSON payload from an older schema),
 * or **too full** (a phone with no space left). None of them may take the game
 * down, and none of them may turn into a silent lie: a write that fails is
 * reported, so a screen can say "not saved" instead of showing a receipt for
 * something that never happened.
 *
 * Reads here never throw and never validate. Validation belongs to the module
 * that owns the shape — a profile knows what a profile is.
 */

/** The last write that failed, for a screen that wants to say so. */
let lastFailure: string | null = null

export function lastStorageFailure(): string | null {
  return lastFailure
}

export function clearStorageFailure(): void {
  lastFailure = null
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** Parsed JSON, or `null` when the key is missing, unreadable or not JSON. */
export function readStored(key: string): unknown {
  const store = storage()
  if (store === null) return null
  try {
    const raw = store.getItem(key)
    if (raw === null) return null
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

/** Raw string, for formats that are not JSON (there are none today). */
export function readRaw(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null
  } catch {
    return null
  }
}

/**
 * Writes JSON. Returns false when the store refused — full, blocked or absent —
 * and remembers why, so a caller can surface a real error instead of a fake
 * success.
 */
export function writeStored(key: string, value: unknown): boolean {
  const store = storage()
  if (store === null) {
    lastFailure = 'storage-unavailable'
    return false
  }
  try {
    store.setItem(key, JSON.stringify(value))
    return true
  } catch (error) {
    lastFailure = error instanceof Error ? error.name : 'storage-write-failed'
    return false
  }
}

export function removeStored(key: string): void {
  try {
    storage()?.removeItem(key)
  } catch {
    /* nothing to remove, or nothing to remove it from */
  }
}

/** A defensive copy of an array of unknown values, for shape repair. */
export function asArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : []
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

export function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

export function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback
}
