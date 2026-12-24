/**
 * The results of matches *this device* finished — the detective's archive.
 *
 * V1's profile shows `Games`, `Wins` and `Win rate`. Those numbers have to come
 * from somewhere real or not be shown at all: this is the somewhere. A record is
 * written once, when the host says the match is over and the client can see who
 * won; it is a note about what happened, never an input to the rules.
 *
 * What a record may contain is decided by what the host actually publishes, not
 * by what would look good on a card:
 *
 *  - **Always** — the room pin, the moment it finished, and whether this seat
 *    won. All three are in the final `HostView`.
 *  - **Only when the view says so** — how many players were seated, which side
 *    took the case, the mode. They are `null` on old records, and a `null` is
 *    rendered as "not recorded" rather than as a zero.
 *  - **Never** — the Joker's identity when this seat was a detective, private
 *    questions or answers, unrevealed evidence, chat, session tokens. None of
 *    those is in a `HostView` for that seat, and none may be inferred here.
 *
 * Schema v1 (before the archive) was `{ roomPin, at, won }`, capped at 50 lines.
 * It is migrated in place, one way, preserving every line: `won` becomes
 * `outcome`, `at` becomes `finishedAt`, and the side that won stays `unknown`
 * because v1 never recorded it.
 */

import {
  asArray,
  asBoolean,
  asFiniteNumber,
  asRecord,
  asString,
  oneOf,
  readStored,
  removeStored,
  writeStored,
} from './storage'

export const HISTORY_KEY = 'dg:v2:history'
export const HISTORY_SCHEMA = 2

/**
 * Retention. Fifty was an arbitrary cap that silently deleted a player's archive
 * the moment they crossed it; two hundred is a stated limit, exported before it
 * bites, and the count is shown in the archive screen.
 */
export const HISTORY_LIMIT = 200

export type MatchResult = 'detectives' | 'joker' | 'unknown'
export type PlayerOutcome = 'win' | 'loss' | 'unknown'
export type GameMode = 'pass-and-play' | 'lan' | 'unknown'

export interface MatchRecord {
  readonly schemaVersion: number
  /** Stable identity for a match: the room pin, or an imported id. */
  readonly matchId: string
  readonly roomPin: string | null
  readonly finishedAt: number
  readonly result: MatchResult
  readonly outcome: PlayerOutcome
  readonly playerCount: number | null
  readonly gameMode: GameMode
  /** Who this seat was at the time; captured, not looked up later. */
  readonly nickname: string | null
  readonly avatarId: string | null
  readonly durationMs: number | null
  /** True for a record that came from a file rather than from a finished match. */
  readonly imported: boolean
}

/** What a finished match can hand over. Everything optional is optional for real. */
export interface MatchInput {
  readonly roomPin: string
  readonly at: number
  readonly won: boolean
  readonly playerCount?: number | null
  readonly gameMode?: GameMode
  readonly nickname?: string | null
  readonly avatarId?: string | null
  readonly result?: MatchResult
  readonly durationMs?: number | null
}

const legacyToRecord = (entry: Record<string, unknown>): MatchRecord | null => {
  const roomPin = typeof entry.roomPin === 'string' && entry.roomPin !== '' ? entry.roomPin : null
  if (roomPin === null) return null
  const at = asFiniteNumber(entry.at) ?? 0
  const won = entry.won === true
  return {
    schemaVersion: HISTORY_SCHEMA,
    matchId: `pin:${roomPin}`,
    roomPin,
    finishedAt: at,
    result: 'unknown',
    outcome: won ? 'win' : 'loss',
    playerCount: null,
    gameMode: 'unknown',
    nickname: null,
    avatarId: null,
    durationMs: null,
    imported: false,
  }
}

