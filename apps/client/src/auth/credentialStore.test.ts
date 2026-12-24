import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CREDENTIAL_STORAGE_KEY,
  accessExpired,
  createMemoryCredentialStore,
  createSessionCredentialStore,
  parseCredentials,
  refreshExpired,
  type KeyValueStorage,
  type SessionCredentials,
} from './credentialStore'

const NOW = Date.parse('2026-01-01T00:00:00Z')

function credentials(overrides: Partial<SessionCredentials> = {}): SessionCredentials {
  return {
    accountId: '11111111-2222-3333-4444-555555555555',
    accessToken: 'dga_access-token',
    accessExpiresAt: '2099-01-01T00:15:00Z',
    refreshToken: 'dgr_refresh-token',
    refreshExpiresAt: '2099-01-31T00:00:00Z',
    ...overrides,
  }
}

/** A `Storage` stand-in, so a test can watch exactly what is written. */
function fakeStorage(initial: Record<string, string> = {}): KeyValueStorage & { readonly data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('parseCredentials', () => {
  it('accepts the shape the backend sends', () => {
    const parsed = parseCredentials(credentials())

    expect(parsed).not.toBeNull()
    expect(parsed?.refreshToken).toBe('dgr_refresh-token')
  })

  it('drops anything that is not the shape, rather than trusting storage', () => {
    const cases: unknown[] = [
      null,
      undefined,
      'string',
      42,
      [],
      {},
      { ...credentials(), accessToken: '' },
      { ...credentials(), refreshToken: 7 },
      { ...credentials(), accessExpiresAt: 'tomorrow' },
      { ...credentials(), refreshExpiresAt: undefined },
      { ...credentials(), accountId: 'x'.repeat(600) },
    ]

    for (const value of cases) {
      expect(parseCredentials(value), JSON.stringify(value)).toBeNull()
    }
  })

  it('ignores extra fields instead of failing on a newer backend', () => {
    const parsed = parseCredentials({ ...credentials(), deviceLabel: 'Pixel 7' })

    expect(parsed).toEqual(credentials())
    expect(Object.keys(parsed ?? {})).not.toContain('deviceLabel')
  })
})

describe('expiry helpers', () => {
  it('treats an access token as due a minute before it actually dies', () => {
    const held = credentials()

    // Inside the 60 s slack the token is already treated as expired.
    expect(accessExpired(held, Date.parse('2099-01-01T00:14:30Z'))).toBe(true)
    expect(accessExpired(held, Date.parse('2099-01-01T00:13:00Z'))).toBe(false)
  })

  it('only calls a session dead when the refresh token is', () => {
    const held = credentials()

    expect(refreshExpired(held, NOW)).toBe(false)
    expect(refreshExpired(held, Date.parse('2099-01-31T00:00:00Z'))).toBe(true)
  })
})

describe('memory store', () => {
  it('round-trips credentials and clears them without touching storage', async () => {
    const store = createMemoryCredentialStore()
    expect(store.kind).toBe('memory')
    expect(await store.load()).toBeNull()

    await store.save(credentials())
    expect(await store.load()).toEqual(credentials())

    await store.clear()
    expect(await store.load()).toBeNull()
  })

  it('refuses to store something it could not read back', async () => {
    const store = createMemoryCredentialStore()

    await expect(store.save({ ...credentials(), accessToken: '' })).rejects.toThrow(/malformed/)
    expect(await store.load()).toBeNull()
  })

  it('forgets credentials whose refresh token has expired', async () => {
    const store = createMemoryCredentialStore()
    await store.save(credentials())

    vi.useFakeTimers()
    vi.setSystemTime(Date.parse('2099-02-01T00:00:00Z'))

    expect(await store.load()).toBeNull()
    // And they stay gone: the second read does not resurrect them.
    vi.setSystemTime(NOW)
    expect(await store.load()).toBeNull()
  })

  it('keeps two instances independent', async () => {
    const first = createMemoryCredentialStore()
    const second = createMemoryCredentialStore()

    await first.save(credentials())

    expect(await second.load()).toBeNull()
  })
})

describe('session store', () => {
  it('persists under one key and restores the same credentials', async () => {
    const storage = fakeStorage()
    const store = createSessionCredentialStore(storage)

    expect(store.kind).toBe('session')
    await store.save(credentials())

    expect([...storage.data.keys()]).toEqual([CREDENTIAL_STORAGE_KEY])
    const restored = await createSessionCredentialStore(storage).load()
    expect(restored).toEqual(credentials())
  })

  it('clears the key, not the whole store', async () => {
    const storage = fakeStorage({ 'unrelated.key': 'keep me' })
    const store = createSessionCredentialStore(storage)

    await store.save(credentials())
    await store.clear()

    expect(storage.data.has(CREDENTIAL_STORAGE_KEY)).toBe(false)
    expect(storage.getItem('unrelated.key')).toBe('keep me')
  })

  it('deletes unreadable or expired entries instead of retrying them forever', async () => {
    const broken = fakeStorage({ [CREDENTIAL_STORAGE_KEY]: '{not json' })
    expect(await createSessionCredentialStore(broken).load()).toBeNull()
    expect(broken.data.has(CREDENTIAL_STORAGE_KEY)).toBe(false)

    const wrongShape = fakeStorage({ [CREDENTIAL_STORAGE_KEY]: JSON.stringify({ accountId: 'only' }) })
    expect(await createSessionCredentialStore(wrongShape).load()).toBeNull()
    expect(wrongShape.data.has(CREDENTIAL_STORAGE_KEY)).toBe(false)

    const expired = fakeStorage({
      [CREDENTIAL_STORAGE_KEY]: JSON.stringify(credentials({ refreshExpiresAt: '2020-01-01T00:00:00Z' })),
    })
    expect(await createSessionCredentialStore(expired).load()).toBeNull()
    expect(expired.data.has(CREDENTIAL_STORAGE_KEY)).toBe(false)
  })

  it('refuses to write malformed credentials', async () => {
    const storage = fakeStorage()
    const store = createSessionCredentialStore(storage)

    await expect(store.save({ ...credentials(), refreshToken: '' })).rejects.toThrow(/malformed/)
    expect(storage.data.size).toBe(0)
  })

  it('never writes to localStorage, whatever the browser offers', async () => {
    localStorage.clear()
    const storage = fakeStorage()
    const store = createSessionCredentialStore(storage)

    await store.save(credentials())
    await store.save(credentials({ accessToken: 'dga_second-token' }))

    // The adapter only knows the storage it was handed, and the plan forbids a
    // long-lived bearer token in localStorage (§5.2) — so it must still be empty.
    expect(localStorage.getItem(CREDENTIAL_STORAGE_KEY)).toBeNull()
    expect(localStorage.length).toBe(0)
    expect(storage.data.size).toBe(1)
  })
})
