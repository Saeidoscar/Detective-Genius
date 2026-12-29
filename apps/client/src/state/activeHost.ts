import type { HostIntent, HostLink } from '../transport/hostApi'
import { useSession } from './session'

/**
 * The host this device is currently playing against.
 *
 * Two supported sources install a link here: the online server transport and the
 * on-device pass-the-phone table. Game screens only send intents; they do not
 * know which source is active.
 */
let activeHost: HostLink | null = null

/** Sends a game intent to the active host, translating a refusal into state. */
export async function sendHostIntent(intent: HostIntent): Promise<boolean> {
  if (activeHost === null) return false
  try {
    await activeHost.sendIntent(intent)
    return true
  } catch (error) {
    useSession
      .getState()
      .setActionError(error instanceof Error ? error.message : 'intent refused')
    return false
  }
}

/** The active host link, for a screen that needs its own identity. */
export function activeHostTransport(): HostLink | null {
  return activeHost
}

/**
 * Installs the active host link.
 *
 * Installing a new link closes the old one first: two hosts at once would mean
 * two answers to `sendHostIntent`, and the loser would be whichever finished last.
 */
export function setActiveHostLink(link: HostLink | null): void {
  activeHost?.close()
  activeHost = link
}

/** Closes the active host link, if any. */
export function leaveActiveHost(): void {
  const link = activeHost
  activeHost = null
  link?.close()
}
