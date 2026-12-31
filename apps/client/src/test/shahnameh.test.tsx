import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { expect, it, vi } from 'vitest'
import i18n, { setLanguage } from '../i18n'
import { PORTRAITS, readProfile } from '../state/profile'
import { Office } from '../ui/components/Office'
import { Briefing } from '../ui/components/Briefing'
import { ProfileScreen } from '../ui/screens/ProfileScreen'

const wrap = (element: React.ReactElement) => <I18nextProvider i18n={i18n}>{element}</I18nextProvider>

it('keeps the original and new actors distinct at the same sprite coordinates', async () => {
  await setLanguage('en')
  expect(new Set(PORTRAITS).size).toBe(32)
  const {container} = render(wrap(<Briefing seats={['detective','rostam','rose','zahhak'].map(avatarId =>
    ({avatarId, nickname:avatarId}))}/>))
  const actors = Array.from(container.querySelectorAll<HTMLElement>('.salon-actor'))
  expect(actors.map(a=>a.dataset.epic)).toEqual(['false','true','false','true'])
  expect(actors.map(a=>a.style.backgroundPosition)).toEqual(['0% 0%','0% 0%','100% 100%','100% 100%'])
})

it('filters and wears a Persian portrait, independently of the office', async () => {
  await setLanguage('fa')
  const profile = render(wrap(<ProfileScreen/>))
  fireEvent.click(screen.getByText(i18n.t('dossier_change_avatar')))
  fireEvent.click(screen.getByText('شاهنامه'))
  expect(profile.container.querySelectorAll('.dg-avatar-cell')).toHaveLength(16)
  fireEvent.click(screen.getByText('رودابه'))
  expect(readProfile().avatarId).toBe('detective')
  fireEvent.click(screen.getByText(i18n.t('studio_wear_this')))
  expect(readProfile().avatarId).toBe('rudabeh')
  profile.unmount()
  const tour = render(wrap(<Office exit={vi.fn()}/>))
  fireEvent.click(screen.getByText('سیمرغ'))
  tour.unmount()
  const game = render(wrap(<Office/>))
  expect(game.container.querySelector('.room-art')).toHaveAttribute('data-simorgh','true')
  expect(screen.queryByText('سیمرغ')).toBeNull()
  expect(readProfile().avatarId).toBe('rudabeh')
})

it('recovers from invalid preferences and warns if a change is temporary', async () => {
  await setLanguage('en')
  localStorage.setItem('dg:v2:office','"unknown"')
  render(wrap(<Office exit={vi.fn()}/>))
  expect(screen.getByText('Society')).toHaveAttribute('aria-pressed','true')
  const spy = vi.spyOn(Storage.prototype,'setItem').mockImplementationOnce(()=>{throw new Error('full')})
  try {
    fireEvent.click(screen.getByText('Simorgh'))
    expect(screen.getByRole('alert')).toHaveTextContent('Preview only')
    fireEvent.click(screen.getByText('Society'))
    expect(screen.queryByRole('alert')).toBeNull()
  } finally { spy.mockRestore() }
})
