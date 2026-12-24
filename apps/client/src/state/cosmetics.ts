/**
 * Cosmetics: one catalog, one inventory, no loot boxes.
 *
 * A player's identity is assembled from parts — a frame around the portrait, a
 * background behind the dossier, a title, a hand for letters, the paper a letter
 * is written on, the wallpaper behind table talk. Each part is a catalog entry
 * with an id, a name key and a stated way of being obtained. Nothing here draws
 * on a random number generator, and nothing here can be bought: the V2 store is
 * not implemented, so an item that will live there is marked `future-store` and
 * cannot be equipped. `locked` means exactly one thing — "finish *n* cases" —
 * and the number comes from the same history the profile counts.
 *
 * Three rules kept this honest, and they are the reason the module exists rather
 * than a `const FRAMES = [...]` inside a screen:
 *
 *  - **Unknown ids are safe.** A catalog update that renames an item, or a
 *    hand-edited store, must fall back to the default rather than to a blank
 *    portrait.
 *  - **Ownership is derived, never deleted.** A player's owned ids survive a
 *    catalog change; only ids that no longer exist drop out of the render.
 *  - **Cosmetics are presentation only.** Nothing in this file is read by the
 *    engine, the host or the wire — see `src/test/no-rules.test.ts`.
 */

import {
  asArray,
  asRecord,
  asString,
  readStored,
  removeStored,
  writeStored,
} from './storage'

export const COSMETICS_KEY = 'dg:v2:cosmetics'
export const COSMETICS_SCHEMA = 1

/**
 * Categories that have a picker here. `avatar` lives in `state/profile.ts`,
 * because those ids are the protocol's `avatarId` and must keep working in a V1
 * room; `question-set` lives in `state/questionSets.ts`, because a set is
 * content, not decoration.
 */
export type CosmeticCategory =
  | 'frame'
  | 'background'
  | 'title'
  | 'emoji-set'
  | 'chat-wallpaper'
  | 'envelope'
  | 'letter-paper'
  | 'signature-style'
  | 'signature-emblem'
  | 'avatar-headwear'
  | 'avatar-accessory'

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'

/**
 * How an item is obtained. `default` is always owned; `match-count` is earned by
 * finishing that many cases on this device; `manual-grant` is written into the
 * inventory by an explicit, auditable act; `future-store` is **not obtainable**
 * in this build and the UI must say so rather than pretend.
 */
export type Unlock =
  | { readonly type: 'default' }
  | { readonly type: 'match-count'; readonly count: number }
  | { readonly type: 'manual-grant'; readonly reasonKey: string }
  | { readonly type: 'future-store' }

export interface Cosmetic {
  readonly id: string
  readonly category: CosmeticCategory
  readonly nameKey: string
  /** Absent for items whose name is enough — a title does not need a blurb. */
  readonly descriptionKey?: string
  readonly rarity: Rarity
  readonly unlock: Unlock
  /**
   * What the renderer keys off. All current assets are CSS surfaces and glyphs,
   * so this is an identifier the stylesheet understands — never a URL, and
   * never something an imported file can point at.
   */
  readonly assetId: string
}

const item = (
  id: string,
  category: CosmeticCategory,
  rarity: Rarity,
  unlock: Unlock,
  options: { description?: boolean } = {},
): Cosmetic => ({
  id,
  category,
  nameKey: `cos_${id}_name`,
  ...(options.description === false ? {} : { descriptionKey: `cos_${id}_desc` }),
  rarity,
  unlock,
  assetId: id,
})

const owned = { type: 'default' } as const
const cases = (count: number): Unlock => ({ type: 'match-count', count })

/**
 * Frames. Rarity is a property of the drawing, not a drop rate: there is no
 * random acquisition in this build.
 */
