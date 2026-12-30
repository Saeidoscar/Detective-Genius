import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * An in-game drawer for "pick one of these".
 *
 * This replaces every native `<select>` in the game. A native picker opens the
 * operating system's own list — a grey sheet on Android, a wheel on iOS — which
 * is the one moment the table stops looking like a detective's desk and starts
 * looking like a settings page. The drawer here is the same interaction in the
 * game's own clothes: it rises from the bottom edge like a case-file drawer
 * being pulled open, the options settle in one after another, and the edge is
 * gold rather than system chrome.
 *
 * Accessibility is not traded for the animation:
 *
 *  - the trigger is a real button with `aria-haspopup="listbox"` and `aria-expanded`;
 *  - the sheet is a `role="dialog"` with a `role="listbox"` inside, and the
 *    current value carries `aria-selected`;
 *  - the list is one tab stop and the arrow keys move `aria-activedescendant`
 *    (the pattern a screen reader expects, and the reason the options are not
 *    ten tab stops);
 *  - Escape closes and returns focus to the trigger, and so does picking;
 *  - `prefers-reduced-motion` turns the movement off, not the drawer.
 *
 * It renders through a portal so a drawer opened inside a card is not clipped by
 * the card's overflow, and the sheet uses logical properties so it reads as a
 * bottom drawer in both directions.
 */

export interface DrawerOption {
  readonly value: string
  readonly label: string
  /** A second line: a role, a count, anything the option needs to be judged. */
  readonly detail?: string
  /** A glyph shown before the label — an avatar, a mark, a numeral. */
  readonly glyph?: React.ReactNode
}

export interface ChoiceDrawerProps {
  /** What is being chosen, announced as the dialog's name. */
  readonly label: string
  readonly value: string
  readonly options: readonly DrawerOption[]
  readonly onChange: (value: string) => void
  readonly disabled?: boolean
  /**
   * The id of a visible label rendered outside the trigger.
   *
   * Without it the trigger's accessible name is its value ("Choose a
   * detective"), which tells a screen-reader user what is selected but not what
   * is being chosen. With it the name is the label, exactly as a `<select>`
   * inside a `<label>` would be.
   */
  readonly labelledBy?: string
  /**
   * Names the trigger when the visible text is only a hint ("Suggestions").
   *
   * A row of three identical buttons is ambiguous to a screen reader unless each
   * one says what it is for, so this is used by the suggestion pickers.
   */
  readonly triggerLabel?: string
  /** Shown when `value` matches no option (a placeholder row). */
  readonly placeholder?: string
  readonly className?: string
}

export function ChoiceDrawer({
  label,
  value,
  options,
  onChange,
  disabled = false,
  labelledBy,
  triggerLabel,
  placeholder = '—',
  className,
}: ChoiceDrawerProps) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const list = useRef<HTMLUListElement | null>(null)
  const base = useId()

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )
  const current = options.find((option) => option.value === value)

  const close = useCallback(
    (returnFocus = true) => {
      setOpen(false)
      if (returnFocus) trigger.current?.focus()
    },
    [],
  )

  // Opening starts on the current value, so the arrow keys move from where the
  // player already is rather than from the top of the list.
  useEffect(() => {
    if (!open) return
    setActive(selectedIndex)
    // Synchronously, not on the next frame: a keyboard user can press a key the
    // moment the sheet is on screen, and that key must land on the list.
    list.current?.focus()
  }, [open, selectedIndex])

  const choose = (index: number): void => {
    const option = options[index]
    if (option === undefined) return
    onChange(option.value)
    close()
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLUListElement>): void => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActive((index) => Math.min(options.length - 1, index + 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive((index) => Math.max(0, index - 1))
        break
      case 'Home':
        event.preventDefault()
        setActive(0)
        break
      case 'End':
        event.preventDefault()
        setActive(options.length - 1)
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        choose(active)
        break
      case 'Escape':
        event.preventDefault()
        close()
        break
      case 'Tab':
        // Focus stays inside the sheet while it is open: there is nothing behind
        // it that a keyboard user should reach without closing it first.
        event.preventDefault()
        break
      default:
        break
    }
  }

  const optionId = (index: number): string => `${base}-option-${index}`

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={className === undefined ? 'dg-choice' : `dg-choice ${className}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelledBy}
        aria-label={triggerLabel}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {current?.glyph === undefined ? null : (
          <span className="dg-choice__glyph" aria-hidden="true">
            {current.glyph}
          </span>
        )}
        <span className="dg-choice__value">{current?.label ?? placeholder}</span>
        <span className="dg-choice__chevron" aria-hidden="true">
          ▾
        </span>
      </button>

      {open
        ? createPortal(
            <div className="dg-drawer" data-testid="dg-drawer">
              <button
                type="button"
                className="dg-drawer__veil"
                tabIndex={-1}
                aria-hidden="true"
                onClick={() => close()}
              />
              <div className="dg-drawer__sheet" role="dialog" aria-modal="true" aria-label={label}>
                <span className="dg-drawer__handle" aria-hidden="true" />
                <p className="dg-drawer__title">{label}</p>
                <ul
                  ref={list}
                  className="dg-drawer__list"
                  role="listbox"
                  aria-label={label}
                  tabIndex={0}
                  aria-activedescendant={optionId(active)}
                  onKeyDown={onKeyDown}
                >
                  {options.map((option, index) => (
                    <li
                      key={option.value}
                      id={optionId(index)}
                      role="option"
                      aria-selected={option.value === value}
                      className="dg-drawer__option"
                      style={{ ['--dg-option-index' as string]: String(index) }}
                      data-active={index === active ? 'true' : undefined}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose(index)}
                    >
                      {option.glyph === undefined ? null : (
                        <span className="dg-drawer__glyph" aria-hidden="true">
                          {option.glyph}
                        </span>
                      )}
                      <span className="dg-drawer__label">
                        {option.label}
                        {option.detail === undefined ? null : (
                          <small className="dg-drawer__detail">{option.detail}</small>
                        )}
                      </span>
                      <span className="dg-drawer__check" aria-hidden="true">
                        ✓
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>,
            trigger.current?.closest('dialog[open]') ?? document.body,
          )
        : null}
    </>
  )
}
