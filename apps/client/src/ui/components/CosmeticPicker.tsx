import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  casesRemaining,
  cosmeticsIn,
  equippedItem,
  REACTION_SETS,
  toggleFavorite,
  unlockState,
  type CosmeticCategory,
  type Inventory,
} from '../../state/cosmetics'

/**
 * One grid, every catalog.
 *
 * Frames, backdrops, titles, reaction sets, wallpapers, envelopes, letter paper,
 * signature hands and emblems are all "a list of things you may wear" — so they
 * are one component with one set of states rather than nine near-copies that
 * drift. The differences live in `data-*` attributes the stylesheet reads, which
 * is also what keeps the payload flat: no image sheets, one CSS block.
 *
 * The state labels are the honest part. `Locked` always states the number of
 * finished cases still needed, and `future store` says the item is not obtainable
 * in this build — it is not a tap that silently does nothing, and it is not a
 * price tag for a store that does not exist.
 */
export function CosmeticPicker({
  category,
  inventory,
  matches,
  onEquip,
  onChangeInventory,
  preview = 'swatch',
}: {
  category: CosmeticCategory
  inventory: Inventory
  matches: number
  onEquip: (id: string) => void
  /** Needed to reflect a star immediately; the star itself persists on its own. */
  onChangeInventory?: (inventory: Inventory) => void
  /** How the swatch is drawn: a colour field, a glyph row, or a paper line. */
  preview?: 'swatch' | 'glyphs' | 'paper'
}) {
  const { t } = useTranslation()
  const [starredOnly, setStarredOnly] = useState(false)
  const all = cosmeticsIn(category)
  const items = starredOnly ? all.filter((entry) => inventory.favorites.includes(entry.id)) : all
  const active = equippedItem(category, inventory)?.id

  const star = (id: string): void => {
    onChangeInventory?.(toggleFavorite(inventory, id))
  }

  return (
    <>
      <div className="dg-row">
        <button
          type="button"
          className={starredOnly ? 'dg-btn dg-btn--compact dg-btn--gold' : 'dg-btn dg-btn--compact dg-btn--ghost'}
          aria-pressed={starredOnly}
          onClick={() => setStarredOnly((value) => !value)}
        >
          {t('studio_favorites_only')}
        </button>
        {starredOnly && items.length === 0 ? <span className="dg-muted">{t('studio_no_favorites')}</span> : null}
      </div>
      <ul className="dg-cosmetics" data-category={category}>
      {items.map((entry) => {
        const state = unlockState(entry, inventory, matches)
        const equipped = active === entry.id
        const remaining = casesRemaining(entry, matches)
        const label =
          state === 'future'
            ? t('studio_future_store')
            : state === 'locked'
              ? t('studio_locked_cases', { value: remaining })
              : equipped
                ? t('studio_equipped')
                : t('studio_tap_to_equip')

        return (
          <li key={entry.id} className="dg-cosmetic-cell">
            <button
              type="button"
              className={`dg-cosmetic${equipped ? ' dg-cosmetic--equipped' : ''}${
                state === 'owned' ? '' : ' dg-cosmetic--locked'
              }`}
              aria-pressed={equipped}
              aria-disabled={state !== 'owned'}
              disabled={state !== 'owned'}
              data-cosmetic={entry.assetId}
              onClick={() => onEquip(entry.id)}
            >
              <span className="dg-cosmetic__swatch" aria-hidden="true">
                {preview === 'glyphs' ? (
                  <span className="dg-cosmetic__glyphs">
                    {(REACTION_SETS[entry.id] ?? []).join(' ')}
                  </span>
                ) : preview === 'paper' ? (
                  <span className="dg-cosmetic__paper" data-paper={entry.assetId} />
                ) : (
                  <span
                    className="dg-cosmetic__field"
                    data-frame={category === 'frame' ? entry.assetId : undefined}
                    data-backdrop={category === 'background' ? entry.assetId : undefined}
                    data-wallpaper={category === 'chat-wallpaper' ? entry.assetId : undefined}
                    data-envelope={category === 'envelope' ? entry.assetId : undefined}
                    data-signature={category === 'signature-style' ? entry.assetId : undefined}
                  />
                )}
              </span>
              <span className="dg-cosmetic__name">{t(entry.nameKey)}</span>
              {entry.descriptionKey === undefined ? null : (
                <span className="dg-cosmetic__desc">{t(entry.descriptionKey)}</span>
              )}
              <span className="dg-cosmetic__state">{label}</span>
              <span className={`dg-tag dg-tag--rarity dg-tag--${entry.rarity}`}>
                {t(`cosmetic_rarity_${entry.rarity}`)}
              </span>
            </button>
            <button
              type="button"
              className={
                inventory.favorites.includes(entry.id)
                  ? 'dg-cosmetic__star dg-cosmetic__star--on'
                  : 'dg-cosmetic__star'
              }
              aria-pressed={inventory.favorites.includes(entry.id)}
              aria-label={t(
                inventory.favorites.includes(entry.id) ? 'studio_unstar_item' : 'studio_star_item',
                { name: t(entry.nameKey) },
              )}
              onClick={() => star(entry.id)}
            >
              <span aria-hidden="true">{inventory.favorites.includes(entry.id) ? '★' : '☆'}</span>
            </button>
          </li>
        )
      })}
      </ul>
    </>
  )
}
