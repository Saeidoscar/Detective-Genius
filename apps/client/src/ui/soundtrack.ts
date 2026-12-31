import { readSettings } from '../state/settings'

// One player across menu transitions. The first gesture also unlocks playback
// after a browser denies autoplay. Never retry a rejected play on a timer.
export function menuMusic() {
  let enabled = readSettings().music
  let track: HTMLAudioElement | undefined
  function sync() {
    if (!enabled || document.hidden) {
      track?.pause()
      return
    }
    if (!track) {
      track = new Audio('/audio/night-office.mp3')
      track.loop = true
      track.volume = 0.42
    }
    if (track.paused) void track.play()?.catch(() => {})
  }
  function change(event: Event) {
    enabled = (event as CustomEvent<boolean>).detail
    sync()
  }
  window.addEventListener('dg-music', change)
  window.addEventListener('pointerup', sync)
  window.addEventListener('keydown', sync)
  document.addEventListener('visibilitychange', sync)
  sync()
  return () => {
    track?.pause()
    window.removeEventListener('dg-music', change)
    window.removeEventListener('pointerup', sync)
    window.removeEventListener('keydown', sync)
    document.removeEventListener('visibilitychange', sync)
  }
}
