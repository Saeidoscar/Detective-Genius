/**
 * Personal data, out and back in.
 *
 * The profile is the only place this application keeps anything about a person,
 * and a player should be able to take it with them — to move phones, to look at
 * it, or simply to know that it exists. So there are two envelopes here: one for
 * the match archive (`state/history.ts`) and one for everything the dossier
 * holds.
 *
 * Two rules govern the contents. First, **the allowlist is explicit**: the export
 * is built field by field, never by spreading a store, so a field added later
 * cannot leak by default. Second, **an import is never authoritative**: settings
 * and cosmetics may be replaced after an explicit confirmation, question sets and
 * history are merged, and imported match records stay marked as imported because
 * a file is not evidence that a game was played.
 *
 * What is *not* in here, and must never be: session tokens, the room pin of a
 * live match, the Joker's identity, sealed packages, chat lines, other players'
 * data. None of it is stored with the profile, and none of it is read here.
 */

import { APP_VERSION } from '../config'
import {
  parseInventoryRecord,
  readInventory,
  saveInventory,
  type Inventory,
} from './cosmetics'
import {
  parseProfileRecord,
  readProfile,
  saveProfile,
  type Profile,
} from './profile'
import {
  importSets,
  type QuestionSet,
} from './questionSets'
import {
  mergeHistory,
  parseHistoryExport,
  readHistory,
  type MatchRecord,
} from './history'
import { asArray, asRecord } from './storage'
import {
  parseSettingsRecord,
  readSettings,
  saveSettings,
  type Settings,
} from './settings'

export const PLAYER_DATA_FORMAT = 'detective-genius-player-data'
export const PLAYER_DATA_SCHEMA = 1

export interface PlayerDataExport {
  readonly format: string
  readonly schemaVersion: number
  readonly exportedAt: string
  readonly appVersion: string
  readonly profile: Profile
  readonly settings: Settings
  readonly cosmetics: Inventory
  readonly questionSets: readonly QuestionSet[]
  readonly matchHistory: readonly MatchRecord[]
}

export function buildPlayerData(now = new Date()): PlayerDataExport {
  const profile = readProfile()
  return {
    format: PLAYER_DATA_FORMAT,
    schemaVersion: PLAYER_DATA_SCHEMA,
    exportedAt: now.toISOString(),
    appVersion: APP_VERSION,
    profile,
    settings: readSettings(),
    cosmetics: readInventory(),
    questionSets: profile.questionSets,
    matchHistory: readHistory(),
  }
}

/** What an export contains, in plain categories — shown before it is written. */
export interface ExportSummary {
  readonly questionSets: number
  readonly matchRecords: number
  readonly cosmeticChoices: number
  readonly includesIdentity: boolean
  readonly includesSettings: boolean
}

export function summarisePlayerData(data: PlayerDataExport): ExportSummary {
  return {
    questionSets: data.questionSets.length,
    matchRecords: data.matchHistory.length,
    cosmeticChoices: Object.keys(data.cosmetics.equipped).length,
    includesIdentity: data.profile.nickname !== '' || data.profile.signature.text !== '',
    includesSettings: true,
  }
}

// ---------------------------------------------------------------------- files ---

