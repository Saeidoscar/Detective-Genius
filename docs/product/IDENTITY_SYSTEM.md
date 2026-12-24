# The Detective Identity System (V2)

What the profile overhaul actually shipped, where each piece lives, and what is
still open. The specification it answers is
`DETECTIVE_GENIUS_V2_PROFILE_OVERHAUL.md` (kept by the owner, not in the tree);
this file is the map from its sections to the code.

Written after the code, and checked against it: every path below exists, and
every claim that a control does something names the thing that reads it.

---

## 1. Implementation map

The six items §1 asks for, in its order.

### 1.1 Existing behaviour to preserve

| Behaviour | Where it was, and still is |
| --- | --- |
| The twenty-two avatar ids, in V1's order, translated | `state/profile.ts` (`AVATARS`), `avatar_name_*` keys |
| A call-sign that survives a relaunch and pre-fills a join | `state/profile.ts`, `HomeScreen` |
| Three saved questions that pre-fill the authoring screen | `state/profile.ts` → `state/questionSets.ts` (`profileQuestions`) |
| Sound, haptics, language, theme switches | `state/settings.ts`, `ui/feedback.ts`, `ThemeToggle` |
| The record of finished matches, deduped by room | `state/history.ts` (`recordMatch`, callers `state/localGame.ts`, `state/lanJoin.ts`) |
| Letters: the Joker letter's fold/reopen, the elimination letter's dismissal | `JokerLetter.tsx`, `EliminationLetter.tsx` |
| Chat: the public room and the private letter room, roles never stated | `ChatPanel.tsx` |
| The framing rule that a cosmetic never reaches the wire | `docs/qa/PARITY_MATRIX.md`, `test/no-rules.test.ts` |

### 1.2 Existing behaviour to extend

- `state/profile.ts` gained schema 2: motto, signature, visibility, question sets.
- `state/settings.ts` gained schema 2: accent, type scale, density, motion,
  contrast, decoration, the leave guard, hints.
- `state/history.ts` gained schema 2: a versioned record, statistics, export and
  a validated merge, and a stated retention limit instead of a silent 50-line cap.
- The profile screen became a dossier (hero card, record, look, questions, data)
  and moved the avatar tray into its own screen.
- Chat, the elimination letter and the Joker letter gained surfaces, not
  mechanics: a wallpaper, an envelope, a paper, a signature.

### 1.3 New modules (all under `apps/client/src/`)

| Module | Owns | Notes |
| --- | --- | --- |
| `state/storage.ts` | the only `localStorage` access in V2 | returns booleans, exposes `lastStorageFailure()` |
| `state/cosmetics.ts` | the catalog, inventory, unlocks, reactions, glyphs | `COSMETICS` is the one source of cosmetic metadata |
| `state/questionSets.ts` | named sets of exactly three questions, portability | never compacts empty slots |
| `state/dataExport.ts` | whole-dossier export, preview, apply | allowlist both ways |

The four schema readers (`profile`, `settings`, `history`, `cosmetics`) validate
on every read, so a hand-edited or half-written store is repaired rather than
trusted, and the same parsers are what an import goes through.

### 1.4 Components reused, not replaced

`dg-panel`, `dg-row`, `dg-btn`, `dg-tag`, `dg-input`, `dg-field-label`,
`dg-avatars`, `dg-avatar`, `dg-list`, `dg-stats`, `dg-letter`, `dg-verdict`,
`dg-missive`, `dg-switch`, `dg-screen`, `dg-heading`, `dg-eyebrow`, `dg-muted`.
The new classes are additions to the same scale (`.dg-identity`, `.dg-cosmetic*`,
`.dg-setting`, `.dg-reaction*`, `.dg-*--rarity`, …), not a second design system.

### 1.5 Data migrations

Every one is one-way, idempotent, and writes its result back once:

| From | To | Rule |
| --- | --- | --- |
| profile v1 `{nickname, avatarId, savedQuestions}` | v2 | the three questions become the starter set, slot order kept, empties kept; a non-string slot becomes an empty slot |
| settings v1 `{theme, sfx, haptics}` | v2 | the three keep their values, every new field takes its default |
| history v1 `{roomPin, at, won}` | v2 | `won` → `outcome`, `at` → `finishedAt`, the winning **side** stays `unknown` because v1 never recorded it; a line with no pin is dropped |
| cosmetics — | v1 | nothing to migrate; an unknown id in the store is ignored rather than trusted |

`test/profile-settings.test.tsx` proves the profile and history migrations and
the idempotence; `test/identity-overhaul.test.tsx` proves the readers' repair
rules and the import validation.

### 1.6 What cannot honestly be completed without a backend

These are labelled in the UI, not offered as dead buttons:

- **Public profile.** The host has no public-profile DTO, so the "what a room
  may see" choice is a **preview** of a ceiling — `publicIdentity()` in
  `state/profile.ts` — and the dossier says exactly that.
- **Friends, clubs, achievements, the trophy case, account backup.** Five tiles
  on the dossier say "Not in this build", as they did before.
