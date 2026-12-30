import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { leaveLocalGame } from '../../state/localGame'
import { readSettings } from '../../state/settings'
import { useSession } from '../../state/session'
import { BottomNav } from '../components/BottomNav'

import { ArtIcon, useCopy } from '../components/Society'
import { Office as Tour } from '../components/Office'

export function HomeScreen() {
  const l = useCopy()
  const [tour, showTour] = useState(false)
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
  }, [])

  if (tour) return <Tour exit={() => showTour(false)} />
  return (
    <main className="dg-screen foyer">
      <header className="society-title">
        <p>{l('Elite Detective Society','انجمن کارآگاهان برگزیده')}</p>
        <h1>{t('app_brand')}</h1>
      </header>
      <section className="admission" aria-label={t('v2_modes_heading')}>
        <ul className="mode-list">
        <li><h2 className="dg-visually-hidden">{t('mode_multiplayer_title')}</h2>
        <button className="ticket" onClick={goOnline}><ArtIcon name="files"/>{t('home_mode_online_cta')}</button>
        </li>
        <li><h2 className="dg-visually-hidden">{t('mode_local_title')}</h2>
        <p className="dg-visually-hidden">{t('v2_mode_local_desc')}</p>
        <button className="ticket dark" onClick={startLocal}><ArtIcon name="profile"/>{t('v2_mode_local_cta')}</button>
        </li>
        </ul>
        <button className="tour" onClick={()=>showTour(true)}><ArtIcon name="eye"/>{l('Explore office','بازدید از دفتر')}</button>
        {hints && <details className="how"><summary>{t('home_how_to_play')}</summary>
          <p>{t('home_mode_online_body')}</p>

        </details>}
        <div className="upcoming"><h2>{t('mode_campaign_title')}</h2> · <span>{t('v2_mode_campaign_status')}</span></div>
      </section>
      <BottomNav />
    </main>
  )
}