/** `2026-12-24` in the player's own timezone, for a filename that sorts. */
export function dateStamp(date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function historyFilename(date = new Date()): string {
  return `detective-genius-history-${dateStamp(date)}.json`
}

export function playerDataFilename(date = new Date()): string {
  return `detective-genius-player-${dateStamp(date)}.json`
}

export type SaveOutcome = 'shared' | 'downloaded' | 'unavailable'

/**
 * Hands a JSON file to the platform, in the order that actually works on a
 * phone: the share sheet first (Android's WebView has no download manager of its
 * own), then a blob download for a browser, and — when neither exists — nothing,
 * so the screen can offer the text to copy instead of pretending.
 */
export async function saveJsonFile(filename: string, text: string): Promise<SaveOutcome> {
  const scope = globalThis as unknown as {
    navigator?: Navigator
    URL?: typeof URL
    document?: Document
  }

  const file =
    typeof File === 'function' ? new File([text], filename, { type: 'application/json' }) : null
  const share = scope.navigator?.share?.bind(scope.navigator)
  const canShare = scope.navigator?.canShare?.bind(scope.navigator)
  if (file !== null && typeof share === 'function') {
    try {
      if (typeof canShare !== 'function' || canShare({ files: [file] })) {
        await share({ files: [file], title: filename })
        return 'shared'
      }
    } catch {
      /* the user cancelled, or the platform refused — fall through to download */
    }
  }

  const createObjectUrl = scope.URL?.createObjectURL?.bind(scope.URL)
  const revoke = scope.URL?.revokeObjectURL?.bind(scope.URL)
  if (typeof createObjectUrl === 'function' && scope.document !== undefined) {
    try {
      const url = createObjectUrl(new Blob([text], { type: 'application/json' }))
      const anchor = scope.document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.rel = 'noopener'
      scope.document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      revoke?.(url)
      return 'downloaded'
    } catch {
      return 'unavailable'
    }
  }
  return 'unavailable'
}

// --------------------------------------------------------------------- import ---

export interface PlayerDataPreview {
  readonly valid: boolean
  readonly error: 'format' | 'schemaVersion' | null
  readonly questionSets: number
  readonly rejectedSets: number
  readonly duplicateSets: number
  readonly matchRecords: number
  readonly rejectedRecords: number
  readonly duplicateRecords: number
  readonly nickname: string
  readonly exportedAt: string
  readonly profile: Profile | null
  readonly settings: Settings | null
  readonly cosmetics: Inventory | null
  readonly sets: readonly QuestionSet[]
  readonly records: readonly MatchRecord[]
}

const emptyPreview = (error: PlayerDataPreview['error']): PlayerDataPreview => ({
  valid: false,
  error,
  questionSets: 0,
  rejectedSets: 0,
  duplicateSets: 0,
  matchRecords: 0,
  rejectedRecords: 0,
  duplicateRecords: 0,
  nickname: '',
  exportedAt: '',
  profile: null,
  settings: null,
  cosmetics: null,
  sets: [],
  records: [],
})

/**
 * Validates a file without touching a single store. The screen shows the counts,
 * the player confirms, and only then does `applyPlayerData` write.
 */
export function previewPlayerData(raw: unknown, existingProfile = readProfile()): PlayerDataPreview {
  const record = asRecord(raw)
  if (record === null) return emptyPreview('format')
  if (record.format !== PLAYER_DATA_FORMAT) return emptyPreview('format')
  if (record.schemaVersion !== PLAYER_DATA_SCHEMA) return emptyPreview('schemaVersion')

  const profileRecord = asRecord(record.profile)
  const settingsRecord = asRecord(record.settings)
  const cosmeticsRecord = asRecord(record.cosmetics)

  const sets = importSets(
    { format: 'detective-genius-question-sets', schemaVersion: 1, sets: asArray(record.questionSets) },
    existingProfile.questionSets,
  )
  const history = parseHistoryExport({
    format: 'detective-genius-history',
    schemaVersion: 1,
    records: asArray(record.matchHistory),
  })

  return {
    valid: true,
    error: null,
    questionSets: sets.sets.length,
    rejectedSets: sets.rejected.length,
    duplicateSets: sets.duplicates,
    matchRecords: history.records.length,
    rejectedRecords: history.rejected,
    duplicateRecords: history.duplicates,
    nickname: typeof profileRecord?.nickname === 'string' ? profileRecord.nickname : '',
    exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : '',
    profile: profileRecord === null ? null : readProfileFrom(profileRecord),
    settings: settingsRecord === null ? null : readSettingsFrom(settingsRecord),
    cosmetics: cosmeticsRecord === null ? null : readInventoryFrom(cosmeticsRecord),
    sets: sets.sets,
    records: history.records,
  }
}

/**
 * Writes a previewed import. The merge rules are the honest ones: sets and
 * records are added, never overwritten; identity, settings and cosmetics are
 * replaced only when the caller says the player confirmed it.
 */
export function applyPlayerData(
  preview: PlayerDataPreview,
  options: { readonly replaceIdentity: boolean } = { replaceIdentity: false },
): { readonly addedSets: number; readonly addedRecords: number; readonly replacedIdentity: boolean } {
  const current = readProfile()
  const mergedSets = [...current.questionSets, ...preview.sets]
  const nextProfile: Profile =
    options.replaceIdentity && preview.profile !== null
      ? {
          ...preview.profile,
          questionSets: mergedSets,
          defaultQuestionSetId: preview.profile.defaultQuestionSetId,
        }
      : { ...current, questionSets: mergedSets }
  saveProfile(nextProfile)

  const merged = mergeHistory(readHistory(), preview.records)
  if (options.replaceIdentity) {
    if (preview.settings !== null) {
      saveSettings(preview.settings)
    }
    if (preview.cosmetics !== null) {
      // Only catalog-valid ids survive — `readInventoryFrom` already filtered
      // them, so an imported file cannot equip an item that does not exist.
      saveInventory(preview.cosmetics)
    }
  }
  return {
    addedSets: preview.sets.length,
    addedRecords: merged.added,
    replacedIdentity: options.replaceIdentity && preview.profile !== null,
  }
}

// --- tolerant parsers: an import is data from a file, so nothing is trusted ---
//
// The parsers are the readers' own (`parseProfileRecord`, `parseSettingsRecord`,
// `parseInventoryRecord`), not a second copy: a shape is validated in exactly one
// place, and an import cannot accept something the store would have repaired.

function readProfileFrom(record: Record<string, unknown>): Profile {
  return parseProfileRecord(record)
}

function readSettingsFrom(record: Record<string, unknown>): Settings {
  return parseSettingsRecord(record)
}

function readInventoryFrom(record: Record<string, unknown>): Inventory {
  return parseInventoryRecord(record)
}
