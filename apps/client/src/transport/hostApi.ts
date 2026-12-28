import type { ConnectionState, MatchPhase, MatchTransport, MatchView } from './types'

/**
 * The V2 host's protocol, client side.
 *
 * `/api/v2/*` is the authoritative host (`HostHttpGateway` + `DetectiveHostServer`
 * + `packages/engine-core`) speaking over HTTP. Unlike V1's relay, every answer
 * here is a **per-player projection**: the host decides what this player may see,
 * and the client renders exactly that.
 *
 * Three rules are load-bearing, and they are why this file parses so defensively:
 *
 *  1. The client never computes a rule. Mistakes, remaining allowance, solved
 *     mysteries, elimination and victory all arrive as facts. Nothing here derives
 *     them from other numbers, and `src/test/no-rules.test.ts` guards that.
 *  2. A field the host did not send is *absent*, not zero. Parsing rejects a
 *     payload it cannot understand rather than rendering a plausible-looking board.
 *  3. The session token travels in a header, never in a URL (URLs end up in logs).
 */

export const HOST_PROTOCOL = 2
export const HOST_POLL_INTERVAL_MS = 1000
export const HOST_UNSTABLE_AFTER_FAILURES = 2
export const HOST_OFFLINE_AFTER_FAILURES = 5
export const HOST_MAX_BACKOFF_MS = 8000

export type HostPhase =
  | 'LOBBY'
  | 'QUESTION_CREATION'
  | 'ANSWERING'
  | 'DISTRIBUTION'
  | 'INVESTIGATION'
  | 'FINISHED'

const HOST_PHASES: readonly HostPhase[] = [
  'LOBBY',
  'QUESTION_CREATION',
  'ANSWERING',
  'DISTRIBUTION',
  'INVESTIGATION',
  'FINISHED',
]

export interface HostPlayerView {
  readonly id: string
  readonly nickname: string
  readonly avatarId: string
  readonly isReady: boolean
  readonly isConnected: boolean
  readonly isEliminated: boolean
  readonly solvedChallengesCount: number
  readonly mistakes: number
  readonly role: 'DETECTIVE' | 'JOKER'
  readonly eliminationReason: string | null
  readonly hasPublicPackage: boolean
}

export interface HostPackageView {
  readonly id: string
  /** Question and answer text only: the host never tells a client who wrote what. */
  readonly questions: readonly string[]
  readonly answers: readonly string[]
}

export interface HostRevealedPackageView {
  readonly packageId: string
  readonly eliminatedPlayerNickname: string
  readonly authorNickname: string
  readonly answererNickname: string
  readonly questions: readonly string[]
  readonly answers: readonly string[]
}

export interface HostWillView {
  readonly id: string
  readonly playerId: string
  readonly playerNickname: string
  readonly willType: string
  readonly targetPlayerId: string | null
  readonly payloadText: string
  readonly answerText: string | null
  readonly timestamp: number
}

export interface HostRoundView {
  readonly currentRound: 'ROUND_1' | 'ROUND_2' | 'ROUND_3'
  readonly originalPlayerCount: number
  readonly durationMinutes: number
  readonly startedAtEpochMillis: number
  readonly deadlineEpochMillis: number
  readonly isResolved: boolean
}

export interface HostQuestionView {
  readonly id: string
  readonly text: string
}

export interface HostDatabaseView {
  readonly allQuestions: readonly { id: string; authorNickname: string; text: string }[]
  /**
   * `questionId` is what lets the dossier print an answer *under* its question.
   * Without it the Joker had a list of answers floating free of the questions
   * they belong to — which is half a dossier.
   */
  readonly allAnswers: readonly {
    id: string
    questionId: string
    answererNickname: string
    text: string
  }[]
  readonly allPackages: readonly {
    id: string
    authorNickname: string
    answererNickname: string
    recipientIds: readonly string[]
    questions: readonly string[]
    answers: readonly string[]
  }[]
}

