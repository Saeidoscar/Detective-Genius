import { usesReducedMotion } from '../../state/settings'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { equippedItem } from '../../state/cosmetics'
import { statistics } from '../../state/history'
import { profileQuestions, type Profile, type Visibility } from '../../state/profile'
import { useSession } from '../../state/session'
import { cue } from '../feedback'
import { BottomNav } from '../components/BottomNav'
import { IdentityCard } from '../components/IdentityCard'
import { AvatarStudio } from '../components/AvatarStudio'
import { SignatureEditor } from '../components/SignatureEditor'
import { useInventory, useMatchHistory, useProfile } from '../useDossier'

/**
 * The dossier.
 *
 * V1's profile page was identity plus six tiles that opened invented content —
 * "friend request sent" to nobody, a recovery code that was a literal string,
 * stats that were constants. This screen keeps the identity and the question
 * bank, both of which the game actually uses, and replaces the tiles with the
 * things a player genuinely owns: a portrait they chose, a record of cases they
 * finished, questions they wrote, and the atmosphere of their table.
 *
 * The layout is deliberately a **summary**, not an endless wall: one hero card,
 * one line of numbers, the shortcuts a player returns for, and a preview of the
 * question set the next match will use. Everything deeper lives one tap away in
 * the studio, the archive and the record.
 *
 * The five tiles that have no service behind them are still here, still labelled
 * — deleting them would hide a gap the product should keep admitting.
 */
const V1_TILES: readonly { labelKey: string; statusKey: string }[] = [
  { labelKey: 'ui_achievements', statusKey: 'v2_tile_no_service' },
  { labelKey: 'ui_friends_status', statusKey: 'v2_tile_no_service' },
  { labelKey: 'ui_detective_clubs', statusKey: 'v2_tile_no_service' },
  { labelKey: 'ui_trophy_case', statusKey: 'v2_tile_no_service' },
  { labelKey: 'ui_account_backup', statusKey: 'v2_tile_no_service' },
]

const VISIBILITIES: readonly Visibility[] = ['minimal', 'standard', 'full']

