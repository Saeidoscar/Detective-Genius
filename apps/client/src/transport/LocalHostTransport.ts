import { parseHostView, toMatchView } from './hostApi'
import type {
  HostEvent,
  HostIntent,
  HostLink,
  HostTransportEvents,
  HostView,
} from './hostApi'
import type { ConnectionState, MatchView } from './types'
import { loadLocalEngine, type LocalEngineModule } from '../engine/localEngine'
import type { LocalTable } from '../engine/generated/engine.js'

/** One phone, several detectives. The seat ids are stable for the whole case. */
export interface LocalSeat {
  readonly id: string
  readonly nickname: string
  readonly avatarId: string
}

/** Who is holding the phone right now, and whether the screen is still covered. */
export interface LocalTurn {
  readonly playerId: string
  readonly nickname: string
  /** True while the "pass the phone" cover is up: nothing of the next hand shows. */
  readonly awaitingHandover: boolean
}

export interface LocalHostOptions {
  readonly seats: readonly LocalSeat[]
  /** Deterministic shuffle for tests. Production leaves it undefined. */
  readonly seed?: number
  readonly pin?: string
  /** Test seam: inject a preloaded engine instead of importing the chunk. */
  readonly engine?: LocalEngineModule
}

/**
 * The pass-the-phone host.
 *
 * One device is authoritative for a whole table: it holds a `LocalTable` — the
 * canonical Kotlin engine compiled to JavaScript — and speaks the same intent
 * protocol the LAN host speaks over HTTP. Every screen therefore works
 * unchanged: `sendHostIntent` reaches this class, this class asks the engine,
 * and the answer is the engine's own projection, encoded by the same
 * `WireEncoding` allowlist the HTTP host uses.
 *
 * What this class does *own* is turn-taking, which is host bookkeeping rather
 * than a game rule (the LAN host owns the same kind of thing: rate limits,
 * session tokens, which player a poll belongs to). Concretely:
 *
 *  - during question writing and answering every seat acts exactly once, so a
 *    finished submission moves the phone to the next seat that still owes one;
 *  - during investigation seats pass the phone explicitly, because a detective
 *    may make several deductions in a row;
 *  - whenever the phone moves, the cover comes down first
 *    (`awaitingHandover`), so the next person never sees the previous hand.
 *
 * It never decides whether an answer is right, how many mistakes are left, who
 * is eliminated, or who won. Those arrive as facts in the projection.
 */
export class LocalPassAndPlayHost implements HostLink {
  readonly serverEcho = true
  readonly roomPin: string
  readonly seats: readonly LocalSeat[]

  private readonly engineModule: LocalEngineModule | null
  private readonly seed: number
  private local: LocalTable | null = null
  private activeIndex = 0
  private awaiting = true
  private lastPhase: HostView['phase'] | null = null
  private lastSignature = ''
  private lastRound = ''
  private closed = false
  private clock: ReturnType<typeof setInterval> | null = null
  private pendingActors: string[] = []

  private readonly viewListeners = new Set<(view: MatchView) => void>()
  private readonly statusListeners = new Set<(status: ConnectionState) => void>()
  private readonly turnListeners = new Set<(turn: LocalTurn) => void>()
  private hostListeners: HostTransportEvents | null = null

  constructor(options: LocalHostOptions) {
    this.seats = options.seats
    this.engineModule = options.engine ?? null
    this.seed = options.seed ?? (Date.now() % 2147483647)
    this.roomPin = options.pin ?? `DG-${String(1000 + (this.seed % 9000)).padStart(4, '0')}`
  }

  get playerId(): string | null {
    return this.seats[this.activeIndex]?.id ?? null
  }

  get activeSeat(): LocalSeat | null {
    return this.seats[this.activeIndex] ?? null
  }

  get turn(): LocalTurn | null {
    const seat = this.activeSeat
    if (seat === null) return null
    return { playerId: seat.id, nickname: seat.nickname, awaitingHandover: this.awaiting }
  }

  /** Creates the table, seats everyone, and deals the case. */
  async connect(): Promise<void> {
    const module = this.engineModule ?? (await loadLocalEngine())
    const table = new module.LocalTable(this.roomPin, this.seats[0]?.id ?? 's1', this.seed)

    for (const seat of this.seats) {
      const refusal = table.addPlayer(seat.id, seat.nickname, seat.avatarId)
      if (refusal !== null) throw new Error(refusal)
    }
    for (const seat of this.seats) {
      const refusal = table.setReady(seat.id, true)
      if (refusal !== null) throw new Error(refusal)
    }
    const refusal = table.start(this.seats[0]?.id ?? 's1')
    if (refusal !== null) throw new Error(refusal)

    this.local = table
    this.pendingActors = this.seats.map((seat) => seat.id)
    this.activeIndex = 0
    this.awaiting = true
    this.lastPhase = null
    this.refresh()
    this.startClock()
  }

