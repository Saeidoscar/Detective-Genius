import { useSession } from './state/session'
import { ConnectionBanner } from './ui/components/ConnectionBanner'
import { ErrorBoundary } from './ui/components/ErrorBoundary'
import { OfflineBanner } from './ui/components/OfflineBanner'
import { HomeScreen } from './ui/screens/HomeScreen'
import { LobbyScreen } from './ui/screens/LobbyScreen'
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
        {screen === 'home' ? <HomeScreen /> : null}
        {screen === 'lobby' ? <LobbyScreen /> : null}
        {screen === 'table' ? <TableScreen /> : null}
      </ErrorBoundary>
    </>
  )
}
