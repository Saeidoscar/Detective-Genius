import { afterEach, expect, it, vi } from 'vitest'
import { applySettings, readSettings } from '../state/settings'
import { menuMusic } from '../ui/soundtrack'

afterEach(() => { vi.unstubAllGlobals() })

it('keeps the score opt-in, reuses one track and stops on exit', () => {
  const play = vi.fn().mockResolvedValue(undefined)
  const pause = vi.fn()
  const audio = vi.fn(function () { return { play, pause, paused: true } })
  vi.stubGlobal('Audio', audio)
  const stop = menuMusic()
  expect(audio).not.toHaveBeenCalled()
  applySettings({ ...readSettings(), music: true })
  expect(play).toHaveBeenCalledOnce()
  applySettings({ ...readSettings(), music: false })
  expect(pause).toHaveBeenCalledOnce()
  applySettings({ ...readSettings(), music: true })
  expect(audio).toHaveBeenCalledOnce()
  stop()
  window.dispatchEvent(new Event('pointerup'))
  expect(play).toHaveBeenCalledTimes(2)
  expect(pause).toHaveBeenCalledTimes(2)
})