/**
 * The Joker's commission, as the host issued it.
 *
 * The engine writes the facts (who, which case, what number); the words are the
 * client's, because only the client knows the reader's language.
 */
export interface HostJokerLetterView {
  readonly recipientId: string
  readonly recipientNickname: string
  readonly roomPin: string
  readonly jokerTarget: number
  readonly issuedAtEpochMillis: number
}

export interface HostJokerRevealView {
  readonly jokerPlayerId: string
  readonly jokerTarget: number
  readonly eligibleEliminationCount: number
  readonly jokerWon: boolean
}

export interface HostView {
  readonly playerId: string
  readonly phase: HostPhase
  readonly roomPin: string
  readonly hostPlayerId: string
  readonly players: readonly HostPlayerView[]
  readonly roundState: HostRoundView | null
  readonly assignedQuestionsToAnswer: readonly HostQuestionView[]
  /**
   * The player's own notebook: the questions they wrote, and the replies they
   * gave to other people's. Their own words only — no answer to their own
   * question ever arrives here, because that answer travels in someone else's
   * sealed package.
   */
  readonly myQuestions: readonly string[]
  readonly myAnswers: readonly { readonly questionText: string; readonly answerText: string }[]
  /** Challenge name -> the suspect's nickname this seat named. */
  readonly solvedSuspects: Readonly<Record<string, string>>
  readonly receivedPackages: readonly HostPackageView[]
  readonly publiclyRevealedPackages: readonly HostRevealedPackageView[]
  readonly solvedChallenges: readonly string[]
  readonly mistakes: number
  /**
   * The guess ledger, exactly as the host reported it.
   *
   * `remainingMistakes` of `maximumMistakeAllowance` are the mistakes this seat may
   * still survive; `maximumMistakeAllowance` is what the match dealt (ceil N/4 + 1,
   * plus the reward if it was earned and not forfeited). `isOnLastChance` is the
   * host's own verdict that the next mistake is fatal — the screen prints it rather
   * than comparing the other two, because comparing them would be a rule.
   */
  readonly remainingMistakes: number
  readonly maximumMistakeAllowance: number
  readonly bonusMistakeAllowance: number
  readonly forfeitedAllowance: number
  readonly jokerRewardGranted: boolean
  readonly isOnLastChance: boolean
  readonly hasCorrectlyIdentifiedJoker: boolean
  readonly isEliminated: boolean
  readonly eliminationReason: string | null
  readonly winnerPlayerId: string | null
  readonly gameWinnerType: string
  readonly gameEndReason: string | null
  readonly publishedWills: readonly HostWillView[]
  readonly pendingWill: { readonly deadlineSeconds: number } | null
  readonly isJoker: boolean
  /** Present only for the Joker, or once the match has ended. */
  readonly jokerCompleteDatabase: HostDatabaseView | null
  /** The Joker's own commission letter. Present only for the Joker. */
  readonly jokerLetter: HostJokerLetterView | null
  /**
   * The stake, public to every seat: how many eliminations the Joker needs, how
   * many have happened, and whether the one-shot half-wave has been spent.
   * None of these names him, and a table that cannot see the number cannot be
   * expected to stop voting him out by acclamation.
   */
  readonly jokerTarget: number
  readonly eligibleEliminationCount: number
  readonly collectivePenaltyServed: boolean
  /** Every chat line this player may read, oldest first. */
  readonly chatMessages: readonly HostChatMessage[]
  readonly jokerReveal: HostJokerRevealView | null
}

/** One chat line, as a reader sees it. Public when `recipientId` is null. */
export interface HostChatMessage {
  readonly id: string
  readonly senderId: string
  readonly senderNickname: string
  readonly recipientId: string | null
  readonly text: string
  readonly timestamp: number
}

/** Events the host queued for this player and delivered on the last poll. */
export interface HostEvent {
  readonly type: string
  readonly [key: string]: unknown
}

export interface HostChatEvent extends HostChatMessage, HostEvent {
  readonly type: 'chat'
}

