# Detective Genius — Visual Transformation

Status of the noir/forensic transformation of the shipped game, with the
audit that drove it, what was actually changed, how it was verified, and
what is still open.

Last verified: build `1.0.1 (code 2)`, targetSdk 34, minSdk 26.

---

## 1. What the app actually is (audit)

The audit overturned the assumption that this is a Compose application:

| Layer | Reality |
|---|---|
| `app/` | Android **WebView shell**. The entire game is a single `assets/www/index.html` (~8.8k lines: 1k CSS, 2k markup, 5.6k JS). |
| `app/.../MainActivity.kt` | 605 lines. Loads `file:///android_asset/www/index.html`, exposes a `DetectiveNative` JS bridge: LAN host server, room sync, peer actions, HTTP proxy, vibration, share, IP/gateway lookup. |
| `app/.../ui/screens/*.kt` | 18 Compose screens — **dead code**. Only `DetectiveGeniusApp.kt` and `MainActivity.kt` are compiled. |
| `design-system/` | Compose module. Only `avatar/*.kt` is in the build; `ColorTokens.kt`, `Typography.kt`, `AppComponents.kt`, `SoundAndHapticsManager.kt` **never ship**. |
| Build | **`build-apk.sh`, not Gradle.** Bootstraps jdk4py/kotlinc/aapt2, compiles an explicit kotlinc file list, d8, zipalign, apksigner. Gradle files are decorative. |
| `web-preview/` | Node server (port 3000) + LAN room API. |

Consequences that shaped every decision below:

1. All visual work must land in the WebView asset tree. Adding Kotlin
   requires editing the hardcoded `kotlinc` list; building a design system
   in the Compose `design-system` module would have compiled into nothing.
2. `file:///android_asset` blocks ES modules and `fetch` for local files,
   so the layer is split into **classic scripts + linked stylesheets** —
   real modularity with no bundler and no change to the APK pipeline.
3. The preview server now serves the packaged asset tree directly, so the
   preview cannot drift from what ships.

## 2. Bugs found during the audit (pre-existing)

1. **Startup aborted on every launch.** `initProfileData()` assigned to
   `profileNicknameInput` and `homeCurrentNickname`, both removed in an
   earlier redesign, throwing inside `window.onload` and silently skipping
   `detectHostIp()`, `setLanguage('fa')` and `updateHomeActiveCaseCard()`.
   Fixed with null guards and per-step isolation of startup.
2. **Twelve of fifteen screens were outside `.screen-viewport`.** A lost
   `<button>` opening tag plus a stray `</div>` inside `screen-profile`
   closed the fixed app frame early, so onboarding, lobby, question
   creation, answering, distribution, mystery board, package viewer, chat,
   victory, elimination and settings rendered in body flow — off-screen,
   unscrollable and outside the safe-area padding. Repaired the markup;
   all 15 screens now nest correctly.
3. **Remote font dependency.** `fonts.googleapis.com` was loaded at runtime
   and fails offline — i.e. in the app's own primary use case (LAN, no
   internet). Fonts are now bundled (288 KB).

## 3. The experience layer

New, all under `app/src/main/assets/www/dg/`:

| File | Role |
|---|---|
| `tokens.css` | Palette, type roles, spacing, elevation, motion scale. Remaps the legacy variables so every existing screen adopts the identity. |
| `noir.css` | Component skin: folders, stamps, brass controls, roster, timer, chat, script-aware typography. |
| `envelope.css` / `envelope.js` | The nine-stage sealed envelope (arrival → identification → tap → seal break → flap → extraction → role reveal → evidence → confirmation), detective and Joker variants, skip, reduced-motion. |
| `dossier.css` / `dossier.js` | Evidence package as parchment case sheets + full-page inspector. Renders the game's q1/a1…q3/a3 verbatim. |
| `experience.css` / `experience.js` | Elimination stamp, round marker, victory closure, sound panel, roster and timer observers. |
| `motion.js` | MotionProvider: durations, easings, reduced-motion collapse, perf tier, cancellable scopes, `settle` semantics. |
| `audio.js` | AudioController over the existing WAV library: prefs, debounce, lifecycle cleanup. |
| `fonts/` | 13 OFL woff2 faces (Vazirmatn Arabic+Latin, Cormorant Garamond, JetBrains Mono). |

### How it stays out of the game's way

