import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { summarise, readHistory } from '../../state/history'
import {
  AVATARS,
  SAVED_QUESTION_COUNT,
  readProfile,
  saveProfile,
  type Profile,
} from '../../state/profile'
import { cue } from '../feedback'
import { BottomNav } from '../components/BottomNav'

/**
 * V1's profile, reduced to the parts that are real.
 *
 * V1's page is identity (call-sign, avatar, a bank of saved questions) plus six
 * tiles — achievements, friends, clubs, trophy case, backup, history — that open
 * modals with invented content: "friend request sent" to nobody, a recovery code
 * that is a literal string, stats that are constants.
 *
 * The identity and the question bank are migrated in full, because they are used
 * by the game: the call-sign is what the host shows, and the bank pre-fills the
 * three questions a player has to write every match. The tiles are not faked. They
 * are listed with their status, so the page tells the truth about itself.
 */
const V1_TILES: readonly { labelKey: string; statusKey: string }[] = [
  { labelKey: 'ui_achievements', statusKey: 'v2_tile_no_service' },
  { labelKey: 'ui_friends_status', statusKey: 'v2_tile_no_service' },
  { labelKey: 'ui_detective_clubs', statusKey: 'v2_tile_no_service' },
  { labelKey: 'ui_trophy_case', statusKey: 'v2_tile_no_service' },
  { labelKey: 'ui_account_backup', statusKey: 'v2_tile_no_service' },
]

export function ProfileScreen() {
  const { t } = useTranslation()
  const language = useLanguage()
  const [profile, setProfile] = useState<Profile>(() => readProfile())
  const [saved, setSaved] = useState(false)
  const history = readHistory()
  const summary = summarise(history)

  const save = (next: Profile): void => {
    setProfile(next)
    saveProfile(next)
    setSaved(true)
    cue('success')
    // The "saved" line is a receipt, not a state: it goes away by itself.
    setTimeout(() => setSaved(false), 2500)
  }

  const setQuestion = (index: number, text: string): void => {
    const questions = [...profile.savedQuestions]
    while (questions.length < SAVED_QUESTION_COUNT) questions.push('')
    questions[index] = text
    setProfile({ ...profile, savedQuestions: questions })
  }

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h1 className="dg-heading">{t('profile_title')}</h1>
      </header>

      <section className="dg-panel" aria-labelledby="profile-identity">
        <h2 className="dg-heading" id="profile-identity">
          {t('profile_nickname')}
        </h2>
        <label className="dg-visually-hidden" htmlFor="profile-nickname">
          {t('profile_nickname')}
        </label>
        <input
          id="profile-nickname"
          className="dg-input"
          value={profile.nickname}
          maxLength={24}
          onChange={(event) => setProfile({ ...profile, nickname: event.target.value })}
        />

        <h2 className="dg-heading">{t('profile_avatar_label')}</h2>
        <ul className="dg-avatars" aria-label={t('avatar_tray_label')}>
          {AVATARS.map((avatar) => {
            const selected = profile.avatarId === avatar.id
            return (
              <li key={avatar.id}>
                <button
                  type="button"
                  className={`dg-avatar${selected ? ' dg-avatar--selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => {
                    setProfile({ ...profile, avatarId: avatar.id })
                    cue('tap')
                  }}
                >
                  <span aria-hidden="true">{avatar.emoji}</span>
                  <span className="dg-avatar__name">{t(`avatar_name_${avatar.id}`)}</span>
                </button>
              </li>
            )
          })}
        </ul>

        <button type="button" className="dg-btn dg-btn--gold" onClick={() => save(profile)}>
          {t('v2_profile_save')}
        </button>
        <p className="dg-muted" role="status">
          {saved ? t('v2_profile_saved') : ''}
        </p>
      </section>

      <section className="dg-panel" aria-labelledby="profile-bank">
        <h2 className="dg-heading" id="profile-bank">
          {t('profile_saved_q_title')}
        </h2>
        <p className="dg-muted">{t('profile_saved_q_subtitle')}</p>
        {Array.from({ length: SAVED_QUESTION_COUNT }, (_, index) => (
          <label className="dg-heading" key={index} htmlFor={`saved-question-${index}`}>
            {t('v2_question_n', { n: index + 1 })}
            <input
              id={`saved-question-${index}`}
              className="dg-input"
              value={profile.savedQuestions[index] ?? ''}
              maxLength={140}
              onChange={(event) => setQuestion(index, event.target.value)}
            />
          </label>
        ))}
        <button type="button" className="dg-btn" onClick={() => save(profile)}>
          {t('v2_profile_save')}
        </button>
      </section>

      <section className="dg-panel" aria-labelledby="profile-stats">
        <h2 className="dg-heading" id="profile-stats">
          {t('ui_detailed_stats')}
        </h2>
        <dl className="dg-stats">
          <div>
            <dt>{t('ui_games')}</dt>
            {/* Counted from matches this device finished, not from a constant. */}
            <dd data-testid="profile-games">{formatNumber(summary.games, language)}</dd>
          </div>
          <div>
            <dt>{t('ui_wins')}</dt>
            <dd data-testid="profile-wins">{formatNumber(summary.wins, language)}</dd>
          </div>
          <div>
            <dt>{t('ui_win_rate')}</dt>
            <dd data-testid="profile-win-rate">
              {formatNumber(summary.winRate, language)}%
            </dd>
          </div>
        </dl>
        {summary.games === 0 ? <p className="dg-muted">{t('v2_profile_no_matches')}</p> : null}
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
