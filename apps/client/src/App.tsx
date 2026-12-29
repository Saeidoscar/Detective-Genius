import { Suspense, lazy, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from './state/session'
import { ConnectionBanner } from './ui/components/ConnectionBanner'
import { ErrorBoundary } from './ui/components/ErrorBoundary'
import { HandoverCover } from './ui/components/LocalTurn'
import { OfflineBanner } from './ui/components/OfflineBanner'
import { AnsweringScreen } from './ui/screens/AnsweringScreen'
import { FinishedScreen } from './ui/screens/FinishedScreen'
import { HomeScreen } from './ui/screens/HomeScreen'
import { InvestigationScreen } from './ui/screens/InvestigationScreen'
import { LocalScreen } from './ui/screens/LocalScreen'
import { LobbyScreen } from './ui/screens/LobbyScreen'
import { OnboardingScreen } from './ui/screens/OnboardingScreen'
import { QuestionsScreen } from './ui/screens/QuestionsScreen'
import { TableScreen } from './ui/screens/TableScreen'

/**
 * The five hub screens are split out of the launch bundle.
 *
 * A case starts on the home screen and a match never opens the dossier, so a
 * player who tapped "play" should not wait for the cosmetic catalog and the
 * archive to parse first. They are destinations — reached by a tap, not by a
 * launch — so they load on the tap. `Suspense` holds the frame while a chunk
 * arrives; the sweep of the whole app after a build proves nothing eagerly
 * imports them back.
 */
const loadProfile = () => import('./ui/screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
/**
 * The online door is deferred like the hub screens, and for the same reason: it carries a
 * transport (HTTP + socket client), and a player who is opening a pass-the-phone case should not
 * pay for the online code's parse before the home screen paints. The launch budget is 150 KB gz and
 * `check-budget.mjs` failed at 154.3 KB when this was a static import — the budget is the honest
 * measurement, not an opinion.
 */
const loadOnline = () => import('./ui/screens/OnlineScreen').then((m) => ({ default: m.OnlineScreen }))
const loadStudio = () => import('./ui/screens/StudioScreen').then((m) => ({ default: m.StudioScreen }))
const loadArchive = () => import('./ui/screens/ArchiveScreen').then((m) => ({ default: m.ArchiveScreen }))
const loadHistory = () => import('./ui/screens/HistoryScreen').then((m) => ({ default: m.HistoryScreen }))
const loadSettings = () => import('./ui/screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))

const ProfileScreen = lazy(loadProfile)
const StudioScreen = lazy(loadStudio)
const ArchiveScreen = lazy(loadArchive)
const HistoryScreen = lazy(loadHistory)
const SettingsScreen = lazy(loadSettings)
const OnlineScreen = lazy(loadOnline)

export function App() {
  const screen = useSession((s) => s.screen)
  useEffect(() => {
    if (screen === 'home' && /^#room=[A-Z0-9]{6}$/.test(location.hash)) useSession.getState().goOnline()
  }, [screen])
  const local = useSession((s) => s.local)
  /**
   * A pass-the-phone hand-over replaces the screen instead of covering it: the
   * board of the detective who just acted must not be behind a translucent
   * sheet while the phone is being passed across the table.
   */
  const handingOver = local !== null && local.awaitingHandover
  const shown = handingOver ? 'handover' : screen

  return (
    <>
      {/* Outside the boundary on purpose: connectivity and link health must stay
          visible even when a screen has crashed. */}
      <OfflineBanner />
      <ConnectionBanner />
      <ErrorBoundary resetKey={shown}>
        {handingOver ? <HandoverCover /> : null}
        {!handingOver && screen === 'onboarding' ? <OnboardingScreen /> : null}
        {!handingOver && screen === 'home' ? <HomeScreen /> : null}
        <Suspense fallback={<ChunkFallback />}>
          {!handingOver && screen === 'online' ? <OnlineScreen /> : null}
          {!handingOver && screen === 'profile' ? <ProfileScreen /> : null}
          {!handingOver && screen === 'settings' ? <SettingsScreen /> : null}
          {!handingOver && screen === 'studio' ? <StudioScreen /> : null}
          {!handingOver && screen === 'archive' ? <ArchiveScreen /> : null}
          {!handingOver && screen === 'history' ? <HistoryScreen /> : null}
        </Suspense>
        {!handingOver && screen === 'lobby' ? <LobbyScreen /> : null}
        {!handingOver && screen === 'questions' ? <QuestionsScreen /> : null}
        {!handingOver && screen === 'answering' ? <AnsweringScreen /> : null}
        {!handingOver && screen === 'investigation' ? <InvestigationScreen /> : null}
        {!handingOver && screen === 'table' ? <TableScreen /> : null}
        {!handingOver && screen === 'local' ? <LocalScreen /> : null}
        {!handingOver && screen === 'finished' ? <FinishedScreen /> : null}
      </ErrorBoundary>
    </>
  )
}

/**
 * What the frame says while a hub chunk is on its way. It is deliberately quiet:
 * the chunk is a few kilobytes from the same origin (or from the precache on a
 * phone), so a spinner would be longer-lived than the thing it announces. The
 * live region is there so a screen reader is not left in silence.
 */
function ChunkFallback() {
  const { t } = useTranslation()
  const screen = useSession((s) => s.screen)
  const hub =
    screen === 'online' ||
    screen === 'profile' ||
    screen === 'settings' ||
    screen === 'studio' ||
    screen === 'archive' ||
    screen === 'history'
  if (!hub) return null
  return (
    <main className="dg-screen" aria-busy="true">
      <p role="status" className="dg-muted">
        {t('common_loading')}
      </p>
    </main>
  )
}