const FRAMES: readonly Cosmetic[] = [
  item('frame-brass', 'frame', 'common', owned),
  item('frame-vintage', 'frame', 'common', owned),
  item('frame-velvet', 'frame', 'uncommon', cases(3)),
  item('frame-redacted', 'frame', 'uncommon', cases(6)),
  item('frame-royal', 'frame', 'rare', cases(10)),
  item('frame-raven', 'frame', 'rare', cases(14)),
  item('frame-verdict', 'frame', 'legendary', cases(20)),
  item('frame-phantom', 'frame', 'epic', { type: 'future-store' }),
]

const BACKGROUNDS: readonly Cosmetic[] = [
  item('bg-ink', 'background', 'common', owned),
  item('bg-news', 'background', 'common', owned),
  item('bg-ivory', 'background', 'common', owned),
  item('bg-rain', 'background', 'uncommon', owned),
  item('bg-shelves', 'background', 'uncommon', cases(2)),
  item('bg-wall', 'background', 'rare', cases(5)),
  item('bg-burgundy', 'background', 'rare', cases(8)),
  item('bg-fog', 'background', 'epic', cases(12)),
]

/**
 * Titles. Only titles a player has actually earned are offered; the rest are
 * listed with the count that earns them. There is no "Master of Deduction"
 * badge for opening the app.
 */
const TITLES: readonly Cosmetic[] = [
  item('title-none', 'title', 'common', owned, { description: false }),
  item('title-observer', 'title', 'common', owned, { description: false }),
  item('title-archivist', 'title', 'uncommon', cases(6), { description: false }),
  item('title-unseen', 'title', 'rare', cases(9), { description: false }),
  item('title-keeper', 'title', 'rare', cases(15), { description: false }),
  item('title-night', 'title', 'epic', cases(18), { description: false }),
  item('title-master', 'title', 'legendary', cases(25), { description: false }),
]

/**
 * Reaction sets. They are a tray of glyphs the player can drop into a chat line;
 * chat itself stays text-only, because the wire has no reaction packet and this
 * module is not allowed to invent one.
 */
export const REACTION_SETS: Readonly<Record<string, readonly string[]>> = {
  'emoji-classic': ['🔍', '🕵️', '❓', '💡', '📜', '🕯️'],
  'emoji-desk': ['🖋️', '📎', '🗂️', '☕', '🔔', '🪑'],
  'emoji-noir': ['🌧️', '🌒', '🚬', '🥃', '🎷', '🕶️'],
  'emoji-clues': ['🩸', '🔎', '📌', '🧩', '🗝️', '📁'],
  'emoji-verdicts': ['⚖️', '🔨', '🪶', '🏵️', '🎖️', '🥀'],
}

const EMOJI_SETS: readonly Cosmetic[] = [
  item('emoji-classic', 'emoji-set', 'common', owned),
  item('emoji-desk', 'emoji-set', 'uncommon', cases(3)),
  item('emoji-noir', 'emoji-set', 'rare', cases(6)),
  item('emoji-clues', 'emoji-set', 'rare', cases(9)),
  item('emoji-verdicts', 'emoji-set', 'epic', cases(12)),
]

const WALLPAPERS: readonly Cosmetic[] = [
  item('wall-none', 'chat-wallpaper', 'common', owned),
  item('wall-rain', 'chat-wallpaper', 'common', owned),
  item('wall-paper', 'chat-wallpaper', 'common', owned),
  item('wall-archive', 'chat-wallpaper', 'uncommon', cases(4)),
  item('wall-city', 'chat-wallpaper', 'rare', cases(7)),
  item('wall-ink', 'chat-wallpaper', 'rare', cases(11)),
  item('wall-velvet', 'chat-wallpaper', 'epic', cases(15)),
  item('wall-charcoal', 'chat-wallpaper', 'common', owned),
]

const ENVELOPES: readonly Cosmetic[] = [
  item('env-cream', 'envelope', 'common', owned),
  item('env-midnight', 'envelope', 'common', owned),
  item('env-kraft', 'envelope', 'common', owned),
  item('env-wax', 'envelope', 'uncommon', cases(5)),
  item('env-confidential', 'envelope', 'rare', cases(8)),
  item('env-rain', 'envelope', 'epic', cases(11)),
]