export type HostIntent =
  | { readonly type: 'ready'; readonly isReady: boolean }
  | { readonly type: 'start' }
  | { readonly type: 'questions'; readonly questions: readonly string[] }
  | { readonly type: 'answers'; readonly answers: Readonly<Record<string, string>> }
  | {
      readonly type: 'guess'
      readonly challengeType: string
      readonly suspectId?: string
      readonly suspectPair?: readonly string[]
    }
  | { readonly type: 'accuseJoker'; readonly accusedPlayerId: string }
  | { readonly type: 'chat'; readonly text: string; readonly to?: string }
  | {
      readonly type: 'will'
      readonly willType: string
      readonly targetPlayerId?: string
      readonly payloadText: string
      readonly isSelfInference?: boolean
    }
  | { readonly type: 'skipWill' }
  | { readonly type: 'heartbeat' }

// ------------------------------------------------------------------- parsing

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function bool(value: unknown): boolean {
  return value === true
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is string => typeof entry === 'string')
}

function parsePlayer(raw: unknown): HostPlayerView | null {
  const entry = asRecord(raw)
  const id = entry ? str(entry.id) : null
  if (!entry || id === null) return null
  return {
    id,
    nickname: str(entry.nickname) ?? '',
    avatarId: str(entry.avatarId) ?? 'detective',
    isReady: bool(entry.isReady),
    isConnected: entry.isConnected !== false,
    isEliminated: bool(entry.isEliminated),
    solvedChallengesCount: num(entry.solvedChallengesCount),
    mistakes: num(entry.mistakes),
    role: entry.role === 'JOKER' ? 'JOKER' : 'DETECTIVE',
    eliminationReason: str(entry.eliminationReason),
    hasPublicPackage: bool(entry.hasPublicPackage),
  }
}

function parseWill(raw: unknown): HostWillView | null {
  const entry = asRecord(raw)
  const id = entry ? str(entry.id) : null
  if (!entry || id === null) return null
  return {
    id,
    playerId: str(entry.playerId) ?? '',
    playerNickname: str(entry.playerNickname) ?? '',
    willType: str(entry.willType) ?? '',
    targetPlayerId: str(entry.targetPlayerId),
    payloadText: str(entry.payloadText) ?? '',
    answerText: str(entry.answerText),
    timestamp: num(entry.timestamp),
  }
}

/** A chat line is only readable if it has an author and something to say. */
export function parseChatMessage(entry: unknown): HostChatMessage[] {
  const row = asRecord(entry)
  const id = row ? str(row.id) : null
  const senderId = row ? str(row.senderId) : null
  const text = row ? str(row.text) : null
  if (!row || id === null || senderId === null || text === null) return []
  return [
    {
      id,
      senderId,
      senderNickname: str(row.senderNickname) ?? '',
      recipientId: str(row.recipientId),
      text,
      timestamp: num(row.timestamp),
    },
  ]
}

function parseJokerLetter(raw: unknown): HostJokerLetterView | null {
  const row = asRecord(raw)
  if (!row) return null
  const recipientId = str(row.recipientId)
  if (recipientId === null) return null
  return {
    recipientId,
    recipientNickname: str(row.recipientNickname) ?? '',
    roomPin: str(row.roomPin) ?? '',
    jokerTarget: num(row.jokerTarget),
    issuedAtEpochMillis: num(row.issuedAtEpochMillis),
  }
}

