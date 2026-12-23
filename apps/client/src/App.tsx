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
import { ProfileScreen } from './ui/screens/ProfileScreen'
import { SettingsScreen } from './ui/screens/SettingsScreen'
import { QuestionsScreen } from './ui/screens/QuestionsScreen'
import { TableScreen } from './ui/screens/TableScreen'

export function App() {
  const screen = useSession((s) => s.screen)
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
        {!handingOver && screen === 'profile' ? <ProfileScreen /> : null}
        {!handingOver && screen === 'settings' ? <SettingsScreen /> : null}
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
