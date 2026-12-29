import { act, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../App'
import i18n, { setLanguage } from '../i18n'

/** jsdom lets us lie about connectivity; the component listens to these events. */
function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true })
  window.dispatchEvent(new Event(value ? 'online' : 'offline'))
}

describe('offline state', () => {
  beforeEach(async () => {
    await act(async () => {
      await setLanguage('en')
      setOnline(true)
    })
  })

  afterEach(async () => {
    await act(async () => {
      setOnline(true)
    })
  })

  it('says nothing while connected', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await screen.findByTestId('setup-progress')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('appears when the connection drops', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await screen.findByTestId('setup-progress')
    await act(async () => {
      setOnline(false)
    })
    const banner = screen.getByRole('status')
    expect(banner.textContent).toContain('You are offline')
  })

  // The banner must not promise offline play: there is no offline mode yet.
  it('does not claim a match is playable offline', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await screen.findByTestId('setup-progress')
    await act(async () => {
      setOnline(false)
    })
    const text = screen.getByRole('status').textContent ?? ''
    expect(text).toContain('needs a connection')
    expect(text.toLowerCase()).not.toContain('play offline')
    expect(text.toLowerCase()).not.toContain('offline mode')
  })

  it('disappears when the connection returns', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await screen.findByTestId('setup-progress')
    await act(async () => {
      setOnline(false)
    })
    expect(screen.getByRole('status')).toBeTruthy()
    await act(async () => {
      setOnline(true)
    })
    expect(screen.queryByRole('status')).toBeNull()
  })
})
