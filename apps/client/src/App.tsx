import { useSession } from './state/session'
import { OfflineBanner } from './ui/components/OfflineBanner'
import { HomeScreen } from './ui/screens/HomeScreen'
import { LobbyScreen } from './ui/screens/LobbyScreen'
import { TableScreen } from './ui/screens/TableScreen'

export function App() {
  const screen = useSession((s) => s.screen)

  return (
    <>
      <OfflineBanner />
      {screen === 'home' ? <HomeScreen /> : null}
      {screen === 'lobby' ? <LobbyScreen /> : null}
      {screen === 'table' ? <TableScreen /> : null}
    </>
  )
}