function parseRecord(entry: unknown): MatchRecord | null {
  const record = asRecord(entry)
  if (record === null) return null
  // A v1 line has no schemaVersion; that is the migration signal, not an error.
  if (record.schemaVersion !== HISTORY_SCHEMA) return legacyToRecord(record)
  const matchId = asString(record.matchId, '')
  const finishedAt = asFiniteNumber(record.finishedAt)
  if (matchId === '' || finishedAt === null) return null
  const playerCount = asFiniteNumber(record.playerCount)
  const durationMs = asFiniteNumber(record.durationMs)
  const nickname = typeof record.nickname === 'string' && record.nickname !== '' ? record.nickname : null
  const avatarId = typeof record.avatarId === 'string' && record.avatarId !== '' ? record.avatarId : null
  return {
    schemaVersion: HISTORY_SCHEMA,
    matchId,
    roomPin: typeof record.roomPin === 'string' && record.roomPin !== '' ? record.roomPin : null,
    finishedAt,
    result: oneOf(record.result, ['detectives', 'joker', 'unknown'] as const, 'unknown'),
    outcome: oneOf(record.outcome, ['win', 'loss', 'unknown'] as const, 'unknown'),
    playerCount:
      playerCount !== null && Number.isInteger(playerCount) && playerCount >= 4 && playerCount <= 20
        ? playerCount
        : null,
    gameMode: oneOf(record.gameMode, ['pass-and-play', 'lan', 'unknown'] as const, 'unknown'),
    nickname,
    avatarId,
    durationMs: durationMs !== null && durationMs >= 0 ? durationMs : null,
    imported: asBoolean(record.imported, false),
  }
}

/** Newest first, deduped by match id. */
export function readHistory(): MatchRecord[] {
  const stored = readStored(HISTORY_KEY)
  if (!Array.isArray(stored)) return []
  const seen = new Set<string>()
  const records: MatchRecord[] = []
  for (const entry of stored) {
    const record = parseRecord(entry)
    if (record === null || seen.has(record.matchId)) continue
    seen.add(record.matchId)
    records.push(record)
  }
  return records.sort((left, right) => right.finishedAt - left.finishedAt)
}

function persist(records: readonly MatchRecord[]): MatchRecord[] {
  const trimmed = [...records]
    .sort((left, right) => right.finishedAt - left.finishedAt)
    .slice(0, HISTORY_LIMIT)
  writeStored(HISTORY_KEY, trimmed)
  return trimmed
}

/**
 * Records a finished match once per room. The host replays `FINISHED` on every
 * poll, so the room pin is the key: ten polls are one match, not ten wins.
 */
export function recordMatch(input: MatchInput): MatchRecord[] {
  const history = readHistory()
  const matchId = `pin:${input.roomPin}`
  if (history.some((entry) => entry.matchId === matchId)) return history
  const record: MatchRecord = {
    schemaVersion: HISTORY_SCHEMA,
    matchId,
    roomPin: input.roomPin,
    finishedAt: input.at,
    result: input.result ?? 'unknown',
    outcome: input.won ? 'win' : 'loss',
    playerCount: input.playerCount ?? null,
    gameMode: input.gameMode ?? 'unknown',
    nickname: input.nickname ?? null,
    avatarId: input.avatarId ?? null,
    durationMs: input.durationMs ?? null,
    imported: false,
  }
  return persist([record, ...history])
}

/** Merges imported records, never replacing a local one with the same id. */
export function mergeHistory(
  existing: readonly MatchRecord[],
  incoming: readonly MatchRecord[],
): { readonly records: readonly MatchRecord[]; readonly added: number; readonly duplicates: number } {
  const seen = new Set(existing.map((entry) => entry.matchId))
  const fresh: MatchRecord[] = []
  let duplicates = 0
  for (const record of incoming) {
    if (seen.has(record.matchId)) {
      duplicates += 1
      continue
    }
    seen.add(record.matchId)
    fresh.push(record)
  }
  if (fresh.length === 0) return { records: existing, added: 0, duplicates }
  const records = persist([...existing, ...fresh])
  return { records, added: fresh.length, duplicates }
}

// ------------------------------------------------------------------- summary ---

export interface MatchSummary {
  readonly games: number
  readonly wins: number
  /** Wins as a percentage, rounded — 0 matches is 0, not NaN. */
  readonly winRate: number
}

export function summarise(history: readonly MatchRecord[]): MatchSummary {
  const games = history.length
  const wins = history.filter((entry) => entry.outcome === 'win').length
  return { games, wins, winRate: games === 0 ? 0 : Math.round((wins / games) * 100) }
}

export interface ArchiveStatistics extends MatchSummary {
  readonly losses: number
  /** Records where the outcome was never recorded — shown, not counted as loss. */
  readonly unknown: number
  readonly currentStreak: number
  readonly bestStreak: number
  readonly byMode: Readonly<Record<GameMode, number>>
  readonly averageDurationMs: number | null
  readonly firstAt: number | null
  readonly lastAt: number | null
}