- **A store.** One frame (`frame-phantom`) is marked `future-store`: visible,
  described, and impossible to equip, with the reason shown.
- **Reactions over the wire.** A reaction appends its glyph to the composer, so
  it travels as text through the existing chat intent. There is no reaction
  packet and the screen says so.
- **Cloud sync.** The data panel explains the local-only model instead of
  offering a button that would fail.

---

## 2. The dossier and the studio

- `ui/screens/ProfileScreen.tsx` — hero identity card, preview toggle, record,
  look, questions, data, the five honest tiles.
- `ui/components/IdentityCard.tsx` — the card itself: portrait, frame,
  backdrop, headwear, accessory, title, motto, signature emblem, and the
  visibility-filtered preview.
- `ui/screens/StudioScreen.tsx` — six tabs (portrait, frame, backdrop, letters,
  table talk, signature) over one catalog.
- `ui/components/AvatarStudio.tsx` — all 22 faces with search, category,
  starred and recently used, plus the two optional layers. It is a **draft**
  editor: nothing is stored until "wear this".
- `ui/components/CosmeticPicker.tsx` — one grid for every category, each tile
  showing its own surface, its rarity and *why* it cannot be worn.

**Unlocks** are `default`, `match-count`, `manual-grant` or `future-store`.
`equipItem` returns `{inventory, ok, reason}` so the screen can say "six cases
to go" instead of swallowing the tap. `future-store` can never be equipped.
`ownedIds` keeps grants for ids the current catalog does not carry (a later
build can reinstate them), while `equipped` is validated strictly: an id that is
not a real item of that category falls back to the category's default, so a
hand-edited store cannot paint a phantom frame.

## 3. The question archive

`ui/screens/ArchiveScreen.tsx` + `ui/components/QuestionSetEditor.tsx` over
`state/questionSets.ts`.

- Exactly three positions per set, always — `QUESTIONS_PER_SET = 3`,
  `normaliseQuestions` pads and truncates. An empty slot stays empty.
- Create, edit, duplicate, archive, make default, delete. Delete refuses the
  last set; the button is disabled rather than destructive.
- Export writes `{format, schemaVersion, exportedAt, sets}`; import accepts only
  that shape, rejects anything that is not three string questions, counts what
  is already present, and **creates new sets** — it never overwrites or merges
  into an existing one.
- Authoring still goes through the existing host intent: this screen writes the
  profile, and `QuestionsScreen` pre-fills from `profileQuestions()`.

## 4. The record

`ui/screens/HistoryScreen.tsx` + `ui/components/HistoryArchive.tsx` over
`state/history.ts`.

- A record holds only what a finished `HostView` could verify: the room pin, the
  moment, the seat's outcome, and — when the host published them — the player
  count, the mode, the winning side, the duration, the name and avatar worn.
  Anything unpublished is `null` and renders as "not recorded", never as zero.
- Statistics derive from those records: games, wins, losses, win rate, current
  and best streak, per-mode counts, average duration. An `unknown` outcome
  breaks a streak rather than extending it.
- **Export is required and implemented** (`exportHistory`), with the file name
  and the share/download fallback in `state/dataExport.ts`.
- Import is validated (`parseHistoryExport`): wrong format and wrong schema are
  refused, a record with no outcome is refused, duplicates are counted, and
  everything imported is flagged `imported` and never presented as a verified
  result.
- Retention is `HISTORY_LIMIT = 200`, stated on the screen, replacing the
  silent fifty-line cap.
- Clearing asks first, in two steps.

## 5. Table talk and letters

