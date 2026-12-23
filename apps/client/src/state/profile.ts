/**
 * Who you are, on this device.
 *
 * V1 keeps a nickname, an avatar and a bank of saved questions in `localStorage`
 * (`detective_nickname`, `detective_avatar`, `detective_saved_questions`) and reads
 * them at launch. That is the "profile" the game actually uses — the badge,
 * friends, clubs and trophy tiles around it were display-only. This module is the
 * part with behaviour: it survives a relaunch and it is what a join and a
 * question-authoring form are pre-filled from.
 *
 * Nothing here is game state. A room's rules, seats and results all come from the
 * host; this is only what the person typed about themselves.
 */

export const PROFILE_KEY = 'dg:v2:profile'

export interface Avatar {
  readonly id: string
  readonly emoji: string
}

/**
 * V1's avatar list, in V1's order (`app/src/main/assets/www/index.html`, the
 * `AVATARS` table). The ids are the protocol's `avatarId`, so a player keeps the
 * same face in a V1 room.
 */
export const AVATARS: readonly Avatar[] = [
  { id: 'detective', emoji: '🕵️' },
  { id: 'owl', emoji: '🦉' },
  { id: 'fox', emoji: '🦊' },
  { id: 'cat', emoji: '🐱' },
  { id: 'robot', emoji: '🤖' },
  { id: 'ghost', emoji: '👻' },
  { id: 'artist', emoji: '🎨' },
  { id: 'scientist', emoji: '🔬' },
  { id: 'pirate', emoji: '🏴‍☠️' },
  { id: 'knight', emoji: '🛡️' },
  { id: 'alien', emoji: '👽' },
  { id: 'penguin', emoji: '🐧' },
  { id: 'raven', emoji: '🪶' },
  { id: 'explorer', emoji: '🧭' },
  { id: 'jester', emoji: '🃏' },
  { id: 'ninja', emoji: '🥷' },
  { id: 'wizard', emoji: '🧙' },
  { id: 'inventor', emoji: '⚙️' },
  { id: 'wolf', emoji: '🐺' },
  { id: 'panda', emoji: '🐼' },
  { id: 'time_traveler', emoji: '⏳' },
  { id: 'phantom', emoji: '🎭' },
]

export const DEFAULT_AVATAR = 'detective'
/** Three, because a detective writes three questions (the host enforces the count). */
export const SAVED_QUESTION_COUNT = 3

export interface Profile {
  readonly nickname: string
  readonly avatarId: string
  readonly savedQuestions: readonly string[]
}

export const EMPTY_PROFILE: Profile = {
  nickname: '',
  avatarId: DEFAULT_AVATAR,
  savedQuestions: [],
}

export function isKnownAvatar(id: string): boolean {
  return AVATARS.some((avatar) => avatar.id === id)
}

export function avatarEmoji(id: string): string {
  return AVATARS.find((avatar) => avatar.id === id)?.emoji ?? AVATARS[0]!.emoji
}

/**
 * Reads the profile, repairing anything a hand-edited or half-written store
 * contains: an unknown avatar falls back to the default and non-string questions
 * are dropped, because a corrupt value must not become a wrong identity.
 */
export function readProfile(): Profile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY)
    if (raw === null) return EMPTY_PROFILE
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return EMPTY_PROFILE
    const record = parsed as Record<string, unknown>
    const nickname = typeof record.nickname === 'string' ? record.nickname : ''
    const avatarId =
      typeof record.avatarId === 'string' && isKnownAvatar(record.avatarId)
        ? record.avatarId
        : DEFAULT_AVATAR
    const savedQuestions = Array.isArray(record.savedQuestions)
      ? record.savedQuestions
          .filter((entry): entry is string => typeof entry === 'string')
          .slice(0, SAVED_QUESTION_COUNT)
      : []
    return { nickname, avatarId, savedQuestions }
  } catch {
    return EMPTY_PROFILE
  }
}

export function saveProfile(next: Profile): void {
  try {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({
        nickname: next.nickname,
        avatarId: isKnownAvatar(next.avatarId) ? next.avatarId : DEFAULT_AVATAR,
        savedQuestions: next.savedQuestions.slice(0, SAVED_QUESTION_COUNT),
      }),
    )
  } catch {
    /* storage may be unavailable; the session keeps working without it */
  }
}
