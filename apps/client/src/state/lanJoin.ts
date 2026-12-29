import { HttpPollTransport } from '../transport/HttpPollTransport'
import { HostApiTransport } from '../transport/hostApi'
import type { HostIntent, HostLink } from '../transport/hostApi'
import type { MatchTransport } from '../transport/types'
import { recordMatch } from './history'
import { clearResume, saveResume } from './resume'
import { useSession } from './session'

/** The port `EmbeddedHttpServer` binds by default (see the host's start()). */
export const DEFAULT_HOST_PORT = 8099

export type JoinResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'invalid' | 'unreachable' }

/**
 * Turns what a person can type into a base URL.
 *
 * Accepts `192.168.1.5`, `192.168.1.5:8099`, `http://192.168.1.5:8099` and a
 * trailing slash, because guests will type all four. Rejects anything that is
 * not a plausible host:port rather than firing a request at a guess.
 */
export function normaliseHostAddress(raw: string): string | null {
  let value = raw.trim()
  if (value === '') return null
  value = value.replace(/^https?:\/\//i, '')
  value = value.replace(/\/+$/, '')
  if (value === '') return null

  // Strip an optional path or query without silently accepting junk.
  const slash = value.indexOf('/')
  if (slash !== -1) value = value.slice(0, slash)

  let host = value
  let port = DEFAULT_HOST_PORT

  if (value.includes(':')) {
    const parts = value.split(':')
    if (parts.length !== 2) return null
    const [rawHost, rawPort] = parts
    if (rawHost === undefined || rawHost === '') return null
    if (rawPort === undefined || !/^\d{1,5}$/.test(rawPort)) return null
    const parsed = Number(rawPort)
    if (parsed < 1 || parsed > 65535) return null
    host = rawHost
    port = parsed
  }

  // An all-numeric dotted name is an IPv4 attempt, not a hostname: if its
  // octets are out of range it is a typo, and silently treating "999.1.1.1" as
  // a DNS name would send the request somewhere nobody expects.
  const looksLikeIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
  if (looksLikeIpv4) {
    const octetsValid = host.split('.').every((octet) => Number(octet) <= 255)
    if (!octetsValid) return null
    return `http://${host}:${port}`
  }

  const isHostname = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i.test(host)
  if (!isHostname) return null

  return `http://${host}:${port}`
}

let active: MatchTransport | null = null
/**
 * The authoritative host this device is talking to.
 *
 * Two implementations, one protocol: the LAN host over HTTP, and the on-device
 * pass-the-phone host. Screens only ever see this interface.
 */
let activeHost: HostLink | null = null

export interface LanJoinDeps {
  /** Injection seam for tests; production uses the real HTTP transport. */
  readonly createTransport?: (
    baseUrl: string,
    nickname: string,
    desiredPlayerId: string | null,
  ) => MatchTransport
  /**
   * The id a previous run was given, offered back to the host (CLI-2). Null on a
   * first join. A host that has forgotten it simply assigns a new one.
   */
  readonly desiredPlayerId?: string | null
}

/** `http://192.168.1.5:8099` -> `192.168.1.5:8099`: the form a person typed. */
export function displayAddress(baseUrl: string): string {
  return baseUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

/**
 * Connects to a host on the LAN. Only reachable from the native shell: the web
 * build never renders the entry point (ADR-0009).
 */
export async function joinLanRoom(
  address: string,
  nickname: string,
  deps: LanJoinDeps = {},
): Promise<JoinResult> {
  const baseUrl = normaliseHostAddress(address)
  if (baseUrl === null) return { ok: false, reason: 'invalid' }

  const desiredPlayerId = deps.desiredPlayerId ?? null
  leaveLan()
  const transport =
    deps.createTransport?.(baseUrl, nickname, desiredPlayerId) ??
    new HttpPollTransport(baseUrl, nickname, undefined, undefined, desiredPlayerId)

  try {
    await transport.connect()
  } catch {
    transport.close()
    return { ok: false, reason: 'unreachable' }
  }

  active = transport

  // The host's word on link health, shown as-is (CLI-7).
  transport.subscribeStatus((status) => {
    useSession.getState().setConnection(status)
  })

  let remembered = false
  transport.subscribe((view) => {
    useSession.getState().setMatch(view)
    if (remembered) return
    remembered = true
    // Remembered only once the host has actually answered: an address that never
    // worked is not a room anyone wants offered back on the next launch.
    const playerId =
      transport instanceof HttpPollTransport ? transport.assignedPlayerId : desiredPlayerId
    saveResume({
      address: displayAddress(baseUrl),
      nickname,
      playerId,
      roomCode: view.roomCode,
    })
  })

  useSession.getState().setConnectionError(null)
  useSession.getState().goToLobby(useSession.getState().roomCode ?? '', nickname)
  return { ok: true }
}

/**
 * Leaves the room: closes the transport and forgets it.
 *
 * Leaving is a decision, so the rejoin offer goes with it. Going back to the
 * home screen without leaving would keep a dead room on offer forever.
 */
export function leaveLan(): void {
  if (active === null) activeHost?.close()
  if (active !== null) {
    active.close()
    active = null
  }
  activeHost = null
  clearResume()
}

/** Injection seam for tests; production builds the real transport. */
export interface HostJoinDeps {
  readonly createTransport?: (baseUrl: string, nickname: string, pin: string) => HostApiTransport
}

/**
 * Joins a V2 host: the room that runs the canonical engine and answers with a
 * per-player projection.
 *
 * A room needs its pin as well as its address — the address is where the host is,
 * the pin is which room it is. The host refuses a join without it, and the client
 * shows that refusal instead of pretending to be in a lobby.
 */
export async function joinHostRoom(
  address: string,
  nickname: string,
  pin: string,
  deps: HostJoinDeps = {},
): Promise<JoinResult> {
  const baseUrl = normaliseHostAddress(address)
  if (baseUrl === null || pin.trim() === '') return { ok: false, reason: 'invalid' }

  leaveLan()
  const transport =
    deps.createTransport?.(baseUrl, nickname, pin.trim()) ??
    new HostApiTransport(baseUrl, nickname, pin.trim())
  try {
    await transport.connect()
  } catch {
    transport.close()
    return { ok: false, reason: 'unreachable' }
  }

  active = transport
  activeHost = transport

  transport.subscribeStatus((status) => {
    useSession.getState().setConnection(status)
  })

  let remembered = false
  transport.subscribeHost({
    onView: (view) => {
      useSession.getState().setHost(view)
      // A finished match is a fact about this device's history, not about the
      // rules: record it once per room so the profile's stats are counted, not
      // invented. The host replays FINISHED on every poll; `recordMatch` dedupes.
      if (view.phase === 'FINISHED') {
        recordMatch({
          roomPin: view.roomPin,
          at: Date.now(),
          won: view.winnerPlayerId !== null && view.winnerPlayerId === view.playerId,
        })
      }
      if (remembered) return
      remembered = true
      saveResume({
        address: displayAddress(baseUrl),
        nickname,
        playerId: transport.playerId,
        roomCode: view.roomPin,
      })
    },
    onEvents: (events) => {
      useSession.getState().pushEvents(events)
    },
    onStatus: (status) => {
      useSession.getState().setConnection(status)
    },
  })

  useSession.getState().setConnectionError(null)
  useSession.getState().goToLobby('', nickname)
  return { ok: true }
}

/** Sends a game intent to the active V2 host, translating a refusal into state. */
export async function sendHostIntent(intent: HostIntent): Promise<boolean> {
  if (activeHost === null) return false
  try {
    await activeHost.sendIntent(intent)
    return true
  } catch (error) {
    useSession
      .getState()
      .setActionError(error instanceof Error ? error.message : 'intent refused')
    return false
  }
}

/** The active host link, for the chat panel to learn its own identity. */
export function activeHostTransport(): HostLink | null {
  return activeHost
}

/**
 * Installs a host that was not built here — currently the local table.
 *
 * It closes whatever was active first: two hosts at once would mean two answers
 * to `sendHostIntent`, and the loser would be whichever finished last.
 */
export function setActiveHostLink(link: HostLink | null): void {
  if (active !== null) {
    active.close()
    active = null
  }
  activeHost?.close()
  activeHost = link
}