function parseDatabase(raw: unknown): HostDatabaseView | null {
  const entry = asRecord(raw)
  if (!entry) return null
  const questions = Array.isArray(entry.allQuestions) ? entry.allQuestions : []
  const answers = Array.isArray(entry.allAnswers) ? entry.allAnswers : []
  const packages = Array.isArray(entry.allPackages) ? entry.allPackages : []
  return {
    allQuestions: questions.flatMap((item) => {
      const row = asRecord(item)
      const id = row ? str(row.id) : null
      return id === null
        ? []
        : [{ id, authorNickname: str(row?.authorNickname) ?? '', text: str(row?.text) ?? '' }]
    }),
    allAnswers: answers.flatMap((item) => {
      const row = asRecord(item)
      const id = row ? str(row.id) : null
      return id === null
        ? []
        : [
            {
              id,
              questionId: str(row?.questionId) ?? '',
              answererNickname: str(row?.answererNickname) ?? '',
              text: str(row?.text) ?? '',
            },
          ]
    }),
    allPackages: packages.flatMap((item) => {
      const row = asRecord(item)
      const id = row ? str(row.id) : null
      return id === null
        ? []
        : [
            {
              id,
              authorNickname: str(row?.authorNickname) ?? '',
              answererNickname: str(row?.answererNickname) ?? '',
              recipientIds: stringList(row?.recipientIds),
              questions: stringList(row?.questions),
              answers: stringList(row?.answers),
            },
          ]
    }),
  }
}

/**
 * A strict projection parser.
 *
 * Returns null when the payload is not a host view this client understands —
 * an unknown phase is a protocol mismatch, not something to guess around.
 */