const PAPERS: readonly Cosmetic[] = [
  item('paper-cream', 'letter-paper', 'common', owned),
  item('paper-typewriter', 'letter-paper', 'common', owned),
  item('paper-aged', 'letter-paper', 'uncommon', cases(3)),
  item('paper-ivory', 'letter-paper', 'rare', cases(6)),
  item('paper-burgundy', 'letter-paper', 'epic', cases(10)),
]

const SIGNATURE_STYLES: readonly Cosmetic[] = [
  item('sig-roman', 'signature-style', 'common', owned),
  item('sig-calligraphic', 'signature-style', 'common', owned),
  item('sig-typewriter', 'signature-style', 'common', owned),
  item('sig-poster', 'signature-style', 'uncommon', owned),
]

const SIGNATURE_EMBLEMS: readonly Cosmetic[] = [
  item('emblem-none', 'signature-emblem', 'common', owned, { description: false }),
  item('emblem-key', 'signature-emblem', 'common', owned, { description: false }),
  item('emblem-raven', 'signature-emblem', 'uncommon', owned, { description: false }),
  item('emblem-seal', 'signature-emblem', 'rare', cases(6), { description: false }),
]

const HEADWEAR: readonly Cosmetic[] = [
  item('hw-deerstalker', 'avatar-headwear', 'common', owned, { description: false }),
  item('hw-fedora', 'avatar-headwear', 'uncommon', cases(3), { description: false }),
  item('hw-veil', 'avatar-headwear', 'rare', cases(7), { description: false }),
  item('hw-crown', 'avatar-headwear', 'epic', cases(12), { description: false }),
]

const ACCESSORIES: readonly Cosmetic[] = [
  item('acc-monocle', 'avatar-accessory', 'common', owned, { description: false }),
  item('acc-quill', 'avatar-accessory', 'uncommon', owned, { description: false }),
  item('acc-lens', 'avatar-accessory', 'rare', cases(5), { description: false }),
  item('acc-seal', 'avatar-accessory', 'epic', cases(9), { description: false }),
]

export const COSMETICS: readonly Cosmetic[] = [
  ...FRAMES,
  ...BACKGROUNDS,
  ...TITLES,
  ...EMOJI_SETS,
  ...WALLPAPERS,
  ...ENVELOPES,
  ...PAPERS,
  ...SIGNATURE_STYLES,
  ...SIGNATURE_EMBLEMS,
  ...HEADWEAR,
  ...ACCESSORIES,
]

const BY_ID = new Map(COSMETICS.map((entry) => [entry.id, entry]))

export function cosmeticById(id: string): Cosmetic | undefined {
  return BY_ID.get(id)
}

export function cosmeticsIn(category: CosmeticCategory): readonly Cosmetic[] {
  return COSMETICS.filter((entry) => entry.category === category)
}

/** What the player wears before choosing anything. */
export const DEFAULT_EQUIPPED: Readonly<Partial<Record<CosmeticCategory, string>>> = {
  frame: 'frame-brass',
  background: 'bg-ink',
  title: 'title-none',
  'emoji-set': 'emoji-classic',
  'chat-wallpaper': 'wall-none',
  envelope: 'env-cream',
  'letter-paper': 'paper-cream',
  'signature-style': 'sig-calligraphic',
  'signature-emblem': 'emblem-none',
}

export interface Inventory {
  readonly schemaVersion: number
  /** Ids granted explicitly. Earned and default items are not listed here. */
  readonly ownedIds: readonly string[]
  readonly equipped: Readonly<Partial<Record<CosmeticCategory, string>>>
  readonly favorites: readonly string[]
  readonly favoriteAvatars: readonly string[]
  /** Newest first, capped — the studio's "recently used" row. */
  readonly recentAvatars: readonly string[]
}

export const EMPTY_INVENTORY: Inventory = {
  schemaVersion: COSMETICS_SCHEMA,
  ownedIds: [],
  equipped: {},
  favorites: [],
  favoriteAvatars: [],
  recentAvatars: [],
}

