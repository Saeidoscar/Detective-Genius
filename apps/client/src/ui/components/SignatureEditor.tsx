import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import {
  EMBLEM_GLYPHS,
  equipItem,
  equippedItem,
  type Inventory,
} from '../../state/cosmetics'
import { SIGNATURE_MAX_LENGTH, type Profile } from '../../state/profile'
import { CosmeticPicker } from './CosmeticPicker'
import { cue } from '../feedback'

/**
 * A signature for the documents a player *authors*.
 *
 * Detective Genius is built out of letters — a commission, a verdict, a private
 * note — so a signature is the most detective-thing a player can own. It is a
 * typed line set in one of the four bundled faces, with an optional small emblem:
 * no handwriting upload, because cropping, sanitising and storing an image safely
 * is a different project, and a curated hand is enough to make a first version
 * feel finished.
 *
 * Where it appears is a product rule, not a rendering detail: on the player's own
 * verdict letter and on the private letters they write. It never appears on a
 * document the player did not write, and it can be switched off entirely.
 */
export function SignatureEditor({
  profile,
  inventory,
  matches,
  onChange,
  onChangeInventory,
  onClose,
}: {
  profile: Profile
  inventory: Inventory
  matches: number
  onChange: (next: Profile) => void
  onChangeInventory: (next: Inventory) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const language = useLanguage()
  const style = equippedItem('signature-style', inventory)?.assetId ?? 'sig-calligraphic'
  const emblemId = equippedItem('signature-emblem', inventory)?.id ?? 'emblem-none'
  const emblem = EMBLEM_GLYPHS[emblemId] ?? ''
  const text = profile.signature.text

  const equip = (id: string): void => {
    const result = equipItem(inventory, id, matches)
    if (result.ok) {
      onChangeInventory(result.inventory)
      cue('tap')
    }
  }

  return (
    <section className="dg-panel dg-signature" aria-labelledby="signature-heading">
      <div className="dg-row">
        <h2 className="dg-heading" id="signature-heading">
          {t('signature_title')}
        </h2>
        <div className="dg-spacer" />
        <button type="button" className="dg-btn dg-btn--ghost" onClick={onClose}>
          {t('btn_close')}
        </button>
      </div>

      <p className="dg-muted">{t('signature_intro')}</p>

      <label className="dg-switch" htmlFor="signature-enabled">
        <span>{t('signature_enabled_label')}</span>
        <input
          id="signature-enabled"
          type="checkbox"
          className="dg-switch__input"
          checked={profile.signature.enabled}
          onChange={(event) =>
            onChange({
              ...profile,
              signature: { ...profile.signature, enabled: event.target.checked },
            })
          }
        />
        <span className="dg-switch__track" aria-hidden="true" />
      </label>

      <label className="dg-field-label" htmlFor="signature-text">
        {t('signature_text_label')}
        <input
          id="signature-text"
          className="dg-input"
          value={text}
          maxLength={SIGNATURE_MAX_LENGTH}
          placeholder={t('signature_placeholder')}
          onChange={(event) =>
            onChange({ ...profile, signature: { ...profile.signature, text: event.target.value } })
          }
        />
      </label>
      <p className="dg-counter">
        {
          t('signature_counter', {
            used: formatNumber(text.length, language),
            max: formatNumber(SIGNATURE_MAX_LENGTH, language),
          })
        }
      </p>

      <p className="dg-eyebrow">{t('signature_style_label')}</p>
      <CosmeticPicker
        category="signature-style"
        inventory={inventory}
        matches={matches}
        onEquip={equip}
        onChangeInventory={onChangeInventory}
      />

      <p className="dg-eyebrow">{t('signature_emblem_label')}</p>
      <CosmeticPicker
        category="signature-emblem"
        inventory={inventory}
        matches={matches}
        onEquip={equip}
        preview="glyphs"
      />

      <div className="dg-letter dg-signature__preview" data-signature={style} aria-label={t('signature_preview_label')}>
        <p className="dg-eyebrow">{t('signature_preview_label')}</p>
        <p className="dg-signature__line">
          {text.trim() === '' ? t('signature_empty_preview') : text}
          {emblem === '' ? null : <span className="dg-signature__emblem"> {emblem}</span>}
        </p>
        <p className="dg-muted">
          {profile.signature.enabled ? t('signature_state_on') : t('signature_state_off')}
        </p>
      </div>

      <div className="dg-row">
        <button
          type="button"
          className="dg-btn dg-btn--ghost"
          onClick={() =>
            onChange({ ...profile, signature: { enabled: false, text: '' } })
          }
        >
          {t('signature_clear')}
        </button>
      </div>
    </section>
  )
}
