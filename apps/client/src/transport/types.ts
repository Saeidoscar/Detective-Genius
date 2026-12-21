/**
 * The client's view of a match.
 *
 * Everything here is data the host sent. The client never derives it: no
 * scoring, no thresholds, no elimination maths. If a value is not in this
 * object, the client does not know it — which is what keeps the canonical
 * rules in exactly one place (`packages/engine-core`).
 */
export type MatchPhase = 'lobby' | 'investigation' | 'answering' | 'finished'

export interface PlayerView {
  readonly id: string
  readonly nickname: string
  readonly avatarId: string
  readonly isHost: boolean
  readonly isReady: boolean
  readonly isEliminated: boolean
}

export interface MatchView {
  readonly roomCode: string
  readonly phase: MatchPhase
  /** Round number as sent by the host. The client formats it, it does not advance it. */
  readonly round: number
  /** Seconds remaining, or null when the host runs no timer for this phase. */
  readonly secondsLeft: number | null
  readonly players: readonly PlayerView[]
  /** Which player this device is. */
  readonly youId: string
}

/**
 * How well the link to the host is working.
 *
 * The client shows this rather than guessing: a guest staring at a frozen
 * lobby must be able to tell "the host is thinking" from "the host is gone"
 * (register item CLI-7).
 */
export type ConnectionState = 'connected' | 'unstable' | 'offline'

export type MatchIntent =
  | { readonly type: 'ready'; readonly isReady: boolean }
  | { readonly type: 'start' }
  | { readonly type: 'leave' }

export interface MatchTransport {
  connect(): Promise<void>
  subscribe(onView: (view: MatchView) => void): () => void
  /** Link health, pushed on transition. Returns an unsubscribe function. */
  subscribeStatus(onStatus: (status: ConnectionState) => void): () => void
  send(intent: MatchIntent): void
  close(): void
}
