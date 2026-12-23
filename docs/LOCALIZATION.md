# Localization — how the interface stays in one language

The game carries a full Persian/English pair of every string it shows. This
document records how that is enforced, because the failure mode is quiet: a
half-translated screen looks fine until someone reads it.

## The two halves

| Where the text lives | How it is translated |
| --- | --- |
| Markup inside `index.html` | `data-i18n="key"` (and `data-i18n-placeholder="key"` for field hints); `setLanguage()` walks them and writes `innerHTML` / `placeholder` |
| Text built by script | `t('key')` for a finished dictionary string, `tr('فارسی', 'English')` for a one-off pair |

The dictionary is a single object in `index.html`:

```js
const i18n = {
    fa: { "ui_enter_the_map": "ورود به نقشه ◀️", … },
    en: { "ui_enter_the_map": "Enter the map ◀️", … }
};
```

Both halves must have the same keys — a key missing from `fa` silently leaves
the previous language on screen after switching back.

## What was broken

The app had **169 `data-i18n` attributes against 179 keys**, and the two sets
did not line up:

- **13 keys were used in the markup but never defined** (`mode_campaign_title`,
  `store_title`, `nav_home`, `btn_revealed_evidence`, …), so the home mode
  cards, the store header and the bottom navigation never translated at all.
- **319 text nodes carried no translation hook whatsoever** — every modal,
  the network guide, the Joker warning, the lobby, the whole profile hub.
- **24 field placeholders** were Persian only (placeholders are not text nodes,
  so the `data-i18n` pass could never reach them).
- **Script-built panels were frozen** in the language they were first rendered
  in: radar status, store prices, lobby rows, the board counters, and every
  panel the `dg/*` visual layer builds by hand.

## What changed

1. **331 markup nodes** got keys (43 of them by wrapping a text run inside a
   mixed-content element in a `<span data-i18n>`), plus the 13 missing keys —
   the dictionary now holds **648 keys per language, with exact parity** (the 22 avatar names and V2's mode-card copy included).
2. **`data-i18n-placeholder`** was added and wired into `setLanguage()`, with
   21 field hints translated.
3. **`t()` / `tr()`** were introduced for script-built text, and the renderers
   that hard-coded Persian were moved onto them (radar, lobby, store, board,
   nickname, room-name defaults).
4. **`setLanguage()` now rebuilds** the script-built panels instead of only
   re-labelling the markup, and fires a `dg:language` event that makes the
   `dg/*` layer rebuild its own cards (sound panel, victory stamp, briefing).
5. **Placeholders that look like names** (`کارآگاه` / `Detective`) follow the
   language only while the player has not chosen a name — `displayNickname()`
   checks `detective_nickname` first, so a real nickname is never rewritten.

## Rules for new work

- Never put a user-visible literal in the markup without `data-i18n`, and never
  build one in script without `t()` or `tr()`.
- Add every new key to **both** languages in the same edit.
- Codes and identifiers stay as they are: `DET-8492`, `DG-4829`, recovery codes,
  `EN / FA`, and platform terms such as `IP`, `VPN`, `Hotspot`, `UDP 8889`.
- Persian copy should not carry English glosses (`فروشگاه سرنخ (Store)`); the
  gloss belongs in the English entry only.

## How it is verified

`tests/local-multiplayer/language.test.js` (10 cases) asserts the property, not
the wording:

- dictionary parity, no empty values, every key the markup asks for exists;
- after `setLanguage('en')` **no Persian character survives** anywhere in the
  document, including hidden modals;
- after `setLanguage('fa')` no Latin word survives outside the code allowlist;
- placeholders swap;
- script-built panels (radar, store, lobby, board) follow the switch;
- the `dg` sound panel is rebuilt on `dg:language`.

The same check was run against the real build in headless Chromium across all
15 screens and 24 modals, in both directions and through an EN→FA→EN
round-trip: **0 stray Persian nodes in English, 0 unexpected Latin words in
Persian, no console errors.**
