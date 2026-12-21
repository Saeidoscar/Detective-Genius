import type { ConnectionState, MatchIntent, MatchTransport, MatchView } from './types'

/**
 * A transport that replays recorded views.
 *
 * Test and development only. It exists so screens can be rendered from real
 * snapshots without a host, and so the WebSocket transport can be validated
 * later against the same interface. It deliberately holds no game state of its
 * own — it just hands over whatever views it was given.
 */
export class InMemoryTransport implements MatchTransport {
  private views: MatchView[]
  private listeners = new Set<(view: MatchView) => void>()
  private index = 0

  constructor(views: readonly MatchView[]) {
    if (views.length === 0) throw new Error('InMemoryTransport needs at least one view')
    this.views = [...views]
  }

  async connect(): Promise<void> {
    const first = this.views[0]
    if (first) this.emit(first)
  }

  /**
   * Replay mode has no link to lose, so it reports `connected` forever. It still
   * implements the method: a transport that cannot say whether the host is
   * reachable would push that decision back into every screen.
   */
  subscribeStatus(onStatus: (status: ConnectionState) => void): () => void {
    onStatus('connected')
    return () => {}
  }

  subscribe(onView: (view: MatchView) => void): () => void {
    this.listeners.add(onView)
    const current = this.views[this.index]
    if (current) onView(current)
    return () => this.listeners.delete(onView)
  }

  send(intent: MatchIntent): void {
    // Replay mode has nothing to answer, but advance on 'start' so the
    // screens can be walked through in development.
    if (intent.type === 'start' && this.index < this.views.length - 1) {
      this.index += 1
      const next = this.views[this.index]
      if (next) this.emit(next)
    }
  }

  close(): void {
    this.listeners.clear()
  }

  private emit(view: MatchView): void {
    for (const listener of this.listeners) listener(view)
  }
}
