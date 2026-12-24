/**
 * Where a session's credentials live on the client.
 *
 * Phase 2 of the online plan asks for a *secure client credential storage
 * abstraction* before the client can talk to the backend at all (the transport is
 * Phase 7). The abstraction exists now so the answer to "where do the tokens go?" is
 * a decision in one file, not a habit spread across components later.
 *
 * The rules it encodes, from plan §5.2:
 *
 *  - **No long-lived bearer tokens in `localStorage`.** It is readable by any script
 *    on the origin and survives the tab, the browser and, on some platforms, the
 *    device backup. Nothing in this module writes there.
 *  - **The default is memory.** A page reload means a new guest session, which costs
 *    the player a nickname and nothing else. That is the honest trade for the web
 *    build until the backend can issue a cookie-bound session.
 *  - **A tab-scoped store is available, and opt-in.** `sessionStorage` dies with the
 *    tab and is not shared between tabs, so it is the least-bad browser storage for a
 *    refresh token — but it is still readable by an XSS payload. It is offered as an
 *    adapter with that written down, not as a default.
 *  - **Stored data is untrusted.** Storage is writable by anything on the origin, so
 *    `load()` parses, validates and drops expired credentials instead of trusting a
 *    shape it once wrote.
 *
 * Android must use platform secure storage (the OS keystore, via the Capacitor shell);
 * that adapter belongs to the shell, and this interface is what it will implement.
 */

export interface SessionCredentials {
  readonly accountId: string
  readonly accessToken: string
  /** ISO-8601, UTC, as the backend sends it. */
  readonly accessExpiresAt: string
  readonly refreshToken: string
  readonly refreshExpiresAt: string
}

export interface CredentialStore {
  /** For logs and tests: which strategy is in use. Never a secret. */
  readonly kind: 'memory' | 'session'
  load(): Promise<SessionCredentials | null>
  save(credentials: SessionCredentials): Promise<void>
  clear(): Promise<void>
}

/** The minimum of the `Storage` interface this module needs, so a test can supply one. */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const STORAGE_KEY = 'dg.online.credentials'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 ? value : null
}

/** `null` for anything that is not an ISO-8601 instant the platform can parse. */
function isoTimestamp(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 40) return null
  const millis = Date.parse(value)
  return Number.isFinite(millis) ? value : null
}

/**
 * Validate an unknown value into credentials, or `null`.
 *
 * Used on the way in *and* on the way out: `save()` refuses to write something it
 * would not accept back, so a bug cannot turn into a corrupted store that only fails
 * on the next launch.
 */
export function parseCredentials(value: unknown): SessionCredentials | null {
  if (!isRecord(value)) return null

  const accountId = nonEmptyString(value.accountId)
  const accessToken = nonEmptyString(value.accessToken)
  const refreshToken = nonEmptyString(value.refreshToken)
  const accessExpiresAt = isoTimestamp(value.accessExpiresAt)
  const refreshExpiresAt = isoTimestamp(value.refreshExpiresAt)

  if (!accountId || !accessToken || !refreshToken || !accessExpiresAt || !refreshExpiresAt) return null

  return { accountId, accessToken, accessExpiresAt, refreshToken, refreshExpiresAt }
}

/** True when the refresh token itself can no longer be exchanged. */
export function refreshExpired(credentials: SessionCredentials, now: number = Date.now()): boolean {
  return Date.parse(credentials.refreshExpiresAt) <= now
}

/** True when the access token is due for replacement; a minute of slack by default. */
export function accessExpired(
  credentials: SessionCredentials,
  now: number = Date.now(),
  slackMillis = 60_000,
): boolean {
  return Date.parse(credentials.accessExpiresAt) - slackMillis <= now
}

/**
 * Credentials held for the lifetime of this module instance only.
 *
 * The default for the web build: nothing is written anywhere a later script, a
 * backup or a screenshot of devtools could find it after the page is gone.
 */
export function createMemoryCredentialStore(initial: SessionCredentials | null = null): CredentialStore {
  let held: SessionCredentials | null = initial ? parseCredentials(initial) : null

  return {
    kind: 'memory',
    async load() {
      if (held === null) return null
      if (refreshExpired(held)) {
        held = null
        return null
      }
      return held
    },
    async save(credentials) {
      const parsed = parseCredentials(credentials)
      if (parsed === null) throw new Error('refusing to store malformed credentials')
      held = parsed
    },
    async clear() {
      held = null
    },
  }
}

/**
 * Credentials in a tab-scoped `sessionStorage`, opt-in.
 *
 * What it buys: a reload inside the same tab keeps the player signed in. What it
 * costs: a refresh token is readable by any script running on the origin for as long
 * as the tab lives, so a single XSS bug becomes a session theft. That trade is
 * recorded here rather than in a comment at a call site, and the default stays
 * `memory`.
 */
export function createSessionCredentialStore(storage: KeyValueStorage): CredentialStore {
  return {
    kind: 'session',
    async load() {
      const raw = storage.getItem(STORAGE_KEY)
      if (raw === null) return null

      let parsed: unknown
      try {
        parsed = JSON.parse(raw)
      } catch {
        // A store we cannot read is a store we clear: leaving it means every launch
        // pays for the same parse failure.
        storage.removeItem(STORAGE_KEY)
        return null
      }

      const credentials = parseCredentials(parsed)
      if (credentials === null || refreshExpired(credentials)) {
        storage.removeItem(STORAGE_KEY)
        return null
      }
      return credentials
    },
    async save(credentials) {
      const parsed = parseCredentials(credentials)
      if (parsed === null) throw new Error('refusing to store malformed credentials')
      storage.setItem(STORAGE_KEY, JSON.stringify(parsed))
    },
    async clear() {
      storage.removeItem(STORAGE_KEY)
    },
  }
}

/** The key the session adapter uses; exported so a clear-on-sign-out can be checked. */
export const CREDENTIAL_STORAGE_KEY = STORAGE_KEY
