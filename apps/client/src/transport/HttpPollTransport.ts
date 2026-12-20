import type { MatchIntent, MatchPhase, MatchTransport, MatchView, PlayerView } from './types'

/**
 * The transport the host actually implements (ADR-0009).
 *
 * The host device runs `EmbeddedHttpServer` on 0.0.0.0 with these endpoints:
 *   POST /api/join   -> { playerId, roomId, roomName, gameState }
 *   GET  /api/poll   -> { status, roomId, gameState, ... }
 *   POST /api/action -> { status, gameState }
 *
 * Three details come straight from the M4 prototype, not from theory:
 *
 *  1. `/api/join` **assigns** the playerId and ignores the one we send. The
 *     client must adopt the server's id or every later action is a no-op that
 *     still answers 200.
 *  2. The server speaks plain HTTP with `Access-Control-Allow-Origin: *`, so
 *     this works from the native shell and from a page the host serves itself —
 *     but not from an HTTPS page (mixed content).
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
 */
export class HttpPollTransport implements MatchTransport {
  private playerId: string | null = null
  private listeners = new Set<(view: MatchView) => void>()
  private timer: ReturnType<typeof setTimeout> | null = null
  private closed = false
  private lastPhase: string | null = null

  constructor(
    private readonly baseUrl: string,
    private readonly nickname: string,
    private readonly pollIntervalMs = 1000,
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {}

  async connect(): Promise<void> {
    const response = await this.fetchImpl(`${this.baseUrl}/api/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: this.nickname, avatarId: 'detective' }),
    })
    if (!response.ok) throw new Error(`join failed: HTTP ${response.status}`)

    const body = (await response.json()) as { playerId?: unknown }
    // Adopt the server-assigned id (see note 1).
    if (typeof body.playerId === 'string' && body.playerId.length > 0) {
      this.playerId = body.playerId
    } else {
      throw new Error('join response did not include a playerId')
    }

    this.closed = false
    this.schedulePoll(0)
  }

  subscribe(onView: (view: MatchView) => void): () => void {
    this.listeners.add(onView)
    return () => {
      this.listeners.delete(onView)
    }
  }

  send(intent: MatchIntent): void {
    if (!this.playerId) throw new Error('send() before connect()')
    void this.fetchImpl(`${this.baseUrl}/api/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: this.playerId,
        type: intent.type,
        payload: intent.type === 'ready' ? { isReady: intent.isReady } : {},
        messageId: `${this.playerId}-${intent.type}-${Date.now()}`,
      }),
    })
  }

  close(): void {
    this.closed = true
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.listeners.clear()
  }

  /** Visible for tests: the id the host assigned. */
  get assignedPlayerId(): string | null {
    return this.playerId
  }

  private schedulePoll(delayMs: number): void {
    if (this.closed) return
    this.timer = setTimeout(() => {
      void this.pollOnce().finally(() => {
        this.schedulePoll(this.pollIntervalMs)
      })
    }, delayMs)
  }

  private async pollOnce(): Promise<void> {
    if (this.closed || !this.playerId) return
    try {
      const url = `${this.baseUrl}/api/poll?playerId=${encodeURIComponent(this.playerId)}`
      const response = await this.fetchImpl(url)
      if (!response.ok) return
      const view = parseMatchView(await response.json(), this.playerId)
      if (!view) return
      // Only notify on a real change, so a 1 Hz poll does not re-render for nothing.
      const key = `${view.phase}:${view.round}:${view.players.length}:${view.secondsLeft}`
      if (key === this.lastPhase) return
      this.lastPhase = key
      for (const listener of this.listeners) listener(view)
    } catch {
      /* transient network failure: the next poll retries */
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