Every hook is a **wrapper** that calls the original first and then
decorates. Nothing is re-implemented, no rule is recalculated, and no
animation result feeds back into state. If the whole `dg/` layer fails to
load, the game plays as before.

The visual layer cannot see the game's `let`-scoped variables, so
`index.html` exposes one **read-only** accessor, `DG_GAME_INFO()`. It
returns the caller's own assignment (already on their screen) plus public
roster/case data; the Joker's mission target is only included for the
player who actually holds that role. It cannot mutate anything.

### Privacy

Role information reaches the DOM only through the player's own briefing,
envelope and dossier. The layer adds no network calls, no shared payloads
and no role data to synced state.

## 4. Palette migration

The legacy palette was hard-coded inline in ~239 places (violet, cyan,
neon green), which is why token remapping alone left the home screen
clashing. Those literals were migrated onto the archive palette
(oxblood / antique gold / muted emerald) so the three mode cards keep
their distinction without leaving the visual universe.

## 5. Verification

Run in this repository against the preview server:

* **Business logic (jsdom, 39 checks)** — bridge shape and read-only-ness,
  envelope open/skip/confirm, dossier mount/inspect/close, private vs
  disclosed wording, wrapper idempotence, navigation, sound panel.
* **Gameplay preservation (jsdom, 12 checks)** — roster decoration, timer
  urgency including Persian numerals, elimination applying to ordinary
  detectives while **exactly one player stays immune (the Joker)**, stamp
  presence, no state exposed for mutation.
* **Reduced motion (jsdom, 7 checks)** — the scene collapses to its
  informative end state, confirm reachable without the seal interaction.
* **Real browser (Chromium, 412×915)** — fonts load, scene reaches stage 9,
  no page errors, screenshots of home, lobby, arrival, seal break, reveal,
  Joker reveal, dossier, inspector, settings, victory, and English/LTR.

Bugs this verification caught and fixed (all were invisible to static
reading):

1. `animate()` received an `AbortController` (from `motion.scope()`) and
   called `addEventListener` on it, throwing in Chrome and freezing the
   scene at stage 0 — jsdom hid this because it has no WAAPI.
2. Finished animations with `fill: both` kept overriding later declarative
   styles, so the envelope's printed face never faded out.
3. `noir.css` overrode `.screen-viewport`'s `position: fixed`, un-fixing the
   entire app frame.
4. Persian text was being letter-spaced. Arabic script is connected;
   tracking breaks the joins and renders words unreadable. Removed for all
   Persian-bearing DG elements, kept for Latin metadata.
5. The wax-seal flap painted across the extracted document
   (`preserve-3d` sorting); fixed with a flat layer context plus
   `backface-visibility`.
6. The stamp's turbulence mask ate its own lettering.
7. Sheet exhibit tab collided with "SHEET n/3" in LTR.

Build: `bash build-apk.sh` → signed 3.3 MB release APK, zipalign and
signature verification pass, new assets confirmed present in the package.

## 6. Known limitations

* **Emoji glyphs.** Some in-game emoji (🃏, 🕵️, 📋) rely on system fonts.
  In the headless verification environment they render as tofu; Android
  ships emoji so this is environment-specific, but the victory avatar and
  a few badges would be better as bundled SVG.
* **Residual Persian-only copy in English mode.** Some hardcoded strings
  (e.g. the package-viewer privacy notice) have no `data-i18n` entry and
  stay Persian when the app is switched to English. Pre-existing.
* **The envelope scene is verified visually only through Chromium
  screenshots**, not on a physical Android device. Layout is
  `clamp()`-based and capped at 412 px width, but real-device testing on a
  low-end phone is still outstanding.
* **Joker reveal card** still uses the legacy gradient treatment; it is
  palette-migrated but not restyled as a dedicated scene.
* **Compose dead code left in place** (`ui/screens`, most of
  `design-system`). Removing it is a separate decision.
* **No automated audio verification** — the controller is exercised, but
  sound output was not captured.

## 7. Recommended next steps

1. Test the envelope on a real low-end Android device; confirm 60 fps and
   that bundled woff2 fonts resolve under `file://`.
2. Replace remaining emoji-as-identity (victory avatar, badges) with SVG.
3. Add `data-i18n` coverage for the hardcoded Persian strings.
4. Decide the fate of the Compose modules (revive or delete).
5. Give the Joker reveal the same scene treatment as the envelope.
