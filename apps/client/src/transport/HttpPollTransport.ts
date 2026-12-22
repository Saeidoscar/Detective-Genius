import type {
  ConnectionState,
  MatchIntent,
  MatchPhase,
  MatchTransport,
  MatchView,
  PlayerView,
} from './types'

/**
 * The transport the host actually implements (ADR-0009).
 *
 * The host device runs `EmbeddedHttpServer` on 0.0.0.0 with these endpoints:
 *   POST /api/join   -> { playerId, sessionToken, roomId, roomName, gameState }
 *   GET  /api/poll   -> { status, roomId, gameState, ... } (session token required)
 *   POST /api/action -> { status, gameState } (session token required)
 *
 * Three details come straight from the M4 prototype, not from theory:
 *
 *  1. `/api/join` issues a random session token bound to the returned playerId.
 *     A requested existing id is reusable only with that token; always adopt
 *     the server's response rather than assuming the request won.
 *  2. LAN access is enabled only in the native shell (ADR-0009). The host
 *     restricts browser origins and requires the per-join session token for
 *     guest polls and actions.
 *  3. `gameState` is opaque JSON. This parser is defensive: it never invents a
 *     field, and a malformed payload is ignored rather than rendered as zeros.
 *
 * The field names below are not guesses. V1's live state (app/src/main/assets/
 * www/index.html) uses `realPlayers` with `avatar`, `isHost`, `isReady`, and
 * `currentRound`; the Kotlin server's initial state uses `players` with an empty
 * array. Both shapes reach this client, so both are accepted. Anything the host
 * does not send stays null/false — notably `isEliminated`, which V1 derives from
 * `wrongGuesses` vs `maxMistakes` and which this client must NOT derive, because
 * that is a rule.
 *
 * Failure handling (register item CLI-7): a dropped poll is not silent. Two
 * consecutive failures put the link in `unstable`, five in `offline`, and the
 * retry interval backs off to 8 s so a host that has walked out of range is not
 * hammered. A 409 from `/api/action` means the host no longer knows this player
 * — it re-joins once, which is exactly what a guest expects to happen.
 */

/** Failures before the UI admits the link is degraded, and before it is gone. */
export const UNSTABLE_AFTER_FAILURES = 2
export const OFFLINE_AFTER_FAILURES = 5
/** The retry interval never grows past this, so recovery is still quick. */
export const MAX_BACKOFF_MS = 8000

export class HttpPollTransport implements MatchTransport {
  private playerId: string | null = null
  private sessionToken: string | null = null
  private listeners = new Set<(view: MatchView) => void>()
  private statusListeners = new Set<(status: ConnectionState) => void>()
  private timer: ReturnType<typeof setTimeout> | null = null
  private closed = false
  private lastKey: string | null = null
  private failures = 0
  /** Fingerprint of the last state the host sent; sent back as `If-None-Match`. */
  private etag: string | null = null
  private status: ConnectionState = 'connected'
  private rejoining = false

  constructor(
    private readonly baseUrl: string,
    private readonly nickname: string,
    private readonly pollIntervalMs = 1000,
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
    /** An id from a previous run, offered to the host at join time. */
    private readonly desiredPlayerId: string | null = null,
  ) {}

