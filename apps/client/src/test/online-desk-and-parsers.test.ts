import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  OnlineRefusal,
  browse,
  deskRequest,
  readRoom,
  signInGuest,
  supportsProtocol,
  ONLINE_PROTOCOL,
  type OnlineCredentials,
} from '../transport/onlineApi'

/**
 * The desk, the room parser and the guest sign-in, from the client's side.
 *
 * Written because the milestone that added the desk (`GET /api/v1/desk`,
 * `POST /api/v1/desk/{create|quick|join}`) and the room-password invitation also
 * deleted the tests that covered the old join-by-address path, and the client's
 * branch-coverage gate noticed before a player would have. Everything here is a
 * case a happy path skips: a directory entry with no host or language, a room
 * whose optional fields the server omitted, a token response whose expiry is not
 * a date, and a cosmetic the player cleared rather than changed.
 */

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })

interface Call {
  readonly url: string
  readonly method: string
  readonly body: unknown
  readonly authorization: string | null
}

function fakeFetch(responses: Array<() => Response | Promise<Response>>) {
  const calls: Call[] = []
  let next = 0
  const impl: typeof fetch = async (input, init) => {
    const headers = (init?.headers ?? {}) as Record<string, string>
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
      authorization: headers.Authorization ?? headers.authorization ?? null,
    })
    const make = responses[Math.min(next, responses.length - 1)]
    next += 1
    if (!make) throw new Error('no response queued')
    return make()
  }
  return { calls, impl }
}

/**
 * `browse` and `deskRequest` take no `RequestOptions` (they are one request with no
 * clock of their own), so the only way to stand in for the network is the global.
 */
