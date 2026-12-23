/**
 * The results of matches *this device* finished.
 *
 * V1's profile shows `Games`, `Wins` and `Win rate`. Those numbers have to come
 * from somewhere real or not be shown at all: this is the somewhere. A record is
 * written once, when the host says the match is over and the client can see who
 * won; it is a note about what happened, never an input to the rules.
 *
 * It is deliberately small and local: a match is a line, fifty lines are kept, and
 * nothing leaves the device. A host that replays `FINISHED` on every poll must not
 * count as ten wins — that is why the room pin is the key.
 */

export const HISTORY_KEY = 'dg:v2:history'
export const HISTORY_LIMIT = 50

export interface MatchRecord {
  readonly roomPin: string
  readonly at: number
  readonly won: boolean
}

export interface MatchSummary {
  readonly games: number
  readonly wins: number
  /** Wins as a percentage, rounded — 0 matches is 0, not NaN. */
  readonly winRate: number
}

export function readHistory(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (raw === null) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((entry): MatchRecord[] => {
      if (typeof entry !== 'object' || entry === null) return []
      const record = entry as Record<string, unknown>
      if (typeof record.roomPin !== 'string') return []
      return [
        {
          roomPin: record.roomPin,
          at: typeof record.at === 'number' ? record.at : 0,
          won: record.won === true,
        },
      ]
    })
  } catch {
    return []
  }
}

/**
 * Records a finished match once per room. Returns the new history, so a caller can
 * render without re-reading storage.
 */
export function recordMatch(record: MatchRecord): MatchRecord[] {
  const history = readHistory()
  if (history.some((entry) => entry.roomPin === record.roomPin)) return history
  const next = [record, ...history].slice(0, HISTORY_LIMIT)
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
  } catch {
    /* storage may be unavailable; the profile then shows nothing rather than a lie */
  }
  return next
}

export function summarise(history: readonly MatchRecord[]): MatchSummary {
  const games = history.length
  const wins = history.filter((entry) => entry.won).length
  return { games, wins, winRate: games === 0 ? 0 : Math.round((wins / games) * 100) }
}

/** For tests and for "start over" in the profile screen. */
export function clearHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY)
  } catch {
    /* nothing to clear */
  }
}