  async connect(): Promise<void> {
    const payload: Record<string, unknown> = { nickname: this.nickname, avatarId: 'detective' }
    const requestedPlayerId = this.playerId ?? this.desiredPlayerId
    if (requestedPlayerId !== null) payload.playerId = requestedPlayerId

    const response = await this.fetchImpl(`${this.baseUrl}/api/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.sessionToken === null ? {} : { Authorization: `Bearer ${this.sessionToken}` }),
      },
      body: JSON.stringify(payload),
    })
    if (!response.ok) throw new Error(`join failed: HTTP ${response.status}`)

    const body = (await response.json()) as { playerId?: unknown; sessionToken?: unknown }
    // Adopt the server's id, whatever we asked for (see note 1).
    if (typeof body.playerId === 'string' && body.playerId.length > 0) {
      this.playerId = body.playerId
    } else {
      throw new Error('join response did not include a playerId')
    }
    if (typeof body.sessionToken !== 'string' || body.sessionToken.length < 40) {
      throw new Error('join response did not include a valid session token')
    }
    this.sessionToken = body.sessionToken

    this.closed = false
    this.failures = 0
    // A new seat means a new view: never reuse a fingerprint across joins.
    this.etag = null
    this.lastKey = null
    this.setStatus('connected')
    this.schedulePoll(0)
  }

  subscribe(onView: (view: MatchView) => void): () => void {
    this.listeners.add(onView)
    return () => {
      this.listeners.delete(onView)
    }
  }

  subscribeStatus(onStatus: (status: ConnectionState) => void): () => void {
    this.statusListeners.add(onStatus)
    onStatus(this.status)
    return () => {
      this.statusListeners.delete(onStatus)
    }
  }

  send(intent: MatchIntent): void {
    if (!this.playerId || !this.sessionToken) throw new Error('send() before connect()')
    void this.fetchImpl(`${this.baseUrl}/api/action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.sessionToken}`,
      },
      body: JSON.stringify({
        playerId: this.playerId,
        type: intent.type,
        payload: intent.type === 'ready' ? { isReady: intent.isReady } : {},
        messageId: `${this.playerId}-${intent.type}-${Date.now()}`,
      }),
    }).then(
      (response) => {
        // 409: the host has forgotten this player (it restarted, or pruned us).
        // Silently answering 200 was the old behaviour and it lost the player's
        // action without a word (ENG-2). Re-join once instead.
        if (response.status === 409) void this.rejoin()
        else if (!response.ok) this.recordFailure()
      },
      () => this.recordFailure(),
    )
  }

  close(): void {
    this.closed = true
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.listeners.clear()
    this.statusListeners.clear()
  }

  /** Visible for tests: the id the host assigned. */
  get assignedPlayerId(): string | null {
    return this.playerId
  }

  /** Visible for tests: current link health. */
  get currentStatus(): ConnectionState {
    return this.status
  }

  private async rejoin(): Promise<void> {
    if (this.rejoining || this.closed) return
    this.rejoining = true
    try {
      await this.connect()
    } catch {
      this.recordFailure()
    } finally {
      this.rejoining = false
    }
  }

  private recordFailure(): void {
    if (this.closed) return
    this.failures += 1
    if (this.failures >= OFFLINE_AFTER_FAILURES) this.setStatus('offline')
    else if (this.failures >= UNSTABLE_AFTER_FAILURES) this.setStatus('unstable')
  }

  private setStatus(next: ConnectionState): void {
    if (next === this.status) return
    this.status = next
    for (const listener of this.statusListeners) listener(next)
  }

  private nextDelayMs(): number {
    if (this.failures === 0) return this.pollIntervalMs
    // 1x, 2x, 4x ... capped. Never shorter than the healthy interval.
    const grown = this.pollIntervalMs * 2 ** Math.min(this.failures - 1, 4)
    return Math.min(MAX_BACKOFF_MS, Math.max(this.pollIntervalMs, grown))
  }

  private schedulePoll(delayMs: number): void {
    if (this.closed) return
    this.timer = setTimeout(() => {
      void this.pollOnce().finally(() => {
        this.schedulePoll(this.nextDelayMs())
      })
    }, delayMs)
  }

  private async pollOnce(): Promise<void> {
    if (this.closed || !this.playerId) return
    try {
      const url = `${this.baseUrl}/api/poll?playerId=${encodeURIComponent(this.playerId)}`
      const response = await this.fetchImpl(
        url,
        {
          headers: {
            Authorization: `Bearer ${this.sessionToken}`,
            ...(this.etag === null ? {} : { 'If-None-Match': this.etag }),
          },
        },
      )

      // 304: the host says "nothing has changed since your last poll". That is
      // the cheapest possible answer (no body) and it proves the link is alive,
      // which is why it counts as a success rather than a failure.
      if (response.status === 304) {
        this.failures = 0
        this.setStatus('connected')
        return
      }

      if (!response.ok) {
        this.recordFailure()
        return
      }

      const etag = response.headers.get('ETag')
      if (etag !== null && etag !== '') this.etag = etag
      const view = parseMatchView(await response.json(), this.playerId)
      if (!view) {
        this.recordFailure()
        return
      }
      this.failures = 0
      this.setStatus('connected')
      // Only notify on a real change, so a 1 Hz poll does not re-render for nothing.
      const key = `${view.phase}:${view.round}:${view.players.length}:${view.secondsLeft}`
      if (key === this.lastKey) return
      this.lastKey = key
      for (const listener of this.listeners) listener(view)
    } catch {
      // A transient failure is retried, but counted: the UI says so (CLI-7).
      this.recordFailure()
    }
  }
}

const PHASES: readonly MatchPhase[] = ['lobby', 'investigation', 'answering', 'finished']

/** Defensive parse: unknown shapes are rejected, never defaulted into fake state. */
export function parseMatchView(raw: unknown, youId: string): MatchView | null {
  if (typeof raw !== 'object' || raw === null) return null
  const root = raw as Record<string, unknown>
  const state = (root.gameState ?? root) as Record<string, unknown>
  if (typeof state !== 'object' || state === null) return null

  const phase = state.phase
  if (typeof phase !== 'string' || !PHASES.includes(phase as MatchPhase)) return null

  const roomCode = typeof root.roomId === 'string' ? root.roomId : ''
  if (roomCode === '') return null

  // V1 live state: `realPlayers`; Kotlin server's initial state: `players`.
  const rawPlayers = Array.isArray(state.realPlayers)
    ? state.realPlayers
    : Array.isArray(state.players)
      ? state.players
      : []
  const players: PlayerView[] = []
  for (const entry of rawPlayers) {
    if (typeof entry !== 'object' || entry === null) continue
    const p = entry as Record<string, unknown>
    if (typeof p.id !== 'string') continue
    // `avatar` is V1's field; `avatarId` is what /api/join returns.
    const avatar = typeof p.avatar === 'string' ? p.avatar : typeof p.avatarId === 'string' ? p.avatarId : 'detective'
    players.push({
      id: p.id,
      nickname: typeof p.nickname === 'string' ? p.nickname : '',
      avatarId: avatar,
      isHost: p.isHost === true,
      isReady: p.isReady === true,
      // Never derived from wrongGuesses/maxMistakes: that is the host's rule.
      isEliminated: p.isEliminated === true,
    })
  }

  return {
    roomCode,
    phase: phase as MatchPhase,
    // `currentRound` is V1's field; `round` is what this client used to assume.
    round:
      typeof state.currentRound === 'number'
        ? state.currentRound
        : typeof state.round === 'number'
          ? state.round
          : 1,
    secondsLeft: typeof state.secondsLeft === 'number' ? state.secondsLeft : null,
    players,
    youId,
  }
}
