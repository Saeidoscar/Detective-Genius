/**
 * Who you are, on this device.
 *
 * V1 keeps a nickname, an avatar and a bank of three questions in `localStorage`
 * and reads them at launch. That is the "profile" the game actually uses — the
 * badge, friends, clubs and trophy tiles around it were display-only. This
 * module is the part with behaviour: it survives a relaunch, it is what a join
 * and a question-authoring form are pre-filled from, and since the identity
 * overhaul it is also the dossier the player decorates.
 *
 * Schemas, and why there is a version number at all:
 *
 *  - **v1** (before this overhaul) — `{ nickname, avatarId, savedQuestions[3] }`.
 *  - **v2** — adds a motto, a signature, a visibility choice, and replaces the
 *    flat three-question bank with the archive in `state/questionSets.ts`.
 *
 * The migration is one-way and idempotent: a v1 record becomes v2 with its three
 * questions in slot order, in a set named by a key so the name follows the
 * interface language. The bytes are preserved exactly — an empty slot stays an
 * empty slot. Nothing is deleted until the migrated record has been written, and
 * if the write fails the in-memory profile is still usable for this session.
 *
 * Cosmetics are deliberately **not** here: what a player wears is inventory
 * (`state/cosmetics.ts`), what a player *is* is this file. The one exception is
 * the signature's text, because it is prose the player typed.
 *
 * Nothing here is game state. A room's rules, seats and results come from the
 * host; this is only what the person wrote about themselves.
 */

import { asRecord, readStored, removeStored, writeStored } from './storage'
import { starterSet, normaliseQuestions, type QuestionSet } from './questionSets'

export const PROFILE_KEY = 'dg:v2:profile'
export const PROFILE_SCHEMA = 2

export const NICKNAME_MAX_LENGTH = 24
export const MOTTO_MAX_LENGTH = 60
export const SIGNATURE_MAX_LENGTH = 32

export type AvatarCategory = 'detectives' | 'shahnameh' | 'animals' | 'mythical' | 'disguises' | 'objects'

export interface Avatar {
  readonly id: string
  readonly emoji: string
  readonly category: AvatarCategory
}

const SOCIETY = ['detective', 'laleh', 'sterling', 'agatha', 'ryu', 'celeste', 'arjun', 'vera', 'santiago', 'noir', 'magnus', 'elias', 'zahra', 'flynn', 'chen', 'rose']
const SHAHNAMEH = ['rostam', 'rudabeh', 'zal', 'tahmineh', 'sohrab', 'gordafarid', 'kaveh', 'farangis', 'siyavash', 'manizheh', 'bijan', 'piran', 'katayoun', 'esfandiar', 'sindokht', 'zahhak']
export const PORTRAITS = [...SOCIETY, ...SHAHNAMEH]
export const isShahnameh = (index: number) => index >= SOCIETY.length && index < PORTRAITS.length

export function portraitIndex(id: string | undefined, fallback = 0): number {
  const index = PORTRAITS.indexOf(id ?? '')
  return index < 0 ? fallback % SOCIETY.length : index
}

/**
 * The first sixteen IDs match both art sheets. Keep V1's avatar list (`app/src/main/assets/www/index.html`, the
 * `AVATARS` table). The ids are the protocol's `avatarId`, so a player keeps the
 * same face in a V1 room. The categories are for the studio's filters and are
 * cosmetic metadata — the wire never sees them.
 */
export const AVATARS: readonly Avatar[] = [
  ...SOCIETY.map(id => ({ id, emoji: '🕵️', category: 'detectives' as const })),
  ...SHAHNAMEH.map(id => ({ id, emoji: '🕵️', category: 'shahnameh' as const })),
  { id: 'owl', emoji: '🦉', category: 'animals' },
  { id: 'fox', emoji: '🦊', category: 'animals' },
  { id: 'cat', emoji: '🐱', category: 'animals' },
  { id: 'robot', emoji: '🤖', category: 'objects' },
  { id: 'ghost', emoji: '👻', category: 'mythical' },
  { id: 'artist', emoji: '🎨', category: 'disguises' },
  { id: 'scientist', emoji: '🔬', category: 'disguises' },
  { id: 'pirate', emoji: '🏴‍☠️', category: 'disguises' },
  { id: 'knight', emoji: '🛡️', category: 'detectives' },
  { id: 'alien', emoji: '👽', category: 'mythical' },
  { id: 'penguin', emoji: '🐧', category: 'animals' },
  { id: 'raven', emoji: '🪶', category: 'animals' },
  { id: 'explorer', emoji: '🧭', category: 'detectives' },
  { id: 'jester', emoji: '🃏', category: 'mythical' },
  { id: 'ninja', emoji: '🥷', category: 'detectives' },
  { id: 'wizard', emoji: '🧙', category: 'mythical' },
  { id: 'inventor', emoji: '⚙️', category: 'objects' },
  { id: 'wolf', emoji: '🐺', category: 'animals' },
  { id: 'panda', emoji: '🐼', category: 'animals' },
  { id: 'time_traveler', emoji: '⏳', category: 'mythical' },
  { id: 'phantom', emoji: '🎭', category: 'mythical' },
]