export function ProfileScreen() {
  const { t } = useTranslation()
  const language = useLanguage()
  const goTo = useSession((state) => state.goTo)

  const profile = useProfile()
  const inventory = useInventory()
  const history = useMatchHistory()

  const [draft, setDraft] = useState<Profile>(profile.value)
  const [saved, setSaved] = useState<string>('')
  const [previewing, setPreviewing] = useState(false)
  const [studioOpen, setStudioOpen] = useState(false)
  const [signatureOpen, setSignatureOpen] = useState(false)

  useEffect(()=>{
    if(studioOpen) document.getElementById('studio-heading')?.scrollIntoView?.({
      block:'start', behavior:usesReducedMotion()?'auto':'smooth'
    })
  },[studioOpen])
  const stats = statistics(history.records)
  const titleId = equippedItem('title', inventory.value)?.nameKey
  const questions = profileQuestions(profile.value)
  const equippedNames: readonly { labelKey: string; value: string }[] = [
    { labelKey: 'dossier_effects_frame', value: t(equippedItem('frame', inventory.value)?.nameKey ?? '') },
    { labelKey: 'dossier_effects_backdrop', value: t(equippedItem('background', inventory.value)?.nameKey ?? '') },
    { labelKey: 'dossier_effects_wallpaper', value: t(equippedItem('chat-wallpaper', inventory.value)?.nameKey ?? '') },
    { labelKey: 'dossier_effects_envelope', value: t(equippedItem('envelope', inventory.value)?.nameKey ?? '') },
  ]

  const save = (): void => {
    const ok = profile.set(draft)
    setSaved(ok ? t('v2_profile_saved') : t('storage_failed'))
    cue(ok ? 'success' : 'error')
    setTimeout(() => setSaved(''), 2500)
  }

  const applyAvatar = (avatarId: string): void => {
    const next: Profile = { ...draft, avatarId }
    setDraft(next)
    profile.set(next)
    inventory.set({ ...inventory.value, recentAvatars: [avatarId, ...inventory.value.recentAvatars.filter((id) => id !== avatarId)].slice(0, 6) })
    setSaved(t('v2_profile_saved'))
    cue('success')
    setTimeout(() => setSaved(''), 2500)
  }

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h1 className="dg-heading">{t('dossier_title')}</h1>
        <div className="dg-spacer" />
        <button
          type="button"
          className={previewing ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
          aria-pressed={previewing}
          onClick={() => setPreviewing((value) => !value)}
        >
          {previewing ? t('dossier_preview_hide') : t('dossier_preview_show')}
        </button>
      </header>

      <IdentityCard
        profile={draft}
        inventory={inventory.value}
        matches={stats.games}
        preview={previewing}
      />

      {previewing ? (
        <p className="dg-muted">{t('dossier_preview_explain')}</p>
      ) : (
        <section className="dg-panel" aria-labelledby="dossier-identity-heading">
          <h2 className="dg-heading" id="dossier-identity-heading">
            {t('dossier_section_identity')}
          </h2>

          <label className="dg-field-label" htmlFor="profile-nickname">
            {t('profile_nickname')}
            <input
              id="profile-nickname"
              className="dg-input"
              value={draft.nickname}
              maxLength={24}
              onChange={(event) => setDraft({ ...draft, nickname: event.target.value })}
            />
          </label>

          <label className="dg-field-label" htmlFor="profile-motto">
            {t('dossier_motto_label')}
            <input
              id="profile-motto"
              className="dg-input"
              value={draft.motto}
              maxLength={60}
              placeholder={t('dossier_motto_placeholder')}
              onChange={(event) => setDraft({ ...draft, motto: event.target.value })}
            />
          </label>

          <p className="dg-eyebrow" id="dossier-visibility-label">
            {t('dossier_visibility_label')}
          </p>
          <div className="dg-row" role="group" aria-labelledby="dossier-visibility-label">
            {VISIBILITIES.map((entry) => (
              <button
                key={entry}
                type="button"
                className={draft.visibility === entry ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
                aria-pressed={draft.visibility === entry}
                onClick={() => setDraft({ ...draft, visibility: entry })}
              >
                {t(`visibility_${entry}`)}
              </button>
            ))}
          </div>
          <p className="dg-muted">{t('dossier_visibility_note')}</p>

          <div className="dg-row">
            <button type="button" className="dg-btn dg-btn--gold" onClick={save}>
              {t('v2_profile_save')}
            </button>
            <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setStudioOpen(true)}>
              {t('dossier_change_avatar')}
            </button>
            <button
              type="button"
              className="dg-btn dg-btn--ghost"
              onClick={() => setSignatureOpen((value) => !value)}
            >
              {t('dossier_signature_edit')}
            </button>
          </div>
          <p className="dg-muted" role="status">
            {saved}
          </p>
        </section>
      )}

      {signatureOpen ? (
        <SignatureEditor
          profile={draft}
          inventory={inventory.value}
          matches={stats.games}
          onChange={(next) => {
            setDraft(next)
            profile.set(next)
          }}
          onChangeInventory={(next) => inventory.set(next)}
          onClose={() => setSignatureOpen(false)}
        />
      ) : null}

      {studioOpen ? (
        <AvatarStudio
          profile={draft}
          inventory={inventory.value}
          matches={stats.games}
          onChangeInventory={(next) => inventory.set(next)}
          onApply={applyAvatar}
          onClose={() => setStudioOpen(false)}
        />
      ) : null}

      <section className="dg-panel" aria-labelledby="dossier-record-heading">
        <div className="dg-row">
          <h2 className="dg-heading" id="dossier-record-heading">
            {t('dossier_section_record')}
          </h2>
          <div className="dg-spacer" />
          <button type="button" className="dg-btn dg-btn--ghost" onClick={() => goTo('history')}>
            {t('dossier_open_history')}
          </button>
        </div>
        <dl className="dg-stats">
          <div>
            <dt>{t('ui_games')}</dt>
            <dd data-testid="profile-games">{formatNumber(stats.games, language)}</dd>
          </div>
          <div>
            <dt>{t('ui_wins')}</dt>
            <dd data-testid="profile-wins">{formatNumber(stats.wins, language)}</dd>
          </div>
          <div>
            <dt>{t('ui_win_rate')}</dt>
            <dd data-testid="profile-win-rate">{formatNumber(stats.winRate, language)}%</dd>
          </div>
          <div>
            <dt>{t('archive_streak_now')}</dt>
            <dd>{formatNumber(stats.currentStreak, language)}</dd>
          </div>
        </dl>
        {stats.games === 0 ? <p className="dg-muted">{t('v2_profile_no_matches')}</p> : null}
        {titleId === undefined ? null : <p className="dg-muted">{t('dossier_title_earned', { title: t(titleId) })}</p>}
      </section>

      <section className="dg-panel" aria-labelledby="dossier-look-heading">
        <div className="dg-row">
          <h2 className="dg-heading" id="dossier-look-heading">
            {t('dossier_section_look')}
          </h2>
          <div className="dg-spacer" />
          <button type="button" className="dg-btn dg-btn--ghost" onClick={() => goTo('studio')}>
            {t('dossier_open_studio')}
          </button>
        </div>
        <ul className="dg-list">
          {equippedNames.map((entry) => (
            <li key={entry.labelKey} className="dg-row">
              <span className="dg-muted">{t(entry.labelKey)}</span>
              <span className="dg-spacer" />
              <span className="dg-tag dg-tag--gold">{entry.value}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="dg-panel" aria-labelledby="dossier-questions-heading">
        <div className="dg-row">
          <h2 className="dg-heading" id="dossier-questions-heading">
            {t('dossier_section_questions')}
          </h2>
          <div className="dg-spacer" />
          <button type="button" className="dg-btn dg-btn--ghost" onClick={() => goTo('archive')}>
            {t('dossier_open_archive')}
          </button>
        </div>
        <p className="dg-muted">{t('dossier_questions_hint')}</p>
        <ol className="dg-qset-preview">
          {questions.map((question, index) => (
            <li key={index} className={question.trim() === '' ? 'dg-muted' : ''}>
              {question.trim() === '' ? t('qset_empty_slot') : question}
            </li>
          ))}
        </ol>
      </section>

      <section className="dg-panel" aria-labelledby="dossier-data-heading">
        <div className="dg-row">
          <h2 className="dg-heading" id="dossier-data-heading">
            {t('dossier_section_data')}
          </h2>
          <div className="dg-spacer" />
          <button type="button" className="dg-btn dg-btn--ghost" onClick={() => goTo('settings')}>
            {t('dossier_open_settings')}
          </button>
        </div>
        <p className="dg-muted">{t('dossier_data_note')}</p>
      </section>

      <section aria-labelledby="profile-more">
        <h2 className="dg-heading" id="profile-more">
          {t('ui_account_and_case_sections')}
        </h2>
        <ul className="dg-list">
          {V1_TILES.map((tile) => (
            <li key={tile.labelKey} className="dg-row">
              <span>{t(tile.labelKey)}</span>
              <span className="dg-tag">{t(tile.statusKey)}</span>
            </li>
          ))}
        </ul>
      </section>

      <BottomNav />
    </main>
  )
}
