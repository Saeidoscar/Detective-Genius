import type { MatchView } from '../transport/types'

/**
 * Recorded views for tests and development replay.
 *
 * Shaped like `ServerPacket.GameStateUpdate` from packages/engine-core. This is
 * a fixture, never a source of truth: production code receives these from the
 * host. It lives under src/test so it cannot be imported by a screen.
 */
export const lobbyView: MatchView = {
  roomCode: '4F2A',
  phase: 'lobby',
  round: 1,
  secondsLeft: null,
  youId: 'p1',
  players: [
    { id: 'p1', nickname: 'Sherlock', avatarId: 'detective', isHost: true, isReady: true, isEliminated: false },
    { id: 'p2', nickname: 'Watson', avatarId: 'owl', isHost: false, isReady: false, isEliminated: false },
  ],
}

export const investigationView: MatchView = {
  ...lobbyView,
  phase: 'investigation',
  round: 2,
  secondsLeft: 300,
  players: [
    { id: 'p1', nickname: 'Sherlock', avatarId: 'detective', isHost: true, isReady: true, isEliminated: false },
    { id: 'p2', nickname: 'Watson', avatarId: 'owl', isHost: false, isReady: true, isEliminated: true },
  ],
}
