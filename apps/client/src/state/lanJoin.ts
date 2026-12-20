import { HttpPollTransport } from '../transport/HttpPollTransport'
import type { MatchTransport } from '../transport/types'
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

export interface LanJoinDeps {
  /** Injection seam for tests; production uses the real HTTP transport. */
  readonly createTransport?: (baseUrl: string, nickname: string) => MatchTransport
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

  leaveLan()
  const transport =
    deps.createTransport?.(baseUrl, nickname) ?? new HttpPollTransport(baseUrl, nickname)

  try {
    await transport.connect()
  } catch {
    transport.close()
    return { ok: false, reason: 'unreachable' }
  }

  active = transport
  transport.subscribe((view) => {
    useSession.getState().setMatch(view)
  })
  useSession.getState().setConnectionError(null)
  useSession.getState().goToLobby(useSession.getState().roomCode ?? '', nickname)
  return { ok: true }
}

export function leaveLan(): void {
  if (active !== null) {
    active.close()
    active = null
  }
}
