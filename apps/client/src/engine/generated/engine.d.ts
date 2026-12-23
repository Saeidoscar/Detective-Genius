/**
 * Types for the compiled local engine.
 *
 * `engine.js` next to this file is `packages/engine-core` built for JavaScript by
 * `scripts/build-local-engine.sh`. It is a build output that is committed on
 * purpose: the pass-the-phone game has to work offline, including in a browser
 * that has never seen Gradle, and a build step that needs a JVM would put the
 * offline mode behind a toolchain the app does not otherwise require.
 *
 * The declaration below is the whole exported surface (`LocalTable`). Every
 * method that acts on the game returns `null` on success or a human-readable
 * reason on refusal — the same shape the HTTP host's error bodies have, so the
 * client can surface either without branching.
 *
 * Regenerate with `./scripts/build-local-engine.sh`; the script also prints the
 * checksum recorded in `ENGINE_BUILD.md`. Never hand-edit `engine.js`.
 */
/** The rulebook, exported so the rules screen prints the engine's numbers. */
export declare class Rulebook {
  jokerTarget(playerCount: number): number
  collectiveWave(playerCount: number): number
  minPlayers(): number
  maxPlayers(): number
  seatCounts(): number[]
}

export declare class LocalTable {
  constructor(pin: string, hostId: string, seed: number)

  addPlayer(playerId: string, nickname: string, avatarId: string): string | null
  setReady(playerId: string, isReady: boolean): string | null
  start(hostPlayerId: string): string | null

  questions(playerId: string, texts: string[]): string | null
  answers(playerId: string, questionIds: string[], texts: string[]): string | null

  guess(
    playerId: string,
    challengeType: string,
    suspectId: string | null,
    pairA: string | null,
    pairB: string | null,
  ): string | null
  accuseJoker(playerId: string, accusedPlayerId: string): string | null

  will(
    playerId: string,
    willType: string,
    targetPlayerId: string | null,
    payloadText: string,
    isSelfInference: boolean,
  ): string | null
  answerWill(playerId: string, willId: string, answerText: string): string | null
  skipWill(playerId: string): string | null

  /**
   * Sends a chat line as one seat. `recipientId === null` is the public room;
   * a player id seals the line to that seat and its author.
   */
  chat(senderId: string, recipientId: string | null, text: string): string | null

  /** Advances the round clock. Returns how many detectives the expiry eliminated. */
  tick(nowEpochMillis: number): string

  /** The per-player projection, as the JSON the LAN host would have sent. */
  view(playerId: string): string
  /** Events queued since the last drain, as a JSON array. */
  drainEvents(): string
  phase(): string
  roomPin(): string
}
