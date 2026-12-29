import { act, render, screen, within } from '@testing-library/react'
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
import { markSetupComplete } from '../state/setup'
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

  it("prints the Joker's real number for every table size, straight from the engine", async () => {
    // Not a table of constants in the client: the card asks the compiled engine
    // (`Rulebook`) and prints what it is given, so the numbers cannot drift from
    // the rule that is actually enforced.
    render(
      <I18nextProvider i18n={i18n}>
        <OnboardingScreen />
      </I18nextProvider>,
    )

    const table = await screen.findByTestId('onboarding-joker-targets')
    expect(within(table).getAllByRole('term')).toHaveLength(9)

    // Four seats need every detective; six need four; twenty need fourteen.
    const pairs = within(table)
      .getAllByRole('term')
      .map((term) => {
        const row = term.parentElement as HTMLElement
        return [term.textContent, within(row).getByRole('definition').textContent]
      })
    expect(pairs).toEqual([
      ['4', '3'],
      ['6', '4'],
      ['8', '6'],
      ['10', '7'],
      ['12', '8'],
      ['14', '10'],
      ['16', '11'],
      ['18', '12'],
      ['20', '14'],
    ])
  })

  it('records that it was read, and hands over to the two setup questions', async () => {
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <OnboardingScreen />
      </I18nextProvider>,
    )
    await user.click(screen.getByRole('button', { name: /let's play/i }))

    expect(localStorage.getItem(ONBOARDING_KEY)).toBe('1')
    // Not home: language and the evidence hand are asked once, after the rules.
    expect(initialScreen()).toBe('setup')
    expect(useSession.getState().screen).toBe('setup')
  })

  it('goes straight home once both the rules and the setup are behind it', () => {
    markOnboardingSeen()
    markSetupComplete()
    expect(initialScreen()).toBe('home')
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
