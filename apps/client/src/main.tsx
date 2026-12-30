import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { App } from './App'
import i18n from './i18n'
import { applyTheme, readSettings } from './state/settings'
import './styles/fonts.css'
import './styles/app.css'
import './styles/society.css'

// Before the first paint: a saved light theme must not flash dark first.
applyTheme(readSettings().theme)

const container = document.getElementById('root')
if (!container) throw new Error('missing #root')

// The service worker is production-only: in dev it would cache the dev server's
// modules and make every edit look like it did not apply.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // A failed registration means no offline shell, not a broken app.
    })
  })
}

createRoot(container).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>
  </StrictMode>,
)
