import type { MatchIntent, MatchTransport, MatchView } from './types'

/**
 * Live transport — NOT IMPLEMENTED (M4).
 *
 * It exists as a typed seam so the UI can be built against a real contract,
 * and it fails loudly rather than pretending. There is deliberately no fake
 * state, no timer and no simulated opponent here: shipping placeholder game
 * data in a production path is exactly what the project rules forbid.
 *
 * M4 decides the wire format (protocol DTOs already exist in engine-core) and
 * proves browser-to-host connectivity with a prototype before this is filled in.
 */
export class WebSocketTransport implements MatchTransport {
  constructor(private readonly endpoint: string) {}

  async connect(): Promise<void> {
    throw new Error(
      `WebSocketTransport is not implemented yet (M4). Requested endpoint: ${this.endpoint}`,
    )
  }

  subscribe(): () => void {
    return () => {}
  }

  send(_intent: MatchIntent): void {
    throw new Error('WebSocketTransport is not implemented yet (M4)')
  }

  close(): void {}
}

export function isLiveTransportAvailable(): boolean {
  return false
}

export type { MatchIntent, MatchTransport, MatchView }