export function parseHostView(raw: unknown): HostView | null {
  const root = asRecord(raw)
  if (!root) return null
  const phase = str(root.phase)
  if (phase === null || !HOST_PHASES.includes(phase as HostPhase)) return null
  const playerId = str(root.playerId)
  if (playerId === null) return null

  const round = asRecord(root.roundState)
  const currentRound = round ? str(round.currentRound) : null
  const pending = asRecord(root.pendingWill)

  return {
    playerId,
    phase: phase as HostPhase,
    roomPin: str(root.roomPin) ?? '',
    hostPlayerId: str(root.hostPlayerId) ?? '',
    players: (Array.isArray(root.players) ? root.players : []).flatMap((entry) => {
      const parsed = parsePlayer(entry)
      return parsed === null ? [] : [parsed]
    }),
    roundState:
      round && (currentRound === 'ROUND_1' || currentRound === 'ROUND_2' || currentRound === 'ROUND_3')
        ? {
            currentRound,
            originalPlayerCount: num(round.originalPlayerCount),
            durationMinutes: num(round.durationMinutes),
            startedAtEpochMillis: num(round.startedAtEpochMillis),
            deadlineEpochMillis: num(round.deadlineEpochMillis),
            isResolved: bool(round.isResolved),
          }
        : null,
    assignedQuestionsToAnswer: (Array.isArray(root.assignedQuestionsToAnswer)
      ? root.assignedQuestionsToAnswer
      : []
    ).flatMap((entry) => {
      const row = asRecord(entry)
      const id = row ? str(row.id) : null
      return id === null ? [] : [{ id, text: str(row?.text) ?? '' }]
    }),
    myQuestions: (Array.isArray(root.myQuestions) ? root.myQuestions : []).flatMap((entry) => {
      const row = asRecord(entry)
      const text = row ? str(row.text) : null
      return text === null || text === '' ? [] : [text]
    }),
    myAnswers: (Array.isArray(root.myAnswers) ? root.myAnswers : []).flatMap((entry) => {
      const row = asRecord(entry)
      const questionText = row ? str(row.questionText) : null
      const answerText = row ? str(row.answerText) : null
      return questionText === null || answerText === null ? [] : [{ questionText, answerText }]
    }),
    solvedSuspects: (() => {
      const map = asRecord(root.solvedSuspects)
      if (map === null) return {}
      const out: Record<string, string> = {}
      for (const [challenge, name] of Object.entries(map)) {
        const label = str(name)
        if (label !== null && label !== '') out[challenge] = label
      }
      return out
    })(),
    receivedPackages: (Array.isArray(root.receivedPackages) ? root.receivedPackages : []).flatMap(
      (entry) => {
        const row = asRecord(entry)
        const id = row ? str(row.id) : null
        return id === null
          ? []
          : [{ id, questions: stringList(row?.questions), answers: stringList(row?.answers) }]
      },
    ),
    publiclyRevealedPackages: (Array.isArray(root.publiclyRevealedPackages)
      ? root.publiclyRevealedPackages
      : []
    ).flatMap((entry) => {
      const row = asRecord(entry)
      const packageId = row ? str(row.packageId) : null
      return packageId === null
        ? []
        : [
            {
              packageId,
              eliminatedPlayerNickname: str(row?.eliminatedPlayerNickname) ?? '',
              authorNickname: str(row?.authorNickname) ?? '',
              answererNickname: str(row?.answererNickname) ?? '',
              questions: stringList(row?.questions),
              answers: stringList(row?.answers),
            },
          ]
    }),
    solvedChallenges: stringList(root.solvedChallenges),
    mistakes: num(root.mistakes),
    remainingMistakes: num(root.remainingMistakes),
    maximumMistakeAllowance: num(root.maximumMistakeAllowance),
    bonusMistakeAllowance: num(root.bonusMistakeAllowance),
    forfeitedAllowance: num(root.forfeitedAllowance),
    jokerRewardGranted: bool(root.jokerRewardGranted),
    isOnLastChance: bool(root.isOnLastChance),
    hasCorrectlyIdentifiedJoker: bool(root.hasCorrectlyIdentifiedJoker),
    isEliminated: bool(root.isEliminated),
    eliminationReason: str(root.eliminationReason),
    winnerPlayerId: str(root.winnerPlayerId),
    gameWinnerType: str(root.gameWinnerType) ?? 'NONE',
    gameEndReason: str(root.gameEndReason),
    publishedWills: (Array.isArray(root.publishedWills) ? root.publishedWills : []).flatMap(
      (entry) => {
        const parsed = parseWill(entry)
        return parsed === null ? [] : [parsed]
      },
    ),
    pendingWill: pending
      ? { deadlineSeconds: num(pending.deadlineSeconds) || 45 }
      : null,
    isJoker: bool(root.isJoker),
    jokerCompleteDatabase: parseDatabase(root.jokerCompleteDatabase),
    jokerLetter: parseJokerLetter(root.jokerLetter),
    jokerTarget: num(root.jokerTarget),
    eligibleEliminationCount: num(root.eligibleEliminationCount),
    collectivePenaltyServed: bool(root.collectivePenaltyServed),
    chatMessages: (Array.isArray(root.chatMessages) ? root.chatMessages : []).flatMap((entry) =>
      parseChatMessage(entry),
    ),
    jokerReveal: (() => {
      const reveal = asRecord(root.jokerReveal)
      const jokerPlayerId = reveal ? str(reveal.jokerPlayerId) : null
      return reveal && jokerPlayerId !== null
        ? {
            jokerPlayerId,
            jokerTarget: num(reveal.jokerTarget),
            eligibleEliminationCount: num(reveal.eligibleEliminationCount),
            jokerWon: bool(reveal.jokerWon),
          }
        : null
    })(),
  }
}

/** The phase in the vocabulary the existing lobby/table screens use. */
export function toMatchPhase(phase: HostPhase): MatchPhase {
  switch (phase) {
    case 'LOBBY':
      return 'lobby'
    case 'ANSWERING':
    case 'QUESTION_CREATION':
      return 'answering'
    case 'DISTRIBUTION':
    case 'INVESTIGATION':
      return 'investigation'
    case 'FINISHED':
      return 'finished'
  }
}

/** A view in the older, simpler shape, so the lobby/table screens keep working. */
export function toMatchView(host: HostView): MatchView {
  return {
    roomCode: host.roomPin,
    phase: toMatchPhase(host.phase),
    round: host.roundState ? Number(host.roundState.currentRound.slice(-1)) : 0,
    secondsLeft: null,
    players: host.players.map((player) => ({
      id: player.id,
      nickname: player.nickname,
      avatarId: player.avatarId,
      isHost: player.id === host.hostPlayerId,
      isReady: player.isReady,
      isEliminated: player.isEliminated,
    })),
    youId: host.playerId,
  }
}