  subscribe(onView: (view: MatchView) => void): () => void {
    this.viewListeners.add(onView)
    return () => this.viewListeners.delete(onView)
  }

  subscribeStatus(onStatus: (status: ConnectionState) => void): () => void {
    this.statusListeners.add(onStatus)
    // A table on this device has no link to lose.
    onStatus('connected')
    return () => this.statusListeners.delete(onStatus)
  }

  subscribeHost(handlers: HostTransportEvents): () => void {
    this.hostListeners = handlers
    return () => {
      if (this.hostListeners === handlers) this.hostListeners = null
    }
  }

  /** Fires whenever the phone changes hands, so the cover can go up or down. */
  subscribeTurn(listener: (turn: LocalTurn) => void): () => void {
    this.turnListeners.add(listener)
    const current = this.turn
    if (current !== null) listener(current)
    return () => this.turnListeners.delete(listener)
  }

  /** Lifts the cover. Without this the next player's board never appears. */
  revealTurn(): void {
    if (!this.awaiting) return
    this.awaiting = false
    this.emitTurn()
    this.publish()
  }

  /**
   * Hands the phone to a chosen detective.
   *
   * The holder picks the next pair of hands — that is the whole point of a phone
   * passed around a table. Round-robin was the old behaviour and it was wrong:
   * two detectives who have already agreed on something do not both need a turn,
   * and a detective who is thinking gets the phone back before they are ready.
   *
   * With no argument it falls back to the next detective who can still play, so
   * a bare "pass on" still moves the game forward. Eliminated seats are skipped
   * by that default (handing the phone to somebody who cannot act is a cover
   * with nothing behind it), but the caller may name any seat in the room.
   */
  passPhone(targetId?: string): void {
    if (targetId !== undefined) {
      if (this.seats.some((seat) => seat.id === targetId)) this.moveTo(targetId)
      return
    }

    const view = this.currentView()
    if (view === null) return
    const playable = view.players.filter((player) => !player.isEliminated).map((player) => player.id)
    if (playable.length === 0) return
    const current = this.playerId
    const position = current === null ? -1 : playable.indexOf(current)
    const nextId = playable[(position + 1) % playable.length]
    if (nextId === undefined) return
    this.moveTo(nextId)
  }

  async sendIntent(intent: HostIntent): Promise<HostView | null> {
    const table = this.local
    const seatId = this.playerId
    if (table === null || seatId === null) throw new Error('This table has not been dealt yet.')

    const require = (refusal: string | null): void => {
      if (refusal !== null) throw new Error(refusal)
    }

    switch (intent.type) {
      case 'ready':
        require(table.setReady(seatId, intent.isReady))
        break
      case 'start':
        require(table.start(seatId))
        break
      case 'questions':
        require(table.questions(seatId, [...intent.questions]))
        this.consumeTurn(seatId)
        break
      case 'answers': {
        const ids = Object.keys(intent.answers)
        require(
          table.answers(
            seatId,
            ids,
            ids.map((id) => intent.answers[id] ?? ''),
          ),
        )
        this.consumeTurn(seatId)
        break
      }
      case 'guess': {
        const pair = intent.suspectPair
        require(
          table.guess(
            seatId,
            intent.challengeType,
            intent.suspectId ?? null,
            pair?.[0] ?? null,
            pair?.[1] ?? null,
          ),
        )
        break
      }
      case 'accuseJoker':
        require(table.accuseJoker(seatId, intent.accusedPlayerId))
        break
      case 'will':
        require(
          table.will(
            seatId,
            intent.willType,
            intent.targetPlayerId ?? null,
            intent.payloadText,
            intent.isSelfInference === true,
          ),
        )
        break
      case 'exchange':
        throw new Error('Exchange requires an online case.')
      case 'skipWill':
        require(table.skipWill(seatId))
        break
      case 'chat':
        // A local table has chat, and the same two rooms a LAN table has: the
        // public one, and a private line to one seat. `ChatLog` (engine-core)
        // decides who reads it; this only forwards.
        require(table.chat(seatId, intent.to ?? null, intent.text))
        break
      case 'heartbeat':
        break
    }

    this.refresh()
    return this.currentView()
  }

  close(): void {
    this.closed = true
    if (this.clock !== null) clearInterval(this.clock)
    this.clock = null
    this.viewListeners.clear()
    this.statusListeners.clear()
    this.turnListeners.clear()
    this.hostListeners = null
  }