export const DEFAULT_AVATAR = 'detective'
/** Three, because a detective writes three questions (the host enforces the count). */
export const SAVED_QUESTION_COUNT = 3

/**
 * Who may see what. Defaults to the least revealing option that still shows a
 * face: a room shows the nickname and the avatar, and nothing else, until the
 * protocol grows a public-profile DTO that both ends agree on.
 */
export type Visibility = 'minimal' | 'standard' | 'full'

export interface Signature {
  readonly enabled: boolean
  readonly text: string
}

export interface Profile {
  readonly schemaVersion: number
  readonly nickname: string
  readonly avatarId: string
  readonly motto: string
  readonly signature: Signature
  readonly visibility: Visibility
  readonly questionSets: readonly QuestionSet[]
  readonly defaultQuestionSetId: string
  readonly updatedAt: number
}

export const EMPTY_SIGNATURE: Signature = { enabled: false, text: '' }

export function emptyProfile(): Profile {
  const starter = starterSet()
  return {
    schemaVersion: PROFILE_SCHEMA,
    nickname: '',
    avatarId: DEFAULT_AVATAR,
    motto: '',
    signature: EMPTY_SIGNATURE,
    visibility: 'standard',
    questionSets: [starter],
    defaultQuestionSetId: starter.id,
    updatedAt: 0,
  }
}

/** Kept for callers that only want a blank record (and for older imports). */
export const EMPTY_PROFILE: Profile = emptyProfile()

export function isKnownAvatar(id: string): boolean {
  return AVATARS.some((avatar) => avatar.id === id)
}

export function avatarEmoji(id: string): string {
  return AVATARS.find((avatar) => avatar.id === id)?.emoji ?? AVATARS[0]!.emoji
}

export function avatarCategory(id: string): AvatarCategory {
  return AVATARS.find((avatar) => avatar.id === id)?.category ?? 'detectives'
}

export function avatarsIn(category: AvatarCategory): readonly Avatar[] {
  return AVATARS.filter((avatar) => avatar.category === category)
}

/** The set a match would prefill from, repaired if the pointer went stale. */
export function defaultQuestionSet(profile: Profile): QuestionSet {
  const found = profile.questionSets.find((set) => set.id === profile.defaultQuestionSetId)
  if (found !== undefined) return found
  const first = profile.questionSets[0] ?? starterSet()
  return first
}

/** The three questions the authoring screen starts with. */
export function profileQuestions(profile: Profile): string[] {
  return normaliseQuestions(defaultQuestionSet(profile).questions)
}

function parseSignature(value: unknown): Signature {
  const record = asRecord(value)
  if (record === null) return EMPTY_SIGNATURE
  const text = typeof record.text === 'string' ? record.text.slice(0, SIGNATURE_MAX_LENGTH) : ''
  const enabled = record.enabled === true && text.trim() !== ''
  return { enabled, text }
}

function parseQuestions(value: unknown): string[] {
  if (!Array.isArray(value)) return normaliseQuestions([])
  return normaliseQuestions(value.map((entry) => (typeof entry === 'string' ? entry : '')))
}

function parseSet(value: unknown): QuestionSet | null {
  const record = asRecord(value)
  if (record === null) return null
  const id = typeof record.id === 'string' && record.id !== '' ? record.id : null
  if (id === null) return null
  const name = typeof record.name === 'string' ? record.name.slice(0, 60) : ''
  const nameKey = typeof record.nameKey === 'string' ? record.nameKey : undefined
  return {
    id,
    name,
    ...(nameKey === undefined ? {} : { nameKey }),
    questions: parseQuestions(record.questions),
    updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : 0,
    archived: record.archived === true,
  }
}

/**
 * Reads the profile, repairing anything a hand-edited, half-written or older
 * store contains: an unknown avatar falls back to the default, a set without
 * three readable slots is rebuilt, and a stale default pointer is re-pointed.
 * A corrupt value must never become a wrong identity.
 */
