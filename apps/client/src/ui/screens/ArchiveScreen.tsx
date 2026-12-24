import { useTranslation } from 'react-i18next'
import { useSession } from '../../state/session'
import { QuestionSetEditor } from '../components/QuestionSetEditor'
import { useProfile } from '../useDossier'

/**
 * The question archive screen.
 *
 * A thin shell on purpose: the editor is a component, and this screen exists so
 * the archive has an address a player can return to and the back button has
 * somewhere to go. Nothing is stored here — the sets live in the profile, which
 * is the one record the authoring screen reads.
 */
export function ArchiveScreen() {
  const { t } = useTranslation()
  const goTo = useSession((state) => state.goTo)
  const profile = useProfile()

  return (
    <main className="dg-screen">
      <header className="dg-row">
        <button type="button" className="dg-btn dg-btn--ghost" onClick={() => goTo('profile')}>
          {t('btn_back')}
        </button>
        <h1 className="dg-heading">{t('qset_screen_title')}</h1>
      </header>

      <QuestionSetEditor
        profile={profile.value}
        onChange={(next) => {
          profile.set(next)
        }}
      />
    </main>
  )
}