export type UnlockState = 'owned' | 'locked' | 'future'

/**
 * Whether an item can be worn right now, and why not when it cannot.
 * `matches` is the number of finished cases this device recorded — the same
 * number the profile shows, passed in so this module never reads history itself.
 */
export function unlockState(entry: Cosmetic, inventory: Inventory, matches: number): UnlockState {
  if (entry.unlock.type === 'future-store') return 'future'
  if (entry.unlock.type === 'default') return 'owned'
  if (inventory.ownedIds.includes(entry.id)) return 'owned'
  if (entry.unlock.type === 'manual-grant') return 'locked'
  return matches >= entry.unlock.count ? 'owned' : 'locked'
}

/** How many more cases an item needs; 0 when it is not waitable. */
export function casesRemaining(entry: Cosmetic, matches: number): number {
  if (entry.unlock.type !== 'match-count') return 0
  return Math.max(0, entry.unlock.count - matches)
}

export function equippedItem(
  category: CosmeticCategory,
  inventory: Inventory,
): Cosmetic | undefined {
  const id = inventory.equipped[category] ?? DEFAULT_EQUIPPED[category]
  const entry = id === undefined ? undefined : BY_ID.get(id)
  // A catalog update that drops an id must not remove the player's frame look:
  // fall back to the default for the category rather than to nothing.
  if (entry !== undefined && entry.category === category) return entry
  const fallback = DEFAULT_EQUIPPED[category]
  return fallback === undefined ? undefined : BY_ID.get(fallback)
}

/** The CSS token a surface renders with — an id, never a URL. */
export function equippedAsset(category: CosmeticCategory, inventory: Inventory): string {
  return equippedItem(category, inventory)?.assetId ?? ''
}

/** Validates an inventory-shaped record. Used by the reader and by imports. */
export function parseInventoryRecord(record: Record<string, unknown> | null): Inventory {
  if (record === null) return EMPTY_INVENTORY
  const equippedRecord = asRecord(record.equipped) ?? {}
  const equipped: Partial<Record<CosmeticCategory, string>> = {}
  for (const [key, value] of Object.entries(equippedRecord)) {
    const id = asString(value, '')
    const entry = BY_ID.get(id)
    // Only a real item of the right category may be equipped; anything else is
    // dropped, so a hand-edited store cannot paint a phantom frame.
    if (entry !== undefined && entry.category === key) {
      equipped[entry.category] = entry.id
    }
  }
  const known = (value: unknown): value is string =>
    typeof value === 'string' && BY_ID.has(value)
  // An ownership grant is kept even when its item is not in today's catalog: a
  // cosmetic that a later build reinstates must not have to be re-earned, and a
  // grant is not a surface, so an unknown id here cannot paint anything. It is
  // still constrained to the id alphabet, so a hand-edited store cannot smuggle
  // markup into the list.
  const grantable = (value: unknown): value is string =>
    typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,48}$/.test(value)
  const avatars = (value: unknown): string[] =>
    asArray(value).filter((entry): entry is string => typeof entry === 'string')
  return {
    schemaVersion: COSMETICS_SCHEMA,
    ownedIds: asArray(record.ownedIds).filter(grantable),
    equipped,
    favorites: asArray(record.favorites).filter(known),
    favoriteAvatars: avatars(record.favoriteAvatars),
    recentAvatars: avatars(record.recentAvatars).slice(0, 6),
  }
}

export function readInventory(): Inventory {
  return parseInventoryRecord(asRecord(readStored(COSMETICS_KEY)))
}

export function saveInventory(inventory: Inventory): boolean {
  return writeStored(COSMETICS_KEY, {
    schemaVersion: COSMETICS_SCHEMA,
    ownedIds: inventory.ownedIds.slice(),
    equipped: { ...inventory.equipped },
    favorites: inventory.favorites.slice(),
    favoriteAvatars: inventory.favoriteAvatars.slice(),
    recentAvatars: inventory.recentAvatars.slice(0, 6),
  })
}

