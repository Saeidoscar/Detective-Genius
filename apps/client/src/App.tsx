import { useSession } from './state/session'
import { ConnectionBanner } from './ui/components/ConnectionBanner'
import { ErrorBoundary } from './ui/components/ErrorBoundary'
import { OfflineBanner } from './ui/components/OfflineBanner'
import { AnsweringScreen } from './ui/screens/AnsweringScreen'
import { FinishedScreen } from './ui/screens/FinishedScreen'
import { HomeScreen } from './ui/screens/HomeScreen'
import { InvestigationScreen } from './ui/screens/InvestigationScreen'
import { LobbyScreen } from './ui/screens/LobbyScreen'
import { OnboardingScreen } from './ui/screens/OnboardingScreen'
import { ProfileScreen } from './ui/screens/ProfileScreen'
import { SettingsScreen } from './ui/screens/SettingsScreen'
import { QuestionsScreen } from './ui/screens/QuestionsScreen'
import { TableScreen } from './ui/screens/TableScreen'

export function App() {
  const screen = useSession((s) => s.screen)

  return (
    <>
      {/* Outside the boundary on purpose: connectivity and link health must stay
          visible even when a screen has crashed. */}
      <OfflineBanner />
      <ConnectionBanner />
      <ErrorBoundary resetKey={screen}>
        {screen === 'onboarding' ? <OnboardingScreen /> : null}
        {screen === 'home' ? <HomeScreen /> : null}
        {screen === 'profile' ? <ProfileScreen /> : null}
        {screen === 'settings' ? <SettingsScreen /> : null}
        {screen === 'lobby' ? <LobbyScreen /> : null}
        {screen === 'questions' ? <QuestionsScreen /> : null}
        {screen === 'answering' ? <AnsweringScreen /> : null}
        {screen === 'investigation' ? <InvestigationScreen /> : null}
        {screen === 'table' ? <TableScreen /> : null}
        {screen === 'finished' ? <FinishedScreen /> : null}
      </ErrorBoundary>
    </>
  )
}