export function readProfile(): Profile {
  const record = asRecord(readStored(PROFILE_KEY))
  const profile = parseProfileRecord(record)
  // Write the v1 upgrade back once, so the next read is cheap and the old
  // fields stop being the only copy. The returned object is the one that was
  // persisted — same timestamp — so migrating twice produces the same profile
  // and a caller cannot see a value that was never stored. A failed write is
  // not fatal: this session runs on the migrated object and re-migrates later.
  if (record !== null && record.schemaVersion !== PROFILE_SCHEMA) {
    const migrated: Profile = { ...profile, updatedAt: Date.now() }
    writeStored(PROFILE_KEY, migrated)
    return migrated
  }
  return profile
}

/** Validates a profile-shaped record. Used by the reader and by imports. */
export function parseProfileRecord(record: Record<string, unknown> | null): Profile {
  if (record === null) return EMPTY_PROFILE
  const nickname =
    typeof record.nickname === 'string' ? record.nickname.slice(0, NICKNAME_MAX_LENGTH) : ''
  const avatarId =
    typeof record.avatarId === 'string' && isKnownAvatar(record.avatarId)
      ? record.avatarId
      : DEFAULT_AVATAR

  // v1 → v2: the flat bank becomes the starter set, slots in order, empties kept.
  const legacyQuestions = Array.isArray(record.savedQuestions) ? record.savedQuestions : []
  const parsedSets = Array.isArray(record.questionSets)
    ? record.questionSets.flatMap((entry): QuestionSet[] => {
        const set = parseSet(entry)
        return set === null ? [] : [set]
      })
    : []

  const questionSets =
    parsedSets.length > 0
      ? parsedSets
      : [
          starterSet(
            legacyQuestions.map((entry) => (typeof entry === 'string' ? entry : '')),
          ),
        ]

  const requestedDefault =
    typeof record.defaultQuestionSetId === 'string' ? record.defaultQuestionSetId : ''
  const defaultQuestionSetId = questionSets.some((set) => set.id === requestedDefault)
    ? requestedDefault
    : questionSets[0]!.id

  const visibility: Visibility =
    record.visibility === 'minimal' || record.visibility === 'full'
      ? record.visibility
      : 'standard'

  const profile: Profile = {
    schemaVersion: PROFILE_SCHEMA,
    nickname,
    avatarId,
    motto: typeof record.motto === 'string' ? record.motto.slice(0, MOTTO_MAX_LENGTH) : '',
    signature: parseSignature(record.signature),
    visibility,
    questionSets,
    defaultQuestionSetId,
    updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : 0,
  }

  return profile
}

export function saveProfile(next: Profile): boolean {
  // Field by field, never a spread: an object handed in from elsewhere must not
  // be able to write a key this module did not agree to store.
  return writeStored(PROFILE_KEY, {
    schemaVersion: PROFILE_SCHEMA,
    nickname: next.nickname.slice(0, NICKNAME_MAX_LENGTH),
    avatarId: isKnownAvatar(next.avatarId) ? next.avatarId : DEFAULT_AVATAR,
    motto: next.motto.slice(0, MOTTO_MAX_LENGTH),
    signature: {
      enabled: next.signature.enabled && next.signature.text.trim() !== '',
      text: next.signature.text.slice(0, SIGNATURE_MAX_LENGTH),
    },
    visibility: next.visibility,
    questionSets: next.questionSets,
    defaultQuestionSetId: next.defaultQuestionSetId,
    updatedAt: Date.now(),
  })
}

/** Used only by "erase local data", which asks before it does this. */
export function clearProfile(): void {
  removeStored(PROFILE_KEY)
}

/**
 * What a room may show about a player, filtered by the player's own choice.
 * Nothing here reaches another device today — the host has no public-profile DTO
 * — so this is the *preview* of what would be shared, and the honest ceiling.
 */
export interface PublicIdentity {
  readonly nickname: string
  readonly avatarId: string | null
  readonly titleKey: string | null
  readonly motto: string | null
}

export function publicIdentity(
  profile: Profile,
  titleKey: string | null,
): PublicIdentity {
  if (profile.visibility === 'minimal') {
    return { nickname: profile.nickname, avatarId: null, titleKey: null, motto: null }
  }
  if (profile.visibility === 'standard') {
    return { nickname: profile.nickname, avatarId: profile.avatarId, titleKey: null, motto: null }
  }
  return {
    nickname: profile.nickname,
    avatarId: profile.avatarId,
    titleKey,
    motto: profile.motto.trim() === '' ? null : profile.motto,
  }
}