export interface EquipResult {
  readonly inventory: Inventory
  readonly ok: boolean
  readonly reason: 'equipped' | 'unknown' | 'locked' | 'future'
}

/**
 * Equips an item when it is really available. Returns the reason, so the screen
 * can say "six cases to go" rather than silently ignoring the tap.
 */
export function equipItem(inventory: Inventory, id: string, matches: number): EquipResult {
  const entry = BY_ID.get(id)
  if (entry === undefined) return { inventory, ok: false, reason: 'unknown' }
  const state = unlockState(entry, inventory, matches)
  if (state === 'future') return { inventory, ok: false, reason: 'future' }
  if (state === 'locked') return { inventory, ok: false, reason: 'locked' }
  const next: Inventory = {
    ...inventory,
    equipped: { ...inventory.equipped, [entry.category]: entry.id },
  }
  saveInventory(next)
  return { inventory: next, ok: true, reason: 'equipped' }
}

export function unequipItem(inventory: Inventory, category: CosmeticCategory): Inventory {
  const equipped = { ...inventory.equipped }
  delete equipped[category]
  const next: Inventory = { ...inventory, equipped }
  saveInventory(next)
  return next
}

export function toggleFavorite(inventory: Inventory, id: string): Inventory {
  const favorites = inventory.favorites.includes(id)
    ? inventory.favorites.filter((entry) => entry !== id)
    : [...inventory.favorites, id]
  const next: Inventory = { ...inventory, favorites }
  saveInventory(next)
  return next
}

/** Remembers the faces a player actually wears, newest first. */
export function rememberAvatar(inventory: Inventory, avatarId: string): Inventory {
  const recentAvatars = [avatarId, ...inventory.recentAvatars.filter((id) => id !== avatarId)].slice(0, 6)
  const next: Inventory = { ...inventory, recentAvatars }
  saveInventory(next)
  return next
}

export function toggleFavoriteAvatar(inventory: Inventory, avatarId: string): Inventory {
  const favoriteAvatars = inventory.favoriteAvatars.includes(avatarId)
    ? inventory.favoriteAvatars.filter((id) => id !== avatarId)
    : [...inventory.favoriteAvatars, avatarId]
  const next: Inventory = { ...inventory, favoriteAvatars }
  saveInventory(next)
  return next
}

/** Back to the defaults, keeping what the player owns. */
export function resetEquipped(inventory: Inventory): Inventory {
  const next: Inventory = { ...inventory, equipped: {} }
  saveInventory(next)
  return next
}

/** The full reset — used only by "erase local data", which asks first. */
export function clearInventory(): void {
  removeStored(COSMETICS_KEY)
}

/** The reaction glyphs for the equipped set, for the chat composer. */
export function reactionGlyphs(inventory: Inventory): readonly string[] {
  const id = equippedAsset('emoji-set', inventory)
  return REACTION_SETS[id] ?? REACTION_SETS['emoji-classic'] ?? []
}

/**
 * The glyphs the layered portrait draws. A hat is a hat: these are native emoji,
 * not bundled art, because four faces of layered SVG would cost more bytes than
 * the whole stylesheet and would need a licence review each. When the emoji font
 * on a device disagrees, the badge still sits in the right corner and the
 * accessible name still says what it is.
 */
export const ATTACHMENT_GLYPHS: Readonly<Record<string, string>> = {
  'hw-deerstalker': '🎩',
  'hw-fedora': '👒',
  'hw-veil': '🧣',
  'hw-crown': '👑',
  'acc-monocle': '🔍',
  'acc-quill': '🪶',
  'acc-lens': '🔎',
  'acc-seal': '🏵️',
}

export const EMBLEM_GLYPHS: Readonly<Record<string, string>> = {
  'emblem-key': '🗝️',
  'emblem-raven': '🪶',
  'emblem-seal': '🏵️',
}