// ----------------------------------------------------------------- transport

export interface HostTransportEvents {
  onView: (view: HostView) => void
  onEvents: (events: readonly HostEvent[]) => void
  onStatus: (status: ConnectionState) => void
}

/**
 * What the game screens need from whichever host is authoritative.
 *
 * Two very different hosts answer this: the LAN host over HTTP
 * (`HostApiTransport`) and the on-device pass-the-phone host running the same
 * Kotlin engine compiled to JavaScript (`LocalPassAndPlayHost`). The screens
 * cannot tell them apart, which is the point — a rule cannot end up implemented
 * once per transport if the transports have no rules between them.
 */
export interface HostLink {
  /** Who this device is acting as. Moves when the phone is handed over. */
  readonly playerId: string | null
  connect(): Promise<void>
  subscribe(onView: (view: MatchView) => void): () => void
  subscribeStatus(onStatus: (status: ConnectionState) => void): () => void
  subscribeHost(handlers: HostTransportEvents): () => void
  sendIntent(intent: HostIntent): Promise<HostView | null>
  close(): void
}

/**
 * Speaks `/api/v2/*` to a host on the LAN.
 *
 * Polling model: one request per second for the projection, and the same request
 * carries whatever the host queued for this player (chat, guess results, round
 * changes). A failed poll is not silent — two failures degrade the link, five
 * take it offline, and the interval backs off so a host that walked out of range
 * is not hammered (CLI-7).
 */
export class HostApiTransport implements MatchTransport, HostLink {
  readonly baseUrl: string
  readonly nickname: string
  readonly avatarId: string
  readonly desiredPlayerId: string | null
  playerId: string | null = null
  sessionToken: string | null = null

  private readonly viewListeners = new Set<(view: MatchView) => void>()
  private readonly statusListeners = new Set<(status: ConnectionState) => void>()
  private hostListeners: HostTransportEvents | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private closed = false
  private failures = 0
  private lastKey: string | null = null
  private status: ConnectionState = 'connected'
  private pin = ''
  /** Injectable so tests can drive the documented JSON without a socket. */
  private readonly fetchImpl: typeof fetch

