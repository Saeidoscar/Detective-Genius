import { Suspense, lazy, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from './state/session'
import { ConnectionBanner } from './ui/components/ConnectionBanner'
import { ErrorBoundary } from './ui/components/ErrorBoundary'
import { HandoverCover } from './ui/components/LocalTurn'
import { OfflineBanner } from './ui/components/OfflineBanner'
import { ScreenStage } from './ui/components/ScreenStage'
import { TableScreen } from './ui/screens/TableScreen'
import { HomeScreen } from './ui/screens/HomeScreen'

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
/**
 * Setup is the rarest screen in the game: it appears once, on a first launch.
 * Deferring it keeps its two questions and four hand samples out of the launch
 * payload, which is the budget's whole point — a returning player never pays for
 * a screen they will not see again.
 */
const loadSetup = () => import('./ui/screens/SetupScreen').then((m) => ({ default: m.SetupScreen }))
/**
 * The two destination screens that are not on the path to a first case.
 *
 * Seating a pass-the-phone table and the verdict at the end of one are both
 * reached by a decision, not by a launch, so they load on the tap like the hub
 * screens. That is also what keeps the launch payload inside its 152 KB budget
 * while the game grows: the door a new player walks through stays small.
 */
const loadLocal = () => import('./ui/screens/LocalScreen').then((m) => ({ default: m.LocalScreen }))
const loadFinished = () => import('./ui/screens/FinishedScreen').then((m) => ({ default: m.FinishedScreen }))
/**
 * A case in progress is a destination, not a launch.
 *
 * Lobby, questions, answering, the board and the V1 relay table are only
 * reachable after somebody starts or joins a match, so they load as the match
 * opens. The launch payload is then the hub a player actually sees on a cold
 * start, which is what the 152 KB budget is measuring.
 */
const loadLobby = () => import('./ui/screens/LobbyScreen').then((m) => ({ default: m.LobbyScreen }))
const loadQuestions = () => import('./ui/screens/QuestionsScreen').then((m) => ({ default: m.QuestionsScreen }))
const loadInvestigation = () => import('./ui/screens/InvestigationScreen').then((m) => ({ default: m.InvestigationScreen }))

const OnboardingScreen = lazy(() => import('./ui/screens/OnboardingScreen').then(m=>({default:m.OnboardingScreen})))
const AnsweringScreen = lazy(() => import('./ui/screens/AnsweringScreen').then(m=>({default:m.AnsweringScreen})))
const ProfileScreen = lazy(loadProfile)
const StudioScreen = lazy(loadStudio)
const ArchiveScreen = lazy(loadArchive)
const HistoryScreen = lazy(loadHistory)
const SettingsScreen = lazy(loadSettings)
const SetupScreen = lazy(loadSetup)
const LocalScreen = lazy(loadLocal)
const FinishedScreen = lazy(loadFinished)
const LobbyScreen = lazy(loadLobby)
const QuestionsScreen = lazy(loadQuestions)
const InvestigationScreen = lazy(loadInvestigation)
const OnlineScreen = lazy(loadOnline)

export function App() {
  const screen = useSession((s) => s.screen)
  const inMenu = ['home', 'profile', 'settings', 'studio'].includes(screen)
  useEffect(() => {
    if (!inMenu) return
    let left = false
    let stop: (() => void) | undefined
    void import('./ui/soundtrack').then(({ menuMusic }) => {
      if (!left) stop = menuMusic()
    }).catch(() => {})
    return () => { left = true; stop?.() }
  }, [inMenu])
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
        {/* Every screen enters on the stage: a rise and a single gold sweep, so a
            move through the game reads as a sector change rather than a re-render. */}
        <ScreenStage screen={shown}>
          {handingOver ? <HandoverCover /> : null}
          {!handingOver && screen === 'home' ? <HomeScreen /> : null}
          {!handingOver && screen === 'table' ? <TableScreen /> : null}
          <Suspense fallback={<ChunkFallback />}>
            {!handingOver && screen === 'answering' ? <AnsweringScreen /> : null}
            {!handingOver && screen === 'onboarding' ? <OnboardingScreen /> : null}
            {!handingOver && screen === 'online' ? <OnlineScreen /> : null}
            {!handingOver && screen === 'setup' ? <SetupScreen /> : null}
            {!handingOver && screen === 'profile' ? <ProfileScreen /> : null}
            {!handingOver && screen === 'settings' ? <SettingsScreen /> : null}
            {!handingOver && screen === 'studio' ? <StudioScreen /> : null}
            {!handingOver && screen === 'archive' ? <ArchiveScreen /> : null}
            {!handingOver && screen === 'history' ? <HistoryScreen /> : null}
            {!handingOver && screen === 'lobby' ? <LobbyScreen /> : null}
            {!handingOver && screen === 'questions' ? <QuestionsScreen /> : null}
            {!handingOver && screen === 'investigation' ? <InvestigationScreen /> : null}
            {!handingOver && screen === 'local' ? <LocalScreen /> : null}
            {!handingOver && screen === 'finished' ? <FinishedScreen /> : null}
          </Suspense>
        </ScreenStage>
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
  const inMenu = ['home', 'profile', 'settings', 'studio'].includes(screen)
  useEffect(() => {
    if (!inMenu) return
    let left = false
    let stop: (() => void) | undefined
    void import('./ui/soundtrack').then(({ menuMusic }) => {
      if (!left) stop = menuMusic()
    }).catch(() => {})
    return () => { left = true; stop?.() }
  }, [inMenu])
  const hub =
    screen === 'setup' ||
    screen === 'local' ||
    screen === 'finished' ||
    screen === 'lobby' ||
    screen === 'questions' ||
    screen === 'investigation' ||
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
