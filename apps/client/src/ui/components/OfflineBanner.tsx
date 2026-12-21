import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Says what is true when the network is gone, and no more.
 *
 * The service worker keeps the *shell* available offline, so the app opens. It
 * does not make a match playable: there is no offline game mode yet (register
 * item CLI-6), so promising one here would be the kind of claim this project
 * keeps refusing to make.
 */
export function OfflineBanner() {
  const { t } = useTranslation()
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    const goOnline = () => setOnline(true)
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  if (online) return null

  return (
    <div className="dg-offline" role="status" aria-live="polite">
      <strong>{t('v2_offline_title')}</strong>
      <span>{t('v2_offline_body')}</span>
    </div>
  )
}
