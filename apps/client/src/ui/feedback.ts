import { readSettings } from '../state/settings'

/**
 * Sound and haptics, behind the two switches V1 ships.
 *
 * A single reusable paper sample accompanies local file and letter actions.
 * Every call re-reads the settings, so flipping a switch takes effect on the next
 * cue without a reload. Both paths are wrapped: a browser without WebAudio, a
 * phone with vibration disabled by policy, and a jsdom test all have to keep
 * working.
 */

export type CueName = 'tap' | 'success' | 'error'

interface Tone {
  readonly frequency: number
  readonly milliseconds: number
}

const CUES: Record<CueName, readonly Tone[]> = {
  tap: [{ frequency: 660, milliseconds: 40 }],
  success: [
    { frequency: 660, milliseconds: 70 },
    { frequency: 990, milliseconds: 110 },
  ],
  error: [
    { frequency: 220, milliseconds: 90 },
    { frequency: 160, milliseconds: 120 },
  ],
}

type AudioContextConstructor = new () => AudioContext

function audioContext(): AudioContext | null {
  const globalScope = globalThis as unknown as {
    AudioContext?: AudioContextConstructor
    webkitAudioContext?: AudioContextConstructor
  }
  const Constructor = globalScope.AudioContext ?? globalScope.webkitAudioContext
  if (!Constructor) return null
  try {
    return new Constructor()
  } catch {
    return null
  }
}

export function vibrate(milliseconds = 15): void {
  const navigatorScope = globalThis.navigator as Navigator | undefined
  const vibrator = navigatorScope?.vibrate?.bind(navigatorScope)
  if (typeof vibrator !== 'function') return
  try {
    vibrator(milliseconds)
  } catch {
    /* some browsers throw when the document is not focused */
  }
}

/** Plays one cue, honouring the switches. Never throws. */
let paper: HTMLAudioElement | undefined
export function cue(name: CueName | 'paper' = 'tap'): void {
  const settings = readSettings()

  if (settings.haptics) vibrate()

  if (!settings.sfx) return
  if (name === 'paper') {
    if (typeof Audio === 'undefined' || document.hidden) return
    paper ??= new Audio('/audio/folio.mp3')
    if (!paper.canPlayType('audio/mpeg')) return
    paper.currentTime = 0
    void paper.play()?.catch(() => {})
    return
  }
  const context = audioContext()
  if (context === null) return

  try {
    let start = context.currentTime
    let last: OscillatorNode | null = null
    for (const tone of CUES[name]) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = tone.frequency
      // A short fade instead of a hard stop: a square edge clicks.
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.06, start + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.milliseconds / 1000)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + tone.milliseconds / 1000 + 0.02)
      last = oscillator
      start += tone.milliseconds / 1000
    }
    // Close when the last tone has finished: closing early would cut the tail,
    // and never closing would leak one audio context per cue.
    if (last !== null) last.onended = () => void context.close().catch(() => {})
  } catch {
    void context.close().catch(() => {})
  }
}