  // ------------------------------------------------------------------ internals

  /** The current seat's projection, parsed by the client's one host parser. */
  currentView(): HostView | null {
    const table = this.local
    const seatId = this.playerId
    if (table === null || seatId === null) return null
    try {
      return parseProjection(table.view(seatId))
    } catch {
      return null
    }
  }

  /**
   * A seat has submitted the one thing this phase asks of it.
   *
   * The engine moves the whole table on when the last seat submits, so the
   * check is simply: is this phase still running? If it is, the phone goes to
   * the next seat that still owes a submission.
   */
  private consumeTurn(seatId: string): void {
    this.pendingActors = this.pendingActors.filter((id) => id !== seatId)
    const view = this.currentView()
    if (view === null) return
    if (view.phase !== this.lastPhase) return
    const next = this.pendingActors[0]
    if (next === undefined) return
    this.moveTo(next)
  }

  private moveTo(playerId: string): void {
    const index = this.seats.findIndex((seat) => seat.id === playerId)
    if (index === -1) return
    this.activeIndex = index
    this.awaiting = true
    this.emitTurn()
    this.publish()
  }

  /** Recomputes phase-level turn state, then publishes the current seat's view. */
  private refresh(): void {
    const first = this.currentView()
    if (first !== null && first.phase !== this.lastPhase) {
      this.lastPhase = first.phase
      this.onPhaseEntered(first)
    }
    this.publish()
  }

  private onPhaseEntered(view: HostView): void {
    switch (view.phase) {
      case 'QUESTION_CREATION':
      case 'ANSWERING': {
        this.pendingActors = this.seats.map((seat) => seat.id)
        const next = this.pendingActors[0]
        if (next !== undefined) {
          this.activeIndex = Math.max(
            0,
            this.seats.findIndex((seat) => seat.id === next),
          )
        }
        this.awaiting = true
        this.emitTurn()
        break
      }
      case 'INVESTIGATION': {
        const playable = view.players.filter((player) => !player.isEliminated)
        const first = playable[0]?.id ?? this.seats[0]?.id
        if (first !== undefined) {
          const index = this.seats.findIndex((seat) => seat.id === first)
          if (index !== -1) this.activeIndex = index
        }
        this.pendingActors = []
        this.awaiting = true
        this.emitTurn()
        break
      }
      case 'FINISHED':
        this.awaiting = false
        this.emitTurn()
        break
      case 'LOBBY':
      case 'DISTRIBUTION':
        break
    }
  }

  private publish(): void {
    if (this.closed) return
    const view = this.currentView()
    if (view === null) return

    const events = this.drainEvents()
    if (events.length > 0) this.hostListeners?.onEvents(events)
    this.hostListeners?.onView(view)

    for (const listener of this.viewListeners) listener(toMatchView(view))

    // The identical board must not repaint every second while a round runs, but
    // a changed timer deadline or a new elimination must reach the screen.
    const signature = [
      view.phase,
      view.roundState?.currentRound ?? '',
      view.roundState?.deadlineEpochMillis ?? 0,
      view.players.map((player) => (player.isEliminated ? '1' : '0')).join(''),
      view.publishedWills.length,
      view.publiclyRevealedPackages.length,
      view.winnerPlayerId ?? '',
    ].join('|')
    if (signature === this.lastSignature) return
    this.lastSignature = signature
  }

  private drainEvents(): HostEvent[] {
    const table = this.local
    if (table === null) return []
    try {
      const parsed: unknown = JSON.parse(table.drainEvents())
      return Array.isArray(parsed) ? (parsed as HostEvent[]) : []
    } catch {
      return []
    }
  }

  private startClock(): void {
    if (this.clock !== null) return
    this.clock = setInterval(() => {
      const table = this.local
      if (table === null || this.closed) return
      table.tick(Date.now())
      const round = this.currentView()?.roundState?.currentRound ?? ''
      if (round !== this.lastRound) {
        this.lastRound = round
        this.lastSignature = ''
      }
      this.refresh()
    }, 1000)
  }

  private emitTurn(): void {
    const turn = this.turn
    if (turn === null) return
    for (const listener of this.turnListeners) listener(turn)
  }
}

/**
 * Parses a projection the engine produced.
 *
 * Deliberately the same parser as the HTTP host's payloads: if the two encoders
 * ever disagree, this is where it shows up, and a malformed payload yields no
 * board rather than a plausible-looking one.
 */
function parseProjection(raw: string): HostView {
  const view = parseHostView(JSON.parse(raw) as unknown)
  if (view === null) throw new Error('local engine sent a projection this build cannot read')
  return view
}

export { LocalPassAndPlayHost as LocalHostTransport }
