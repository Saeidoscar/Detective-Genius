import { Face } from '../components/Society'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  equipItem,
  toggleFavoriteAvatar,
  unequipItem,
  type Inventory,
} from '../../state/cosmetics'
import {
  AVATARS, PORTRAITS,
  avatarCategory,
  type AvatarCategory,
  type Profile,
} from '../../state/profile'
import { CosmeticPicker } from './CosmeticPicker'
import { IdentityCard } from './IdentityCard'

const CATEGORIES: readonly AvatarCategory[] = [
  'detectives',
  'shahnameh',
]

/**
 * The avatar studio: a tray of portraits, with a search box, the five
 * faces you used last, the ones you starred, and two optional layers on top.
 *
 * It is a **draft** editor on purpose. Nothing changes until "wear this" is
 * pressed, because a portrait is an identity and tapping through a catalogue
 * should not rewrite who you were. Cancel puts the draft back; the layers are
 * applied through the inventory, which is the only thing that decides what may
 * be worn.
 *
 * Legacy IDs remain readable, but only illustrated portraits can be chosen.
 */
export function AvatarStudio({
  profile,
  inventory,
  matches,
  onChangeInventory,
  onApply,
  onClose,
}: {
  profile: Profile
  inventory: Inventory
  matches: number
  onChangeInventory: (inventory: Inventory) => void
  onApply: (avatarId: string) => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const [draftAvatar, setDraftAvatar] = useState(profile.avatarId)
  const [category, setCategory] = useState<AvatarCategory | 'all'>('all')
  const [query, setQuery] = useState('')
  const [showFavorites, setShowFavorites] = useState(false)
  const [layerTab, setLayerTab] = useState<'faces' | 'headwear' | 'accessory'>('faces')

  const draftProfile = useMemo<Profile>(() => ({ ...profile, avatarId: draftAvatar }), [profile, draftAvatar])

  const faces = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    return AVATARS.filter((avatar) => {
      if (!PORTRAITS.includes(avatar.id)) return false
      if (category !== 'all' && avatar.category !== category) return false
      if (showFavorites && !inventory.favoriteAvatars.includes(avatar.id)) return false
      if (needle === '') return true
      const name = t(`avatar_name_${avatar.id}`).toLocaleLowerCase()
      return name.includes(needle) || avatar.id.includes(needle) || avatarCategory(avatar.id).includes(needle)
    })
  }, [category, query, showFavorites, inventory.favoriteAvatars, t])

  const recent = inventory.recentAvatars.filter(id=>PORTRAITS.includes(id))
    .map((id) => AVATARS.find((avatar) => avatar.id === id))
    .filter((avatar): avatar is (typeof AVATARS)[number] => avatar !== undefined)

  const wearLayer = (id: string): void => {
    const result = equipItem(inventory, id, matches)
    if (result.ok) onChangeInventory(result.inventory)
  }

  /**
   * Starring a face is a bookmark, not a choice: it never changes the draft and
   * never equips anything, which is why it is a second control on the tile
   * rather than a long-press. The filter above reads exactly this list.
   */
  const star = (avatarId: string): void => {
    onChangeInventory(toggleFavoriteAvatar(inventory, avatarId))
  }

  const removeLayer = (kind: 'avatar-headwear' | 'avatar-accessory'): void => {
    onChangeInventory(unequipItem(inventory, kind))
  }

  return (
    <section className="dg-panel dg-studio" aria-labelledby="studio-heading">
      <div className="dg-row">
        <h2 className="dg-heading" id="studio-heading">
          {t('studio_title')}
        </h2>
        <div className="dg-spacer" />
        <button type="button" className="dg-btn dg-btn--ghost" onClick={onClose}>
          {t('btn_close')}
        </button>
      </div>

      <IdentityCard profile={draftProfile} inventory={inventory} matches={matches} variant="compact" />

      <div className="dg-row" role="tablist" aria-label={t('studio_tabs_label')}>
        {(['faces', 'headwear', 'accessory'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={layerTab === tab}
            className={layerTab === tab ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
            onClick={() => setLayerTab(tab)}
          >
            {t(`studio_tab_${tab}`)}
          </button>
        ))}
      </div>

      {layerTab === 'faces' ? (
        <>
          <label className="dg-field-label" htmlFor="avatar-search">
            {t('studio_search_label')}
            <input
              id="avatar-search"
              type="search"
              className="dg-input"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('studio_search_placeholder')}
            />
          </label>

          <div className="dg-row">
            <button
              type="button"
              className={category === 'all' ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
              aria-pressed={category === 'all'}
              onClick={() => setCategory('all')}
            >
              {t('studio_category_all')}
            </button>
            {CATEGORIES.map((entry) => (
              <button
                key={entry}
                type="button"
                className={category === entry ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
                aria-pressed={category === entry}
                onClick={() => setCategory(entry)}
              >
                {t(`avatar_category_${entry}`)}
              </button>
            ))}
            <button
              type="button"
              className={showFavorites ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
              aria-pressed={showFavorites}
              onClick={() => setShowFavorites((value) => !value)}
            >
              {t('studio_favorites_only')}
            </button>
          </div>

          {recent.length > 0 ? (
            <>
              <p className="dg-eyebrow">{t('studio_recent')}</p>
              <ul className="dg-avatars dg-avatars--recent">
                {recent.map((avatar) => (
                  <li key={`recent-${avatar.id}`}>
                    <button
                      type="button"
                      className={`dg-avatar${draftAvatar === avatar.id ? ' dg-avatar--selected' : ''}`}
                      aria-pressed={draftAvatar === avatar.id}
                      onClick={() => setDraftAvatar(avatar.id)}
                    >
                      <Face id={avatar.id}/>
                      <span className="dg-avatar__name">{t(`avatar_name_${avatar.id}`)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}

          <ul className="dg-avatars" aria-label={t('avatar_tray_label')}>
            {faces.map((avatar) => {
              const selected = draftAvatar === avatar.id
              const starred = inventory.favoriteAvatars.includes(avatar.id)
              return (
                <li key={avatar.id} className="dg-avatar-cell">
                  <button
                    type="button"
                    className={`dg-avatar${selected ? ' dg-avatar--selected' : ''}`}
                    aria-pressed={selected}
                    onClick={() => setDraftAvatar(avatar.id)}
                  >
                    <Face id={avatar.id}/>
                    <span className="dg-avatar__name">{t(`avatar_name_${avatar.id}`)}</span>
                  </button>
                  <button
                    type="button"
                    className={starred ? 'dg-avatar__star dg-avatar__star--on' : 'dg-avatar__star'}
                    aria-pressed={starred}
                    aria-label={t(starred ? 'studio_unstar_item' : 'studio_star_item', {
                      name: t(`avatar_name_${avatar.id}`),
                    })}
                    onClick={() => star(avatar.id)}
                  >
                    <span aria-hidden="true">{starred ? '★' : '☆'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {!query && !showFavorites && category==='all' && <section className="sealed-portraits">
            <h3>{i18n.language==='fa'?'پرونده‌های قفل‌شده':'Locked portraits'}</h3>
            {['Sherlock Holmes|شرلوک هولمز','Dr John Watson|دکتر جان واتسون','Hercule Poirot|هرکول پوآرو','Leo Park|لئو پارک','Silas Reed|سایلاس رید'].map((pair,i)=>
              <button disabled key={pair}><span aria-hidden="true">{['SH','JW','HP','LP','SR'][i]}</span>{pair.split('|')[i18n.language==='fa'?1:0]}</button>)}
          </section>}
          {faces.length === 0 ? <p className="dg-muted">{t('studio_no_matches')}</p> : null}
        </>
      ) : (
        <>
          <p className="dg-muted">{t('studio_layers_note')}</p>
          <button
            type="button"
            className="dg-btn dg-btn--ghost"
            onClick={() => removeLayer(layerTab === 'headwear' ? 'avatar-headwear' : 'avatar-accessory')}
          >
            {t('studio_wear_none')}
          </button>
          <CosmeticPicker
            category={layerTab === 'headwear' ? 'avatar-headwear' : 'avatar-accessory'}
            inventory={inventory}
            matches={matches}
            onEquip={wearLayer}
            preview="glyphs"
          />
        </>
      )}

      <div className="dg-row">
        <button
          type="button"
          className="dg-btn dg-btn--gold"
          onClick={() => {
            onApply(draftAvatar)
            onClose()
          }}
        >
          {t('studio_wear_this')}
        </button>
        <button type="button" className="dg-btn dg-btn--ghost" onClick={onClose}>
          {t('btn_cancel')}
        </button>
      </div>
    </section>
  )
}