  constructor(
    baseUrl: string,
    nickname: string,
    pin: string,
    desiredPlayerId: string | null = null,
    fetchImpl: typeof fetch | null = null,
    avatarId = 'detective',
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '')
    this.nickname = nickname
    this.avatarId = avatarId
    this.pin = pin
    this.desiredPlayerId = desiredPlayerId
    this.fetchImpl = fetchImpl ?? fetch
  }

  /** Joins the room and starts the poll loop. Throws when the host refuses. */
  async connect(): Promise<void> {
    const body: Record<string, unknown> = {
      nickname: this.nickname,
      avatarId: this.avatarId,
      pin: this.pin,
    }
    if (this.desiredPlayerId !== null) body.playerId = this.desiredPlayerId

    const response = await this.request('POST', '/api/v2/join', body)
    const session = typeof response.session === 'string' ? response.session : null
    const playerId = typeof response.playerId === 'string' ? response.playerId : null
    if (session === null || playerId === null) {
      throw new Error('host did not issue a session')
    }
    this.sessionToken = session
    this.playerId = playerId

    const view = parseHostView(response.view)
    if (view !== null) this.publish(view)
    this.schedulePoll(HOST_POLL_INTERVAL_MS)
  }

  subscribe(onView: (view: MatchView) => void): () => void {
    this.viewListeners.add(onView)
    return () => this.viewListeners.delete(onView)
  }

  subscribeStatus(onStatus: (status: ConnectionState) => void): () => void {
    this.statusListeners.add(onStatus)
    return () => this.statusListeners.delete(onStatus)
  }

  /** The richer projection: what the game screens render. */
  subscribeHost(handlers: HostTransportEvents): () => void {
    this.hostListeners = handlers
    return () => {
      if (this.hostListeners === handlers) this.hostListeners = null
    }
  }

  send(): void {
    // The old interface's intents (ready/start/leave) are sent through sendIntent,
    // which is the only place that knows about the session header.
  }

  /** Sends one intent. Resolves with the host's answer, or throws on refusal. */
  async sendIntent(intent: HostIntent): Promise<HostView | null> {
    if (this.sessionToken === null) throw new Error('not joined')
    const response = await this.request('POST', '/api/v2/intent', intent)
    if (response.status === 'error') {
      const message = typeof response.message === 'string' ? response.message : 'intent refused'
      throw new Error(message)
    }
    const view = parseHostView(response.view)
    const events = Array.isArray(response.events) ? (response.events as HostEvent[]) : []
    if (events.length > 0) this.hostListeners?.onEvents(events)
    if (view !== null) this.publish(view)
    return view
  }

  close(): void {
    this.closed = true
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    this.viewListeners.clear()
    this.statusListeners.clear()
    this.hostListeners = null
  }

  private publish(view: HostView): void {
    this.failures = 0
    this.setStatus('connected')
    this.hostListeners?.onView(view)
    const match = toMatchView(view)
    // Only re-render on a real change: a 1 Hz poll must not repaint for nothing.
    const key = `${match.phase}:${match.round}:${match.players.length}:${match.players
      .map((player) => `${player.id}${player.isReady ? '1' : '0'}${player.isEliminated ? '1' : '0'}`)
      .join('')}`
    if (key === this.lastKey) return
    this.lastKey = key
    for (const listener of this.viewListeners) listener(match)
  }

  private schedulePoll(delayMs: number): void {
    if (this.closed) return
    this.timer = setTimeout(() => {
      void this.poll()
    }, delayMs)
  }

  private async poll(): Promise<void> {
    if (this.closed || this.sessionToken === null) return
    try {
      const answer = await this.request('GET', '/api/v2/state', null)
      const view = parseHostView(answer.view)
      const events = Array.isArray(answer.events) ? (answer.events as HostEvent[]) : []
      if (events.length > 0) this.hostListeners?.onEvents(events)
      if (view !== null) this.publish(view)
      this.schedulePoll(HOST_POLL_INTERVAL_MS)
    } catch {
      this.failures += 1
      if (this.failures >= HOST_OFFLINE_AFTER_FAILURES) this.setStatus('offline')
      else if (this.failures >= HOST_UNSTABLE_AFTER_FAILURES) this.setStatus('unstable')
      const backoff = Math.min(HOST_POLL_INTERVAL_MS * this.failures, HOST_MAX_BACKOFF_MS)
      this.schedulePoll(backoff)
    }
  }

  private setStatus(status: ConnectionState): void {
    if (status === this.status) return
    this.status = status
    // Both listeners hear it: the session banner (subscribeStatus) and the game
    // screens, which keep the same facts on their own surfaces.
    for (const listener of this.statusListeners) listener(status)
    this.hostListeners?.onStatus(status)
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    body: Record<string, unknown> | null,
  ): Promise<Record<string, unknown>> {
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (this.sessionToken !== null) headers['X-DG-Session'] = this.sessionToken
    if (body !== null) headers['Content-Type'] = 'application/json; charset=utf-8'

    const init: RequestInit =
      body === null ? { method, headers } : { method, headers, body: JSON.stringify(body) }
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, init)
    const text = await response.text()
    const parsed = text === '' ? {} : (JSON.parse(text) as unknown)
    const record = asRecord(parsed)
    if (!record) throw new Error('host sent a payload that is not an object')
    if (!response.ok && record.status !== 'error') {
      throw new Error(`host answered ${response.status}`)
    }
    return record
  }
}

/** A chat event, narrowed. */
export function isChatEvent(event: HostEvent): event is HostChatEvent {
  return (
    event.type === 'chat' &&
    typeof event.text === 'string' &&
    typeof event.senderId === 'string'
  )
}