/**
 * Everything the archive screen shows, derived from the records and nothing
 * else. An `unknown` outcome breaks a streak instead of extending it: the honest
 * reading of "we do not know whether that was a win" is not "a win".
 */
export function statistics(history: readonly MatchRecord[]): ArchiveStatistics {
  const summary = summarise(history)
  const ordered = [...history].sort((left, right) => right.finishedAt - left.finishedAt)
  let bestStreak = 0
  let streak = 0
  for (const record of ordered) {
    if (record.outcome === 'win') {
      streak += 1
      bestStreak = Math.max(bestStreak, streak)
    } else {
      streak = 0
    }
  }
  const currentStreak = (() => {
    let run = 0
    for (const record of ordered) {
      if (record.outcome !== 'win') break
      run += 1
    }
    return run
  })()
  const byMode: Record<GameMode, number> = { lan: 0, 'pass-and-play': 0, unknown: 0 }
  for (const record of ordered) byMode[record.gameMode] += 1
  const durations = ordered
    .map((record) => record.durationMs)
    .filter((value): value is number => value !== null && value > 0)
  return {
    ...summary,
    losses: ordered.filter((record) => record.outcome === 'loss').length,
    unknown: ordered.filter((record) => record.outcome === 'unknown').length,
    currentStreak,
    bestStreak,
    byMode,
    averageDurationMs:
      durations.length === 0
        ? null
        : Math.round(durations.reduce((total, value) => total + value, 0) / durations.length),
    firstAt: ordered.length === 0 ? null : ordered[ordered.length - 1]!.finishedAt,
    lastAt: ordered.length === 0 ? null : ordered[0]!.finishedAt,
  }
}

/** For tests and for "start over" in the archive screen. */
export function clearHistory(): void {
  removeStored(HISTORY_KEY)
}

// ------------------------------------------------------------------- export ---

export const HISTORY_EXPORT_FORMAT = 'detective-genius-history'
export const HISTORY_EXPORT_SCHEMA = 1

export interface HistoryExport {
  readonly format: string
  readonly schemaVersion: number
  readonly exportedAt: string
  readonly appVersion: string
  readonly records: readonly MatchRecord[]
}

export function exportHistory(
  history: readonly MatchRecord[],
  appVersion: string,
  now = new Date(),
): HistoryExport {
  return {
    format: HISTORY_EXPORT_FORMAT,
    schemaVersion: HISTORY_EXPORT_SCHEMA,
    exportedAt: now.toISOString(),
    appVersion,
    // The export is the record itself — every field here is already safe. The
    // danger is what *could* be added later, which is why the shape is explicit
    // rather than a spread of whatever is in memory.
    records: history.map((record) => ({ ...record })),
  }
}

export interface HistoryImportResult {
  readonly records: readonly MatchRecord[]
  readonly rejected: number
  readonly duplicates: number
}

/**
 * Reads an exported archive. Imported records are marked `imported` and are
 * never treated as verified results by the UI: they are the player's own copy of
 * their own file, which is evidence of nothing more than that.
 */
export function parseHistoryExport(
  raw: unknown,
  existing: readonly MatchRecord[] = [],
): HistoryImportResult {
  const record = asRecord(raw)
  if (record === null || record.format !== HISTORY_EXPORT_FORMAT) {
    return { records: [], rejected: 1, duplicates: 0 }
  }
  if (record.schemaVersion !== HISTORY_EXPORT_SCHEMA) {
    return { records: [], rejected: 1, duplicates: 0 }
  }
  const seen = new Set(existing.map((entry) => entry.matchId))
  const records: MatchRecord[] = []
  let rejected = 0
  let duplicates = 0
  for (const entry of asArray(record.records)) {
    const parsed = parseRecord({ ...(asRecord(entry) ?? {}), imported: true })
    if (parsed === null || parsed.outcome === 'unknown') {
      // A record with no outcome is not a result; importing it would add a line
      // that can never be counted.
      rejected += 1
      continue
    }
    if (seen.has(parsed.matchId)) {
      duplicates += 1
      continue
    }
    seen.add(parsed.matchId)
    records.push({ ...parsed, imported: true })
  }
  return { records, rejected, duplicates }
}