function stubFetch(impl: typeof fetch): void {
  vi.stubGlobal('fetch', impl)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const credentials = (overrides: Partial<OnlineCredentials> = {}): OnlineCredentials => ({
  accountId: 'acct-1',
  nickname: 'Detective',
  accessToken: 'dga_test',
  refreshToken: 'dgr_test',
  accessExpiresAt: 0,
  ...overrides,
})

describe('browse · the waiting-table directory', () => {
  it('keeps complete entries, drops junk, and fills what a row may omit', async () => {
    const { calls, impl } = fakeFetch([
      () =>
        json([
          { code: 'ABC123', name: 'Rooftop', host: 'Ada', count: 2, capacity: 6, language: 'fa', locked: true },
          { code: 'DEF456', name: 'Quiet room', count: 1, capacity: 4 },
          null,
          { name: 'no code', count: 1, capacity: 4 },
          { code: 'GHI789', name: 'bad count', count: '2', capacity: 4 },
          { code: 'JKL012', name: 'bad capacity', count: 2, capacity: null },
        ]),
    ])

    stubFetch(impl)
    const listing = await browse('http://server.example/')

    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe('http://server.example/api/v1/desk')
    expect(calls[0]?.method).toBe('GET')
    expect(listing).toHaveLength(2)
    expect(listing[0]).toEqual({
      code: 'ABC123',
      name: 'Rooftop',
      host: 'Ada',
      count: 2,
      capacity: 6,
      language: 'fa',
      locked: true,
    })
    // No host, no language, no `locked`: defaults, not undefined fields.
    expect(listing[1]).toEqual({
      code: 'DEF456',
      name: 'Quiet room',
      count: 1,
      capacity: 4,
      language: 'en',
      locked: false,
    })
  })

  it('treats an empty host as absent, and a non-true locked as unlocked', async () => {
    const { impl } = fakeFetch([
      () => json([
        { code: 'XYZ999', name: 'Open', host: '', count: 0, capacity: 8, language: 'en', locked: 'yes' },
      ]),
    ])

    stubFetch(impl)
    const [row] = await browse('http://server.example')

    expect(row).not.toHaveProperty('host')
    expect(row?.locked).toBe(false)
    expect(row?.count).toBe(0)
  })

  it('refuses a directory that is not a list', async () => {
    const { impl } = fakeFetch([() => json({ rooms: [] })])

    stubFetch(impl)
    await expect(browse('http://server.example')).rejects.toThrow('Invalid directory')
  })

  it('surfaces the server’s own error envelope', async () => {
    const { impl } = fakeFetch([
      () => json({ error: { code: 'SERVICE_UNAVAILABLE', message: 'the desk is closed' } }, 503),
    ])

    stubFetch(impl)
    const failure = await browse('http://server.example').catch((error: unknown) => error)

    expect(failure).toBeInstanceOf(OnlineRefusal)
    expect((failure as OnlineRefusal).code).toBe('SERVICE_UNAVAILABLE')
    expect((failure as OnlineRefusal).status).toBe(503)
    // A refusal with no envelope falls back to the status, never to a crash.
    stubFetch(fakeFetch([() => json(null, 500)]).impl)
    const bare = await browse('http://server.example').catch((error: unknown) => error)
    expect((bare as OnlineRefusal).code).toBe('HTTP_500')
  })
})

describe('deskRequest · create and join', () => {
  // `POST /api/v1/desk/quick` exists on the server, but the client's `Desk.action` union
  // is `'join' | 'create'` and nothing calls it: recorded as a gap, not papered over here.
  it('posts everything but the action, with the token, and reads a wrapped room', async () => {
    const { calls, impl } = fakeFetch([
      () => json({ room: { code: 'QK4RTZ', status: 'WAITING', capacity: 6 } }),
    ])

    stubFetch(impl)
    const room = await deskRequest('http://server.example', credentials(), {
      action: 'create',
      name: 'Friday table',
      password: 'hunter22',
      listed: true,
      language: 'fa',
      capacity: 6,
    })

    expect(calls[0]?.url).toBe('http://server.example/api/v1/desk/create')
    expect(calls[0]?.method).toBe('POST')
    expect(calls[0]?.authorization).toBe('Bearer dga_test')
    expect(calls[0]?.body).toEqual({
      name: 'Friday table',
      password: 'hunter22',
      listed: true,
      language: 'fa',
      capacity: 6,
    })
    expect(room).toEqual({ code: 'QK4RTZ', status: 'WAITING', capacity: 6, members: [] })
  })

  it('refuses a room it cannot identify, rather than inventing a code', async () => {
    const { impl } = fakeFetch([() => json({ status: 'WAITING', capacity: 4 })])

    stubFetch(impl)
    await expect(
      deskRequest('http://server.example', credentials(), { action: 'create' }),
    ).rejects.toBeInstanceOf(OnlineRefusal)
  })
})

describe('readRoom · what the room parser tolerates', () => {
  it('defaults every optional member field and keeps only parsable members', async () => {
    const { impl } = fakeFetch([
      () =>
        json({
          code: 'ABC123',
          members: [
            { accountId: 'acct-1' },
            { accountId: 'acct-2', nickname: 'Ada', role: 'PLAYER', ready: true, isConnected: true },
            { nickname: 'no id' },
          ],
        }),
    ])

    const room = await readRoom('http://server.example', credentials(), 'ABC123', { fetchImpl: impl })

    expect(room.members).toHaveLength(2)
    expect(room.members[0]).toEqual({
      accountId: 'acct-1',
      nickname: '',
      avatarId: '',
      frameId: null,
      backdropId: null,
      titleId: null,
      signatureStyleId: null,
      role: 'PLAYER',
      ready: false,
      isConnected: false,
    })
    expect(room.members[1]?.role).toBe('PLAYER')
    expect(room.members[1]?.isConnected).toBe(true)
    expect(room.status).toBe('')
    expect(room.capacity).toBe(0)
  })

  it('reads the owner role only from OWNER, and a null body as a refusal', async () => {
    const owner = fakeFetch([
      () => json({ code: 'ABC123', capacity: 4, members: [{ accountId: 'a', role: 'OWNER' }] }),
    ])
    const room = await readRoom('http://server.example', credentials(), 'ABC123', { fetchImpl: owner.impl })
    expect(room.members[0]?.role).toBe('OWNER')

    const empty = fakeFetch([() => json(null)])
    await expect(
      readRoom('http://server.example', credentials(), 'ABC123', { fetchImpl: empty.impl }),
    ).rejects.toBeInstanceOf(OnlineRefusal)
  })
})

describe('signInGuest · the first request any client makes', () => {
  const issued = (overrides: Record<string, unknown> = {}) => ({
    accountId: 'acct-1',
    accessToken: 'dga_new',
    refreshToken: 'dgr_new',
    accessExpiresAt: '2026-12-24T18:18:11.412Z',
    refreshExpiresAt: '2027-01-23T18:18:11.412Z',
    ...overrides,
  })

  it('trusts the server’s profile when the player names nothing', async () => {
    const { calls, impl } = fakeFetch([
      () => json(issued({ profile: { nickname: 'Ada', frameId: 'brass', titleId: 'chief' } })),
    ])

    const session = await signInGuest('http://server.example', { fetchImpl: impl })

    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe('http://server.example/api/v1/auth/guest')
    expect(calls[0]?.body).toEqual({ deviceLabel: 'web client', locale: 'en' })
    expect(session.nickname).toBe('Ada')
    expect(session.accessExpiresAt).toBe(Date.parse('2026-12-24T18:18:11.412Z'))
    expect(session.refreshExpiresAt).toBe(Date.parse('2027-01-23T18:18:11.412Z'))
  })

  it('falls back to “Detective” when there is no profile at all', async () => {
    const { impl } = fakeFetch([() => json(issued())])

    const session = await signInGuest('http://server.example', { fetchImpl: impl })

    expect(session.nickname).toBe('Detective')
  })

  it('does not PATCH cosmetics the profile already has', async () => {
    const { calls, impl } = fakeFetch([
      () => json(issued({ profile: { frameId: 'brass', backdropId: 'rain', titleId: 'chief', signatureStyleId: 'ink' } })),
    ])

    await signInGuest('http://server.example', {
      fetchImpl: impl,
      frameId: 'brass',
      backdropId: 'rain',
      titleId: 'chief',
      signatureStyleId: 'ink',
    })

    expect(calls).toHaveLength(1)
  })

  it('clears a cosmetic with an empty string and leaves absent ones alone', async () => {
    const { calls, impl } = fakeFetch([
      () => json(issued({ profile: { frameId: 'brass', backdropId: 'rain' } })),
      () => json({}),
    ])

    await signInGuest('http://server.example', {
      fetchImpl: impl,
      frameId: null,
      avatarId: 'detective',
      nickname: '  Ada  ',
    })

    expect(calls).toHaveLength(2)
    expect(calls[1]?.url).toBe('http://server.example/api/v1/me/profile')
    expect(calls[1]?.method).toBe('PATCH')
    expect(calls[1]?.authorization).toBe('Bearer dga_new')
    expect(calls[1]?.body).toEqual({ nickname: 'Ada', avatarId: 'detective', frameId: '' })
  })

  it('survives an expiry that is not a date, and remembers no refresh lifetime', async () => {
    const now = 1_700_000_000_000
    const { impl } = fakeFetch([
      () => json(issued({ accessExpiresAt: 'soon', refreshExpiresAt: undefined })),
    ])

    const session = await signInGuest('http://server.example', { fetchImpl: impl, now: () => now })

    expect(session.accessExpiresAt).toBe(now + 15 * 60 * 1000)
    expect(session.refreshExpiresAt ?? null).toBeNull()
  })

  it('refuses a body with no session in it', async () => {
    const { impl } = fakeFetch([() => json({ accountId: 'acct-1', refreshToken: 'dgr_new' })])

    const failure = await signInGuest('http://server.example', { fetchImpl: impl }).catch((error: unknown) => error)

    expect((failure as OnlineRefusal).code).toBe('BAD_RESPONSE')
    expect((failure as OnlineRefusal).status).toBe(200)
  })

  it('sends the device label it was given, and refuses a server that cannot be reached', async () => {
    const reachable = fakeFetch([() => json(issued())])
    await signInGuest('http://server.example', { fetchImpl: reachable.impl, deviceLabel: 'Persian web' })
    expect(reachable.calls[0]?.body).toEqual({ deviceLabel: 'Persian web', locale: 'en' })

    const unreachable: typeof fetch = async () => {
      throw new TypeError('Failed to fetch')
    }
    const failure = await signInGuest('http://server.example', { fetchImpl: unreachable }).catch(
      (error: unknown) => error,
    )
    expect((failure as OnlineRefusal).code).toBe('UNREACHABLE')
    expect((failure as OnlineRefusal).status).toBe(0)
  })
})

describe('supportsProtocol', () => {
  it('accepts exactly the version this client renders', () => {
    expect(supportsProtocol([ONLINE_PROTOCOL])).toBe(true)
    expect(supportsProtocol([2, ONLINE_PROTOCOL])).toBe(true)
    expect(supportsProtocol([2])).toBe(false)
    expect(supportsProtocol([])).toBe(false)
  })
})
