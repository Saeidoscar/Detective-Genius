# Settings switches — night / lamplight toggle

The sound and haptic switches in Settings are drawn as a small instrument: a
recessed pill whose dormant face is night (a starfield and a cratered moon) and
whose active face is lamplight (warm gold, a lit disc). The moon wears
concentric graduated bands that read as contour lines against the sky.

Component: `app/src/main/assets/www/dg/controls.css` (one definition, one owner).
Behaviour: `#settingSfxToggle` / `#settingHapticToggle` in `index.html`, plus
`initSettingToggles()` and `mountSoundSettings()`.

## Why it is a painted checkbox, not a custom control

`playSfx()` and the haptic bridge gate on the element itself:

```js
const toggle = document.getElementById('settingSfxToggle');
if (toggle && !toggle.checked) return;
```

So the switch had to stay a real `<input type="checkbox">` with its original id.
`controls.css` only hides the box (1px, transparent, still focusable) and paints
its siblings; the `<label>` row supplies the tap target and the accessible name.
Nothing in the audio or haptic path had to change, and `.checked` still reads
synchronously — no state mirroring, no drift.

## Structure

```html
<label class="dg-setting-row" for="settingSfxToggle">
    <span data-i18n="settings_sound_fx">…</span>
    <span class="dg-switch">
        <input type="checkbox" id="settingSfxToggle" class="dg-switch__input" checked>
        <span class="dg-switch__track" aria-hidden="true">
            <span class="dg-switch__stars"></span>
            <span class="dg-switch__knob"></span>
        </span>
    </span>
</label>
```

State selectors are driven entirely by `:checked` on the input
(`.dg-switch__input:checked + .dg-switch__track …`), so the painted state can
never disagree with the real one.

## Decisions

- **One sound switch.** The experience layer used to mount a second switch
  (`#dgSoundToggle`) for the same thing, stored separately, so the two could
  disagree. It is gone; the panel keeps only the volume slider, and
  `DG.audio.setEnabled()` now follows `#settingSfxToggle` (the slider is
  disabled while muted).
- **Remembered.** `initSettingToggles()` stores the choice in `dg_sfx_enabled` /
  `dg_haptic_enabled` and restores it on load. Storage failures are swallowed:
  the setting then simply stays session-only, it never breaks the screen.
- **RTL.** The resting position uses logical insets; the travel flips through
  `--dg-sw-dir`, which is keyed on `body.rtl-mode` because that is the class the
  app uses to paint direction (`html[dir]` alone is overridden by
  `body:not(.rtl-mode) { direction: ltr }`).
- **Reduced motion.** Every duration comes from the `--dg-t-*` tokens, which the
  global `prefers-reduced-motion` block collapses to 1ms. Verified: the knob
  still moves to the end state, it just arrives immediately.
- **Left alone.** `#willIsInferenceCheck` (the Will modal) is a plain checkbox
  and stays one — a settings affordance is not a game input.

## Verified

Rendered in headless Chromium against the real preview build (412×915, 320px
narrow, LTR and RTL, light and dark theme), no console or page errors:

| Check | Result |
| --- | --- |
| Row tap flips `.checked`, one `change` | pass |
| `playSfx()` muted / enabled | 0 / 1 audio created |
| Persistence across `initSettingToggles()` | off and on both restored |
| Master audio follows the switch | `DG.audio.state().enabled` matches |
| Volume slider while muted | disabled |
| Narrow 320px | no horizontal overflow, 44px rows |
| Keyboard focus | gold focus ring, Enter/Space toggle |
| Reduced motion | 1ms transition, state still flips |

Automated: `tests/local-multiplayer/toggles.test.js` (11 cases).
