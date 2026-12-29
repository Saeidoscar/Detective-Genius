import { LocalPassAndPlayHost, type LocalSeat } from '../transport/LocalHostTransport'
import type { HostEvent } from '../transport/hostApi'
import { setActiveHostLink } from './activeHost'
import { recordMatch } from './history'
import { useSession } from './session'

/**
 * A case played on one phone, with no network at all.
 *
 * This module is the wiring between the setup screen and the local host: it
 * deals the table, mirrors the host's turn state into the session store so the
 * cover and the screens agree, and routes the screens' intents to it through the
 * same `sendHostIntent` they use for an online room.
 *
 * Nothing here knows a rule. `LocalPassAndPlayHost` asks the canonical Kotlin
 * engine (compiled to JavaScript) and this file passes the answers through.
 */

/** What a person types on the setup screen. */
export interface LocalPlayerSeed {
  readonly nickname: string
  readonly avatarId: string
}

export type LocalStartResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string }

let host: LocalPassAndPlayHost | null = null
let dealtAt: number | null = null
let recorded = false

/** Seat ids are positional and stable for the whole case. */
export function seatsFor(players: readonly LocalPlayerSeed[]): LocalSeat[] {
  return players.map((player, index) => ({
    id: `s${index + 1}`,
    nickname: player.nickname.trim(),
    avatarId: player.avatarId,
  }))
}

export function isLocalTable(): boolean {
  return host !== null
}

export function activeLocalHost(): LocalPassAndPlayHost | null {
  return host
}

/** Where the case lives, for the stats the profile counts afterwards. */
export function localCaseCode(): string | null {
  if (host === null) return null
  return dealtAt === null ? host.roomPin : `${host.roomPin}·${dealtAt}`
}

/**
 * Deals a case to everyone on this device.
 *
 * The host is the first seat, which matters because the engine only lets the
 * host's own player id start a match — the same rule an online room has.
 */
export async function startLocalGame(
  players: readonly LocalPlayerSeed[],
  options: { readonly seed?: number; readonly engine?: import('../engine/localEngine').LocalEngineModule } = {},
): Promise<LocalStartResult> {
  leaveLocalGame()
  const seats = seatsFor(players)
  const table = new LocalPassAndPlayHost({
    seats,
    ...(options.seed === undefined ? {} : { seed: options.seed }),
    ...(options.engine === undefined ? {} : { engine: options.engine }),
  })

  try {
    await table.connect()
  } catch (error) {
    table.close()
    return {
      ok: false,
      reason: error instanceof Error ? error.message : 'local_table_failed',
    }
  }

  host = table
  dealtAt = Date.now()
  recorded = false
  setActiveHostLink(table)

  table.subscribeTurn((turn) => {
    useSession.getState().setLocalTurn(turn)
  })
  table.subscribeStatus((status) => {
    useSession.getState().setConnection(status)
  })
  table.subscribeHost({
    onView: (view) => {
      useSession.getState().setHost(view)
      // The host says which lines this seat may read. Replacing (not appending)
      // is what keeps a private message between two other detectives off this
      // screen when the phone changes hands.
      useSession.getState().setChat(view.chatMessages)
      if (view.phase !== 'FINISHED' || recorded) return
      recorded = true
      // Counted, not invented: the host says who won, this only writes it down.
      recordMatch({
        roomPin: localCaseCode() ?? view.roomPin,
        at: Date.now(),
        won: view.winnerPlayerId !== null && view.winnerPlayerId === view.playerId,
      })
    },
    onEvents: (events: readonly HostEvent[]) => useSession.getState().pushEvents(events),
    onStatus: (status) => useSession.getState().setConnection(status),
  })

  // The turn subscription fires immediately, so the cover is up before the
  // first board is ever rendered.
  const view = table.currentView()
  if (view !== null) useSession.getState().setHost(view)
  const turn = table.turn
  if (turn !== null) useSession.getState().setLocalTurn(turn)

  return { ok: true }
}

/** Lifts the cover: the next detective has said they are holding the phone. */
export function revealHand(): void {
  host?.revealTurn()
}

/**
 * Hands the phone to the next detective who can still play.
 *
 * Kept for the "pass it on" shortcut; the turn bar offers an explicit recipient
 * list through [passThePhoneTo].
 */
export function passThePhone(): void {
  host?.passPhone()
}

/** Hands the phone to a named seat — the holder's choice, not a fixed order. */
export function passThePhoneTo(playerId: string): void {
  host?.passPhone(playerId)
}

/** Ends the local case and forgets it. */
export function leaveLocalGame(): void {
  if (host !== null) {
    host.close()
    host = null
    setActiveHostLink(null)
  }
  dealtAt = null
  recorded = false
  const state = useSession.getState()
  if (state.local !== null) state.setLocalTurn(null)
}
