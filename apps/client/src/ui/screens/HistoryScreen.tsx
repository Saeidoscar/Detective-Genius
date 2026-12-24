import { useTranslation } from 'react-i18next'
import { clearHistory } from '../../state/history'
import { useSession } from '../../state/session'
import { HistoryArchive } from '../components/HistoryArchive'
import { useMatchHistory } from '../useDossier'

/**
 * The detective's record — the archive screen.
 *
 * The component owns the numbers and the list; this screen owns the two things a
 * screen must: an address, and a back path. Clearing goes through the store, so
 * the reload a moment later agrees with what was just deleted.
 */
export function HistoryScreen() {
  const { t } = useTranslation()
  const goTo = useSession((state) => state.goTo)
  const history = useMatchHistory()

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <button type="button" className="dg-btn dg-btn--ghost" onClick={() => goTo('profile')}>
          {t('btn_back')}
        </button>
        <h1 className="dg-heading">{t('archive_screen_title')}</h1>
      </header>

      <HistoryArchive
        records={history.records}
        onChange={(records) => {
          if (records.length === 0) {
            clearHistory()
            history.reload()
            return
          }
          history.reload()
        }}
      />
    </main>
  )
}
