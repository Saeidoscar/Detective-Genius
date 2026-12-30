import { Face } from '../components/Society'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import {
  ATTACHMENT_GLYPHS,
  EMBLEM_GLYPHS,
  equippedAsset,
  equippedItem,
  type Inventory,
} from '../../state/cosmetics'
import { publicIdentity, type Profile } from '../../state/profile'

/**
 * The portrait, framed.
 *
 * One component draws the identity everywhere it appears — the dossier, the
 * studio's live preview, and the "what a room would see" preview — so the frame a
 * player picks is never a thing that only exists on one screen.
 *
 * Layering, in the order the eye reads it: the frame is the border around the
 * medallion (`data-frame`), the background is behind the whole card
 * (`data-backdrop`), then the avatar glyph, then headwear above it and an
 * accessory badge at the corner. All four are catalog ids, never URLs, so an
 * imported file cannot point the card at anything.
 *
 * Privacy is a prop, not a badge: `preview` renders exactly what
 * `publicIdentity()` allows at the player's chosen visibility, and marks the
 * fields it withheld instead of silently dropping them.
 */
export function IdentityCard({
  profile,
  inventory,
  matches,
  variant = 'hero',
  preview = false,
}: {
  profile: Profile
  inventory: Inventory
  matches: number
  variant?: 'hero' | 'compact'
  preview?: boolean
}) {
  const { t } = useTranslation()
  const language = useLanguage()

  const frame = equippedAsset('frame', inventory)
  const background = equippedAsset('background', inventory)
  const titleId = equippedItem('title', inventory)?.id ?? 'title-none'
  const headwear = inventory.equipped['avatar-headwear']
  const accessory = inventory.equipped['avatar-accessory']
  const emblemId = equippedItem('signature-emblem', inventory)?.id ?? 'emblem-none'
  const emblem = EMBLEM_GLYPHS[emblemId] ?? ''

  const titleKey = titleId === 'title-none' ? null : equippedItem('title', inventory)?.nameKey ?? null
  const visible = preview
    ? publicIdentity(profile, titleKey)
    : {
        nickname: profile.nickname,
        avatarId: profile.avatarId,
        titleKey,
        motto: profile.motto.trim() === '' ? null : profile.motto,
      }

  const name = visible.nickname.trim() === '' ? t('dossier_unnamed') : visible.nickname

  return (
    <section
      className={`dg-identity dg-identity--${variant}`}
      data-frame={frame}
      data-backdrop={background}
      aria-label={t('dossier_identity_label')}
    >
      <div className="dg-identity__portrait" data-frame={frame} aria-hidden="true">
        {headwear !== undefined ? (
          <span className="dg-identity__headwear">{ATTACHMENT_GLYPHS[headwear] ?? ''}</span>
        ) : null}
        <span className="dg-identity__glyph">
          {visible.avatarId === null ? '🕵️' : <Face id={visible.avatarId}/>}
        </span>
        {accessory !== undefined ? (
          <span className="dg-identity__accessory">{ATTACHMENT_GLYPHS[accessory] ?? ''}</span>
        ) : null}
      </div>

      <div className="dg-identity__text">
        <p className="dg-eyebrow">{t('dossier_eyebrow')}</p>
        <h2 className="dg-identity__name" data-testid="dossier-name">
          {name}
        </h2>

        {visible.titleKey !== null ? (
          <p className="dg-identity__title">{t(visible.titleKey)}</p>
        ) : null}

        {visible.motto !== null ? (
          <p className="dg-identity__motto">«{visible.motto}»</p>
        ) : null}

        {preview ? (
          <p className="dg-muted dg-identity__note">
            {t('dossier_preview_note', { level: t(`visibility_${profile.visibility}`) })}
          </p>
        ) : (
          <p className="dg-muted dg-identity__note">
            {t('dossier_cases_line', { value: formatNumber(matches, language) })}
          </p>
        )}

        {emblem !== '' && !preview ? (
          <p className="dg-identity__seal" aria-hidden="true">
            {emblem}
          </p>
        ) : null}
      </div>
    </section>
  )
}
