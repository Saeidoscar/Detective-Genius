import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { equipItem } from '../../state/cosmetics'
import { useSession } from '../../state/session'
import { cue } from '../feedback'
import { AvatarStudio } from '../components/AvatarStudio'
import { CosmeticPicker } from '../components/CosmeticPicker'
import { IdentityCard } from '../components/IdentityCard'
import { SignatureEditor } from '../components/SignatureEditor'
import { useInventory, useMatchHistory, useProfile } from '../useDossier'

type Tab = 'avatar' | 'frame' | 'backdrop' | 'letters' | 'talk' | 'signature'

const TABS: readonly { readonly id: Tab; readonly labelKey: string }[] = [
  { id: 'avatar', labelKey: 'studio_tab_avatar' },
  { id: 'frame', labelKey: 'studio_tab_frame' },
  { id: 'backdrop', labelKey: 'studio_tab_backdrop' },
  { id: 'letters', labelKey: 'studio_tab_letters' },
  { id: 'talk', labelKey: 'studio_tab_talk' },
  { id: 'signature', labelKey: 'studio_tab_signature' },
]

/**
 * The customization studio: every catalog a player can wear, in one place.
 *
 * The tab strip is deliberately short and grouped by *where the thing shows up*
 * rather than by catalog name — your portrait, the frame around it, the card
 * behind it, the letters you receive, table talk, your signature. That is how a
 * player thinks about it; the categories are how the code thinks about it, and
 * the mapping between the two lives here.
 *
 * Everything on this screen is a real equip: it is written to the inventory, it
 * survives a relaunch, and the surfaces that render it read the same catalog. No
 * item is offered that the player cannot obtain, and anything reserved for a store
 * that does not exist is labelled as such rather than priced.
 */
export function StudioScreen() {
  const { t } = useTranslation()
  const goTo = useSession((state) => state.goTo)
  const profile = useProfile()
  const inventory = useInventory()
  const history = useMatchHistory()
  const [tab, setTab] = useState<Tab>('avatar')
  const [status, setStatus] = useState('')
  const matches = history.records.length

  const equip = (id: string) => {
    const result = equipItem(inventory.value, id, matches)
    if (result.ok) {
      inventory.set(result.inventory)
      setStatus(t('studio_equipped_receipt', { name: t(`cos_${id}_name`) }))
      cue('tap')
    } else if (result.reason === 'locked') {
      setStatus(t('studio_locked_receipt'))
      cue('error')
    } else if (result.reason === 'future') {
      setStatus(t('studio_future_receipt'))
      cue('error')
    }
  }

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <button type="button" className="dg-btn dg-btn--ghost" onClick={() => goTo('profile')}>
          {t('btn_back')}
        </button>
        <h1 className="dg-heading">{t('studio_screen_title')}</h1>
      </header>

      <IdentityCard
        profile={profile.value}
        inventory={inventory.value}
        matches={matches}
        variant="compact"
      />

      <div className="dg-row" role="tablist" aria-label={t('studio_tabs_label')}>
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            className={tab === entry.id ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
            onClick={() => setTab(entry.id)}
          >
            {t(entry.labelKey)}
          </button>
        ))}
      </div>

      <p className="dg-muted" role="status">
        {status}
      </p>

      {tab === 'avatar' ? (
        <AvatarStudio
          profile={profile.value}
          inventory={inventory.value}
          matches={matches}
          onChangeInventory={(next) => inventory.set(next)}
          onApply={(avatarId) => {
            profile.set({ ...profile.value, avatarId })
            const recent = [avatarId, ...inventory.value.recentAvatars.filter((id) => id !== avatarId)].slice(0, 6)
            inventory.set({ ...inventory.value, recentAvatars: recent })
            setStatus(t('v2_profile_saved'))
          }}
          onClose={() => goTo('profile')}
        />
      ) : null}

      {tab === 'frame' ? (
        <section className="dg-panel" aria-labelledby="studio-frame-heading">
          <h2 className="dg-heading" id="studio-frame-heading">
            {t('studio_frame_title')}
          </h2>
          <p className="dg-muted">{t('studio_frame_intro')}</p>
          <CosmeticPicker
            category="frame"
            inventory={inventory.value}
            matches={matches}
            onEquip={equip}
            onChangeInventory={(next) => inventory.set(next)}
          />
        </section>
      ) : null}

      {tab === 'backdrop' ? (
        <section className="dg-panel" aria-labelledby="studio-backdrop-heading">
          <h2 className="dg-heading" id="studio-backdrop-heading">
            {t('studio_backdrop_title')}
          </h2>
          <p className="dg-muted">{t('studio_backdrop_intro')}</p>
          <CosmeticPicker
            category="background"
            inventory={inventory.value}
            matches={matches}
            onEquip={equip}
            onChangeInventory={(next) => inventory.set(next)}
          />
          <h3 className="dg-heading">{t('studio_title_heading')}</h3>
          <p className="dg-muted">{t('studio_title_intro')}</p>
          <CosmeticPicker
            category="title"
            inventory={inventory.value}
            matches={matches}
            onEquip={equip}
            preview="glyphs"
          />
        </section>
      ) : null}

      {tab === 'letters' ? (
        <section className="dg-panel" aria-labelledby="studio-letters-heading">
          <h2 className="dg-heading" id="studio-letters-heading">
            {t('studio_letters_title')}
          </h2>
          <p className="dg-muted">{t('studio_letters_intro')}</p>
          <h3 className="dg-heading">{t('studio_envelope_heading')}</h3>
          <CosmeticPicker
            category="envelope"
            inventory={inventory.value}
            matches={matches}
            onEquip={equip}
            onChangeInventory={(next) => inventory.set(next)}
          />
          <h3 className="dg-heading">{t('studio_paper_heading')}</h3>
          <CosmeticPicker
            category="letter-paper"
            inventory={inventory.value}
            matches={matches}
            onEquip={equip}
            preview="paper"
          />
        </section>
      ) : null}

      {tab === 'talk' ? (
        <section className="dg-panel" aria-labelledby="studio-talk-heading">
          <h2 className="dg-heading" id="studio-talk-heading">
            {t('studio_talk_title')}
          </h2>
          <p className="dg-muted">{t('studio_talk_intro')}</p>
          <h3 className="dg-heading">{t('studio_wallpaper_heading')}</h3>
          <CosmeticPicker
            category="chat-wallpaper"
            inventory={inventory.value}
            matches={matches}
            onEquip={equip}
            onChangeInventory={(next) => inventory.set(next)}
          />
          <h3 className="dg-heading">{t('studio_reactions_heading')}</h3>
          <p className="dg-muted">{t('studio_reactions_note')}</p>
          <CosmeticPicker
            category="emoji-set"
            inventory={inventory.value}
            matches={matches}
            onEquip={equip}
            preview="glyphs"
          />
        </section>
      ) : null}

      {tab === 'signature' ? (
        <SignatureEditor
          profile={profile.value}
          inventory={inventory.value}
          matches={matches}
          onChange={(next) => profile.set(next)}
          onChangeInventory={(next) => inventory.set(next)}
          onClose={() => goTo('profile')}
        />
      ) : null}

      <p className="dg-muted">{t('studio_inventory_note')}</p>
    </main>
  )
}
