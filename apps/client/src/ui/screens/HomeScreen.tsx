import { readProfile, saveProfile } from '../../state/profile'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { leaveLocalGame } from '../../state/localGame'
import { readSettings } from '../../state/settings'
import { useSession } from '../../state/session'
import { BottomNav } from '../components/BottomNav'

export function HomeScreen() {
  const { t } = useTranslation()
  const startLocal = useSession((s) => s.startLocal)
  const goOnline = useSession((s) => s.goOnline)
  // Read once per mount, the way the rest of the hub reads its stores: coming
  // back from settings is a fresh mount, so the switch takes effect with no
  // subscription and no second source of truth.
  const [hints] = useState(() => readSettings().showTutorialHints)

  // Reaching the hub ends a case played on this device. Doing it here rather
  // than in the store keeps the store free of transport imports.
  useEffect(() => {
    leaveLocalGame()
    const profile = readProfile()
    if (!profile.nickname.trim()) {
      const suffix = crypto.getRandomValues(new Uint32Array(1))[0]! % 1000000
      saveProfile({ ...profile, nickname: 'Jack-' + String(suffix).padStart(6, '0') })
    }
  }, [])

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <h1 className="dg-brand">
          <img className="dg-logo" src="logo-192.png" alt="" aria-hidden="true" />
          {t('app_brand')}
        </h1>
        <div className="dg-spacer" />
      </header>
      <hr className="dg-rule" />

      {hints ? <p className="dg-muted">{t('home_how_to_play')}</p> : null}

      <section aria-labelledby="modes-heading">
        <h2 className="dg-heading" id="modes-heading">
          {t('v2_modes_heading')}
        </h2>
        <ul className="dg-list">
          <li className="dg-panel">
            <h3 className="dg-heading">{t('mode_multiplayer_title')}</h3>
            <p className="dg-muted">{t('home_mode_online_body')}</p>
            <button type="button" className="dg-btn dg-btn--gold" onClick={goOnline}>
              {t('home_mode_online_cta')}
            </button>
          </li>
          <li className="dg-panel">
            <h3 className="dg-heading">{t('mode_local_title')}</h3>
            <p className="dg-muted">{t('v2_mode_local_desc')}</p>
            {/*
              A full case on this one device: the canonical engine is compiled
              into the app, so this works with no host and no network.
            */}
            <button type="button" className="dg-btn" onClick={startLocal}>
              {t('v2_mode_local_cta')}
            </button>
          </li>
          <li className="dg-panel">
            <h3 className="dg-heading">{t('mode_campaign_title')}</h3>
            <p className="dg-muted">{t('v2_mode_campaign_desc')}</p>
            <span className="dg-tag">{t('v2_mode_campaign_status')}</span>
          </li>
        </ul>
      </section>

      <BottomNav />
    </main>
  )
}
