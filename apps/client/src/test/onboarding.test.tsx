import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import {
  ONBOARDING_KEY,
  hasSeenOnboarding,
  initialScreen,
  markOnboardingSeen,
} from '../state/onboarding'
import { useSession } from '../state/session'
import { OnboardingScreen } from '../ui/screens/OnboardingScreen'

afterEach(() => {
  vi.restoreAllMocks()
})

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  localStorage.clear()
  useSession.setState({ screen: 'onboarding' })
})

describe('first-run onboarding', () => {
  it('starts a fresh install on the rules, not on the hub', () => {
    expect(hasSeenOnboarding()).toBe(false)
    expect(initialScreen()).toBe('onboarding')
  })

  it('shows every rule card and the Joker warning', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <OnboardingScreen />
      </I18nextProvider>,
    )
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(/rules/i)
    expect(screen.getAllByRole('listitem')).toHaveLength(7)
    expect(screen.getAllByText(/joker/i).length).toBeGreaterThan(0)
  })

  it('records that it was read, so the next launch goes home', async () => {
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <OnboardingScreen />
      </I18nextProvider>,
    )
    await user.click(screen.getByRole('button', { name: /let's play/i }))

    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('1')
    expect(initialScreen()).toBe('home')
    expect(useSession.getState().screen).toBe('home')
  })

  it('treats unreadable storage as "seen" rather than trapping the reader', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage disabled')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage disabled')
    })

    expect(hasSeenOnboarding()).toBe(true)
    // Writing must survive a storage that throws, too.
    expect(() => markOnboardingSeen()).not.toThrow()

    get.mockRestore()
    set.mockRestore()
  })
})
