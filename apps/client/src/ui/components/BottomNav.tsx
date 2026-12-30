import { ArtIcon } from './Society'
import { useTranslation } from 'react-i18next'
import { useSession } from '../../state/session'

/** The hub screens the bar can reach; a live match is deliberately not one. */
type HubScreen = 'home' | 'profile' | 'settings'

/**
 * V1's bottom bar: home, profile, and (there) the store.
 *
 * It is shown on the hub screens only. During a match the bar is hidden on
 * purpose — V1 hid it too, and a player who taps "Profile" mid-round has left the
 * table without telling the host.
 */
const TABS: readonly { screen: HubScreen; labelKey: string; icon: string }[] = [
  { screen: 'home', labelKey: 'nav_home', icon: '🏠' },
  { screen: 'profile', labelKey: 'nav_profile', icon: '👤' },
  { screen: 'settings', labelKey: 'nav_settings', icon: '⚙️' },
]

export function BottomNav() {
  const { t } = useTranslation()
  const screen = useSession((state) => state.screen)
  const go = useSession((state) => state.goTo)

  return (
    <nav className="dg-nav" aria-label={t('nav_label')}>
      {TABS.map((tab) => (
        <button
          key={tab.screen}
          type="button"
          className="dg-nav__item"
          aria-current={screen === tab.screen ? 'page' : undefined}
          onClick={() => go(tab.screen)}
        >
          <ArtIcon name={tab.screen} />
          <span>{t(tab.labelKey)}</span>
        </button>
      ))}
    </nav>
  )
}
