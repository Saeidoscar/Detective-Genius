/**
 * The three stores a dossier screen reads, as React state.
 *
 * Every screen here needs the same three things — who you are, what you wear,
 * what you have played — and every one of them writes back through the module
 * that owns the shape. These hooks are deliberately thin: they hold the current
 * value, they persist through the owner, and they report whether the write
 * succeeded, because a receipt for a save that failed is worse than no receipt.
 */

import { useCallback, useState } from 'react'
import {
  equippedItem,
  readInventory,
  saveInventory,
  type CosmeticCategory,
  type Inventory,
} from '../state/cosmetics'
import { readHistory, type MatchRecord } from '../state/history'
import { readProfile, saveProfile, type Profile } from '../state/profile'

export interface Writable<T> {
  readonly value: T
  readonly set: (next: T) => boolean
  readonly reload: () => void
}

export function useProfile(): Writable<Profile> {
  const [value, setValue] = useState<Profile>(() => readProfile())
  const set = useCallback((next: Profile) => {
    const ok = saveProfile(next)
    setValue(next)
    return ok
  }, [])
  const reload = useCallback(() => setValue(readProfile()), [])
  return { value, set, reload }
}

export function useInventory(): Writable<Inventory> {
  const [value, setValue] = useState<Inventory>(() => readInventory())
  const set = useCallback((next: Inventory) => {
    const ok = saveInventory(next)
    setValue(next)
    return ok
  }, [])
  const reload = useCallback(() => setValue(readInventory()), [])
  return { value, set, reload }
}

export function useMatchHistory(): {
  readonly records: readonly MatchRecord[]
  readonly reload: () => void
} {
  const [records, setRecords] = useState<readonly MatchRecord[]>(() => readHistory())
  const reload = useCallback(() => setRecords(readHistory()), [])
  return { records, reload }
}

/** The CSS asset id for a category, e.g. `frame-brass` or `wall-rain`. */
export function useEquippedAsset(inventory: Inventory, category: CosmeticCategory): string {
  return equippedItem(category, inventory)?.assetId ?? ''
}
