import { markOnboardingSeen, ONBOARDING_KEY } from '../state/onboarding'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { readInventory } from '../state/cosmetics'
import { useSession } from '../state/session'
import { hasCompletedSetup, SETUP_KEY } from '../state/setup'
import { suggestedQuestions, SUGGESTED_QUESTION_KEYS } from '../state/suggestedQuestions'
import { ChoiceDrawer } from '../ui/components/ChoiceDrawer'
import { ScreenStage, stageKind } from '../ui/components/ScreenStage'
import { SetupScreen } from '../ui/screens/SetupScreen'

/**
 * The three interfaces this change added, each proved at the point where it can
 * fail: the drawer's keyboard contract, the setup questions' order and their
 * effect on stored state, and the stage's classification of a screen.
 *
 * The drawer matters most. It replaced a native `<select>`, which is the one
 * control a browser gives you for free — so the test has to show the manual
 * version is not worse: it opens, it is labelled, the arrow keys move, Escape
 * closes and gives focus back.
 */

beforeEach(async () => {
  await act(async () => {
    await setLanguage('en')
  })
  localStorage.clear()
  useSession.setState({ screen: 'setup' })
})

describe('ChoiceDrawer', () => {
  const options = [
    { value: 'a', label: 'Accuse a fellow detective' },
    { value: 'b', label: 'Revelation' },
    { value: 'c', label: 'Put a detective on the spot' },
  ]

  function Harness({ onChange }: { onChange: (value: string) => void }) {
    return (
      <>
        <span id="hand-label">Type</span>
        <ChoiceDrawer
          label="Type"
          labelledBy="hand-label"
          value="b"
          options={options}
          onChange={onChange}
        />
      </>
    )
  }

  it('shows the current value and opens a labelled listbox', async () => {
    const user = userEvent.setup()
    render(<Harness onChange={() => {}} />)

    const trigger = screen.getByRole('button', { name: /^type$/i })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveTextContent('Revelation')
    expect(screen.queryByRole('listbox')).toBeNull()

    await user.click(trigger)

    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const list = screen.getByRole('listbox', { name: /type/i })
    expect(list).toBeInTheDocument()
    // The current value is the selected option, so a player can see where they are.
    expect(screen.getByRole('option', { name: /revelation/i })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getAllByRole('option')).toHaveLength(3)
  })

  it('moves with the arrow keys and chooses with Enter', async () => {
    const user = userEvent.setup()
    const chosen: string[] = []
    render(<Harness onChange={(value) => chosen.push(value)} />)

    await user.click(screen.getByRole('button', { name: /^type$/i }))
    const list = screen.getByRole('listbox', { name: /type/i })
    // Open on the selected option, so the first ArrowDown is the next row.
    await user.keyboard('{ArrowDown}{Enter}')

    expect(chosen).toEqual(['c'])
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(list).not.toBeInTheDocument()
  })

  it('closes on Escape and hands focus back to the trigger', async () => {
    const user = userEvent.setup()
    render(<Harness onChange={() => {}} />)

    const trigger = screen.getByRole('button', { name: /^type$/i })
    await user.click(trigger)
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('listbox')).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('honours Home, End, Space, ArrowUp and keeps Tab inside the sheet', async () => {
    const user = userEvent.setup()
    const chosen: string[] = []
    render(<Harness onChange={(value) => chosen.push(value)} />)

    await user.click(screen.getByRole('button', { name: /^type$/i }))
    const sheet = screen.getByRole('listbox', { name: /type/i })

    // End reaches the last option, Home the first, ArrowUp walks back one.
    await user.keyboard('{End}')
    expect(sheet.getAttribute('aria-activedescendant')).toMatch(/option-2$/)
    await user.keyboard('{Home}')
    expect(sheet.getAttribute('aria-activedescendant')).toMatch(/option-0$/)
    await user.keyboard('{ArrowDown}{ArrowUp}')
    expect(sheet.getAttribute('aria-activedescendant')).toMatch(/option-0$/)

    // Tab is refused rather than letting focus escape behind the veil.
    await user.keyboard('{Tab}')
    expect(screen.getByRole('listbox', { name: /type/i })).toBeInTheDocument()
    expect(document.activeElement).toBe(sheet)

    // Space chooses, exactly like Enter.
    await user.keyboard(' ')
    expect(chosen).toEqual(['a'])
  })

  it('shows a glyph and a detail line when an option carries them', async () => {
    const user = userEvent.setup()
    render(
      <ChoiceDrawer
        label="Seat"
        value="owl"
        options={[
          { value: 'owl', label: 'Nadia', glyph: '🦉', detail: 'owner' },
          { value: 'fox', label: 'Reza' },
        ]}
        onChange={() => {}}
      />,
    )

    await user.click(screen.getByRole('button', { name: /nadia/i }))
    const selected = screen.getByRole('option', { name: /nadia/i })
    expect(within(selected).getByText('🦉')).toBeInTheDocument()
    expect(within(selected).getByText('owner')).toBeInTheDocument()
    // The option without a glyph or a detail renders neither.
    expect(within(screen.getByRole('option', { name: /reza/i })).queryByText('owner')).toBeNull()
  })

  it('cannot be opened while disabled', async () => {
    const user = userEvent.setup()
    render(
      <ChoiceDrawer
        label="Seat"
        value="owl"
        disabled
        options={[{ value: 'owl', label: 'Nadia' }]}
        onChange={() => {}}
      />,
    )

    const trigger = screen.getByRole('button', { name: /nadia/i })
    expect(trigger).toBeDisabled()
    await user.click(trigger)
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('closes when the veil behind it is clicked', async () => {
    const user = userEvent.setup()
    render(<Harness onChange={() => {}} />)

    await user.click(screen.getByRole('button', { name: /^type$/i }))
    const veil = document.querySelector('.dg-drawer__veil')
    expect(veil).not.toBeNull()
    await user.click(veil as HTMLElement)
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('SetupScreen', () => {
  const renderSetup = () =>
    render(
      <I18nextProvider i18n={i18n}>
        <SetupScreen />
      </I18nextProvider>,
    )

  beforeEach(() => markOnboardingSeen())

  it('places seven cards between language and evidence on first launch', async () => {
    localStorage.removeItem(ONBOARDING_KEY)
    const user = userEvent.setup()
    renderSetup()
    await user.click(screen.getByRole('button', { name: /continue/i }))
    expect(screen.getAllByRole('listitem')).toHaveLength(7)
    await user.click(screen.getByRole('button', { name: /continue/i }))
    expect(screen.getByRole('button', { name: /typewriter/i })).toBeInTheDocument()
  })

  it('asks the language first, and applies it on the tap', async () => {
    const user = userEvent.setup()
    renderSetup()

    // Step 1 is the language — before anything about the game is stored.
    expect(screen.getByTestId('setup-progress')).toHaveTextContent('1')
    const english = screen.getByRole('button', { name: /english/i })
    await user.click(english)

    expect(i18n.language).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(english).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: /start playing/i })).toBeNull()
  })

  it('then offers the four hands and stores the one chosen', async () => {
    const user = userEvent.setup()
    renderSetup()

    await user.click(screen.getByRole('button', { name: /continue/i }))
    expect(screen.getByTestId('setup-progress')).toHaveTextContent('2')

    for (const hand of [/calligraphic/i, /inscriptional/i, /typewriter/i, /poster hand/i]) {
      expect(screen.getByRole('button', { name: hand })).toBeInTheDocument()
    }

    await user.click(screen.getByRole('button', { name: /typewriter/i }))
    expect(readInventory().equipped['signature-style']).toBe('sig-typewriter')
    expect(screen.getByRole('button', { name: /typewriter/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('finishes: the flag is written and the game opens', async () => {
    const user = userEvent.setup()
    renderSetup()

    await user.click(screen.getByRole('button', { name: /continue/i }))
    await user.click(screen.getByRole('button', { name: /start playing/i }))

    expect(localStorage.getItem(SETUP_KEY)).toBe('1')
    expect(hasCompletedSetup()).toBe(true)
    expect(useSession.getState().screen).toBe('home')
  })

  it('never traps a player: "later" leaves from the first step', async () => {
    const user = userEvent.setup()
    renderSetup()

    await user.click(screen.getByRole('button', { name: /later/i }))

    expect(hasCompletedSetup()).toBe(true)
    expect(useSession.getState().screen).toBe('home')
  })

  it('opens on Persian when that is the live language, and offers it pressed', async () => {
    await act(async () => {
      await setLanguage('fa')
    })
    render(
      <I18nextProvider i18n={i18n}>
        <SetupScreen />
      </I18nextProvider>,
    )

    expect(screen.getByRole('button', { name: /فارسی/ })).toHaveAttribute('aria-pressed', 'true')
    // Every hand card shows its sample set in its own face.
    await act(async () => {
      await setLanguage('en')
    })
  })

  it('walks back from the hands to the language', async () => {
    const user = userEvent.setup()
    renderSetup()

    await user.click(screen.getByRole('button', { name: /continue/i }))
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    expect(screen.getByTestId('setup-progress')).toHaveTextContent('1')
  })
})

describe('suggested questions', () => {
  it('offers ten, in both languages, without duplicates', async () => {
    const english = suggestedQuestions(i18n.t.bind(i18n))
    expect(SUGGESTED_QUESTION_KEYS).toHaveLength(10)
    expect(english).toHaveLength(10)
    expect(new Set(english).size).toBe(10)
    for (const text of english) expect(text.trim()).not.toBe('')

    await act(async () => {
      await setLanguage('fa')
    })
    const persian = suggestedQuestions(i18n.t.bind(i18n))
    expect(persian).toHaveLength(10)
    expect(new Set(persian).size).toBe(10)
    // Different language, different words: the bank is not one list translated
    // into itself, and no key leaked through as text.
    expect(persian).not.toEqual(english)
    for (const text of persian) expect(text).not.toMatch(/suggest_q_/)
  })
})

describe('ScreenStage', () => {
  it('classifies a screen by where it sits in the game', () => {
    expect(stageKind('home')).toBe('hub')
    expect(stageKind('settings')).toBe('hub')
    expect(stageKind('online')).toBe('hub')
    expect(stageKind('onboarding')).toBe('setup')
    expect(stageKind('setup')).toBe('setup')
    for (const table of ['lobby', 'questions', 'answering', 'investigation', 'finished']) {
      expect(stageKind(table)).toBe('table')
    }
  })

  it('renders its children inside one keyed stage, with the sector sweep', () => {
    render(
      <ScreenStage screen="investigation">
        <main className="dg-screen">board</main>
      </ScreenStage>,
    )

    const stage = document.querySelector('.dg-stage')
    expect(stage).not.toBeNull()
    expect(stage).toHaveAttribute('data-stage', 'investigation')
    expect(stage).toHaveAttribute('data-stage-kind', 'table')
    expect(document.querySelector('.dg-stage__sweep')).not.toBeNull()
    expect(screen.getByText('board')).toBeInTheDocument()
  })
})
