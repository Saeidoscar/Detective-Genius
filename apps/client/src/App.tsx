import { useSession } from './state/session'
import { HomeScreen } from './ui/screens/HomeScreen'
import { LobbyScreen } from './ui/screens/LobbyScreen'
import { TableScreen } from './ui/screens/TableScreen'

export function App() {
  const screen = useSession((s) => s.screen)

  switch (screen) {
    case 'home':
      return <HomeScreen />
    case 'lobby':
      return <LobbyScreen />
    case 'table':
      return <TableScreen />
  }
}