- `ChatPanel.tsx` — a wallpaper surface behind both rooms, a reaction tray that
  writes a glyph into the composer, and the player's own signature under their
  own private letters (never on someone else's).
- `EliminationLetter.tsx` — envelope and paper, and a signature under the verdict
  because the verdict is a document addressed to that player.
- `JokerLetter.tsx` — envelope and paper, **never** a signature: the letter is
  addressed to the Joker by the host, and nothing in it may say who wrote it.
  Fold and reopen are unchanged.
- Envelope, paper, wallpaper and hand are all `data-*` attributes whose values
  are catalog ids, never URLs. The stylesheet maps ids to gradients; an unknown
  id simply does not match and the surface keeps its token.

## 6. Settings

`ui/screens/SettingsScreen.tsx` in seven sections: language, appearance,
feedback, accessibility, at the table, data, about.

| Control | Read by |
| --- | --- |
| language | `i18n` + `useSession.setLanguageChoice` |
| theme (dark / light / system) | `applySettings` → `data-dg-theme`; `system` attaches one `matchMedia` listener |
| accent, type size, density | `data-dg-accent`, `data-dg-text-scale`, `data-dg-density` in `styles/app.css` |
| sound, haptics | `ui/feedback.ts`, read per cue |
| reduce motion | `data-dg-motion` **and** `usesReducedMotion()` |
| high contrast, decorative effects | `data-dg-contrast`, `data-dg-decor` |
| confirm before leaving | `LeaveMatchButton`, read at click time |
| show hints | `HomeScreen`'s hub hint |
| every section's reset | its own slice of the settings object |
| data panel | `state/dataExport.ts` (export, preview, merge, scoped resets, confirmed erase) |

Deliberately absent: V1's developer card (it wrote game state from the client)
and any "sync" or "cloud backup" button.

## 7. Visual language, layout, weight

- Noir premium on the existing tokens: lapis, gold leaf, oxblood, ivory; the
  same two palettes, an accent swap instead of a third theme.
- Logical properties throughout (`inset-inline`, `padding-block`,
  `border-start`), so Persian is the same stylesheet turned around.
- Ornament is gradients and borders: no images, nothing to download, and the
  overview of the catalog costs no bytes over a hotspot.
- The five hub screens are lazily imported: a launch downloads the entry chunk
  and the entry stylesheet only, and the dossier loads on the tap that asks for
  it. `scripts/check-budget.mjs` now measures that launch payload (150 KB gz)
  separately from the deferred chunks (40 KB gz together) and the local engine
  (60 KB gz) — the comment, the metric and the promise finally agree.
- Headroom after this work is ~1.5 KB of the launch budget. The known place to
  reclaim more is the V1-era part of the translation corpus (the `ui_*`, `ph_*`
  and `ans_*` families), which ships in the entry chunk although only V1 renders
  it; that is a corpus decision and was deliberately not taken here.

## 8. Language

1102 keys per language, identical in both (`test/locales.test.ts`), including
every cosmetic name and, for the ones that have one, its description — asserted
against the catalog itself in `test/identity-overhaul.test.tsx` so a new item
cannot ship unnamed. Persian follows the house rules in
`docs/LOCALIZATION.md`: ZWNJ, Persian digits, `، ؛ ؟`, تو not شما, no Latin
words outside the allowlist.

---

## 9. §22 checklist — as verified, and nothing more

Ticked means a test or a command in this repository checks it. Unticked means it
does not, whatever the code looks like.

**Profile**
- [x] Profile is visually redesigned as a detective dossier.
- [x] Nickname editing works.
- [x] Existing 22 avatar IDs remain compatible.
- [x] Avatar customization works and persists.
- [x] Frames can be previewed, equipped, and rendered consistently.
- [x] Backgrounds can be previewed and equipped.
- [x] Titles/motto behave honestly and persist.
- [x] Profile preview does not leak private fields (`publicIdentity` is filtered by visibility).

**Questions**
- [x] Multiple question sets are supported.
- [x] Each match preset contains exactly three questions.
- [x] Create/edit/duplicate/delete/archive works.
- [x] Default question set is remembered.
- [x] Existing saved questions migrate without loss.
- [x] Question authoring uses the selected preset.

**History**
- [x] History has a dedicated screen.
- [x] Statistics derive from real records.
- [x] Old history migrates without loss.
- [ ] JSON export works on Android — the code path exists and the web
      fallback is tested; the Android share sheet has not been exercised on a
      device from this environment.
- [x] Export contains no secrets (allowlist asserted field by field).
- [x] Import, if implemented, validates and merges safely.
- [x] Clear-history action requires confirmation.

**Customization**
- [x] Emoji/reaction sets can be selected.
- [x] Chat wallpaper can be previewed and applied locally.
- [x] Envelope styles can be previewed and applied.
- [x] Letter paper styles work.
- [x] Signature can be edited, previewed, enabled, and disabled.
- [x] Existing letter privacy/fold behavior remains intact.

**Settings**
- [x] Settings are organized into meaningful sections.
- [x] Every control has a real effect (the table in §6 above is the contract).
- [x] Settings persist across relaunch.
- [x] Reduced motion is honored.
- [x] High contrast/text scaling are functional if exposed.
- [x] Reset actions are scoped and safe.
- [x] Local data management is transparent.

**Regression**
- [x] English/Persian translation parity passes.
- [x] RTL/LTR tests pass.
- [x] Existing game engine rules are unchanged (no file under `packages/engine-core/` touched).
- [x] Host authority and DTO privacy are unchanged.
- [x] V1 remains untouched (`app/` has no diff).
- [x] CI/test/build gates pass (`scripts/verify-suites.sh`).
- [ ] Android installation and manual QA completed — **no device in this
      environment**; this is an owner action (`docs/OWNER_ACTIONS.md`).
- [x] No fake backend-dependent functionality is presented as working.

---

## 10. Known limits, stated rather than hidden

1. **Nothing is shared yet.** There is no public-profile DTO, so visibility is a
   preview of a ceiling; the screen says so in words.
2. **Cosmetics are local display only.** A reaction is text, a wallpaper is a
   gradient on this device, and a frame is invisible to the other seats.
3. **The record is as good as the host's final view.** Old records that never
   carried a winning side say "not recorded" and count as unfinished business
   rather than as invented results.
4. **Android QA is not claimed.** The Capacitor shell builds and the PWA checks
   pass; nobody has held the phone.
