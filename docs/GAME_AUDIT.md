# The game, audited — what a player meets, and what it costs

**Project:** Detective Genius (کارآگاه نابغه) — V2 client (`apps/client`) on top of the frozen V1 APK
**Scope:** the experience from a cold launch to a finished case, in both languages, on one phone and across a network
**Date:** 2026-12-30 · pass 1
**Base:** `f985fc1` (= `main` before this pass; the six items below were written against it)
**Companions:** `docs/ENGINEERING_AUDIT.md` (rules, security, concurrency), `docs/ONLINE_BACKEND_AUDIT.md` (the service), `docs/qa/PARITY_MATRIX.md` (per-flow grade)

---

## 1. How this audit was done, and what it is not

Three kinds of statement appear below, and they are labelled because they do not carry the same weight:

| Label | Means | Example |
|---|---|---|
| **measured** | A command in this repository produced the number, and it is reproducible | "launch payload 149.1 KB gz" from `node scripts/check-budget.mjs` |
| **read** | Followed in source, at a named path, by eye | "the client derives no rules" from `transport/hostApi.ts` |
| **inferred** | Judgement about how it will feel or behave that no test here can settle | "a native picker feels like a form, not a game" |

This is **not** a device session. Nothing below was played on a phone: parity stands at 0 of 31 flows
executed on hardware (`V-2`), so every "it works" here means "CI proves the mechanism", never "a person
used it". It is also not a rules audit — the rules live in `packages/engine-core` and were audited
separately; this pass only asks what the player sees and what it costs to show them.

---

## 2. Verdict

The game is **mechanically complete and experientially under-built**. A case can be seated, dealt,
questioned, answered, accused and finished — offline on one phone, over a LAN, or through a server you
run. What it could not do, before this pass, was *feel* like a detective game rather than a form: it
opened straight into a hub with no word about who you are, it asked for a case in a native picker, it
moved between screens by teleporting, it offered a language switch on eleven screens and a light/dark
switch on eleven more, and it handed a first-time player an empty three-field question form.

Eleven findings were fixed in this pass: six about feel and onboarding (UX-01…06), one localisation
defect (I18N-03), one accessibility contract written down and enforced (A11Y-01), and both documentation
defects (DOC-01, DOC-02). Six remain open and are named here rather than closed by assertion — the two
that matter most are `PAR-1` (no device session) and `SEC-01` (the V1 signing key is compromised and
still in the tree).

---

## 3. Findings

| ID | Area | Severity | Finding | Evidence | Status |
|---|---|---|---|---|---|
| **UX-01** | Feel | **High** | Clicking a choice opened the operating system's picker. Five `<select>` elements — two in the case board ("will type", "will target"), one in chat ("to whom"), one in pass-the-phone seating, one in the online door (room capacity) | `git grep -c "<select" HEAD -- apps/client/src/ui` → `ChatPanel.tsx:1`, `InvestigationScreen.tsx:2`, `LocalScreen.tsx:1`, `OnlineScreen.tsx:1` | **Fixed.** `ui/components/ChoiceDrawer.tsx` — an in-theme drawer that rises from the bottom edge, keeps the game's paper and ink, dims the table behind it, and implements the listbox keyboard contract (↓ ↑ Home End Enter Space Escape, Tab held inside, focus returned to the trigger on close). Native select is used nowhere in `ui/` |
| **UX-02** | Feel | **Medium** | Two pieces of state had a second home. `LanguageSwitch` and `ThemeToggle` were rendered by twelve screens, including every public one — two places for the same fact is one place for it to disagree | `git grep -l "LanguageSwitch\|ThemeToggle" HEAD -- apps/client/src` → 12 files | **Fixed.** Both components deleted; the switch and the palette live in Settings alone (`ui/screens/SettingsScreen.tsx`). `LANG-1` evidence re-pointed. A test now asserts a running case offers neither |
| **UX-03** | Feel | **Medium** | No transition between sectors. `App.tsx` swapped screens by `switch`, so the lobby, the board and the verdict appeared in one frame — no sense of arriving anywhere | `App.tsx` at `f985fc1`: no keyed wrapper, no transition class; `app.css` had none | **Fixed.** `ui/components/ScreenStage.tsx` keys the screen so each entry plays one 220–260 ms move (`dg-sector-slide`, `dg-sector-open`); `prefers-reduced-motion` collapses it to a short fade |
| **UX-04** | Onboarding | **High** | Nothing asked who you are. The rules cards ended at the hub, the language was a header switch you had to notice, and the hand that evidence is set in was only discoverable two levels deep in the studio. A first case could start with a player who had never chosen either | `App.tsx` `initialScreen()` at `f985fc1` → `'onboarding'` then `'home'`; no setup flag in `state/` | **Fixed.** `ui/screens/SetupScreen.tsx` between rules and hub: language first, then the hand (`setup.ts`, key `dg:v2:setup`). Always skippable ("later"), re-runnable from Settings — a setup screen that can trap you is a bug. Parity row `SETUP-1` |
| **UX-05** | Onboarding | **Medium** | A new player met three empty fields. The first question anyone writes is the hardest one to think of; the form offered no examples and the archive was empty | `ui/screens/QuestionsScreen.tsx` at `f985fc1`: three editable slots, no suggestions | **Fixed.** Ten suggested questions per slot, in both languages (`state/suggestedQuestions.ts`, `suggest_q_1…10`), opened in the same drawer as every other choice. They fill a slot, never send one |
| **UX-06** | Cost | **Medium** | The first case was paid for at launch. Every screen, including the board and the lobby, was in the launch chunk; adding a feature pushed the payload past its budget (155.9 KB gz measured) | `node scripts/check-budget.mjs` before → `FAIL: the launch payload is 155.9 KB gz, over the 152 KB budget` | **Fixed.** Setup, the match screens (lobby, questions, investigation), the verdict, pass-the-phone seating and the hub's shelves load with the case. Launch **149.1 KB of 152**, deferred **36.1 KB of 40** — both budgets pass, none widened |
| **I18N-03** | Localisation | Low | One key had two spellings. `online_capacity_label` duplicated `desk_capacity`, so one string had two sources | `i18n/locales/{en,fa}.json` at `f985fc1` | **Fixed.** Removed from both; the door uses `desk_capacity`. Key sets stay identical at **1225** each |
| **A11Y-01** | Accessibility | **High** | Choices were native controls, so the keyboard and screen-reader contract was the OS's. Replacing them with custom UI means re-earning it | — | **Addressed.** Drawer: `role="button"` trigger with `aria-haspopup`/`aria-expanded`/`aria-labelledby`, `role="listbox"` with `aria-activedescendant`, options as `role="option"` with `aria-selected`, `aria-hidden` veil, focus moved synchronously (a `requestAnimationFrame` version dropped the first keypress — do not reintroduce it). Setup choices carry `aria-pressed`; steps carry `aria-current`. Still owed: an automated `axe` pass (see §6) |
| **DOC-01** | Docs | Low | `windows-server/README_SERVER.md` line 5 was the string `undefined` — a template placeholder that shipped as prose | `sed -n '5p' windows-server/README_SERVER.md` at `f985fc1` | **Fixed**, and the file now ends where its text ends |
| **DOC-02** | Docs | Low | The front pages drifted from the tree. `README.md` claimed 1135 translation keys (actual 1225) and "0 of 26 flows" (actual 31 rows) | `python3 -c "len(json.load(…))"`; `node scripts/check-parity.mjs` | **Fixed** in `README.md`, `README.fa.md`, `RELEASE_NOTES.md` — every number replaced with the measured one |
| **PAR-1** | Verification | **High** | No flow has been played on a phone. 0 of 31 rows executed on hardware; 20 partial, 10 verified in CI, 1 missing | `node scripts/check-parity.mjs` | **Open, tracked.** One session with `docs/qa/PARITY_RUNBOOK.md` closes it. Until then nothing may describe V2 as a replacement for V1 |
| **SEC-01** | Security | **Critical** | The V1 release keystore is committed and its password is in `build-apk.sh` and `app/build.gradle.kts`. The signing identity must be treated as compromised | `docs/architecture/PHASE_0_AUDIT.md` §8 | **Open, owner decision.** Play App Signing enrolment plus upload-key rotation. Not addressable by a commit; restated here because an audit that omits the worst finding is not an audit |
| **CLI-1** | Structure | Low | No router: three dozen screens switched by one `switch`. Fine at this size, wrong for deep links | `App.tsx` | **Open, accepted.** Revisit before deep links or per-screen URLs |
| **RESUME-1** | Resilience | **Medium** | A killed on-device host has no store of its own, so a case dies with the process. The online door *does* resume its seat (one tab-scoped record, deleted on leave) | `state/onlineResume.ts`; `docs/KNOWN_ISSUES.md` | **Open, tracked** |
| **TEST-06** | Tests | Low | Coverage is uneven under the global floor: the weakest branch ratios are `config.ts` 16.7%, `state/setup.ts` 50.0%, `IdentityCard.tsx` 55.0%, `i18n/index.ts` 57.1%, `state/online.ts` 70.6% | `coverage/lcov.info`, computed per file | **Open, triaged.** Global floor is met (84.29% of branches); these five are the next honest targets, and the new setup store is on the list |
| **PERF-02** | Performance | Low | The payload is measured; the *experience* of it is not. No budget covers first-paint on a low-end phone or the cost of a sector transition on a throttled CPU | — | **Open.** Needs a device (same session as `PAR-1`). No claim is made either way |

---

## 4. What the audit confirmed (and how)

These are the parts that needed no change. Each was checked, not assumed.

- **The rules have exactly one home.** The client derives nothing: `transport/hostApi.ts` parses facts and
  comments the boundary explicitly, `transport/types.ts` names `packages/engine-core` as the single
  implementation, and `engine/localEngine.ts` is that engine compiled to JavaScript. **read.**
- **Offline and online play are the same game.** Both transports produce the same projections; the
  local path runs the same engine that CI exercises against the server. **read** + `node scripts/check-local-engine.mjs`.
- **No client-side game clock.** `setInterval` appears once, in `state/online.ts`, and refreshes
  credentials — not rounds. Deadlines arrive from the host. **read** (`grep -rn "setInterval|Date.now()"`).
- **No rule formula in copy.** `src/test/persian.test.ts` and `src/test/locales.test.ts` enforce identical
  key sets and placeholder parity in both languages; the house-style gate checks half-spaces, digits and
  punctuation. **measured** (`340 passed`).
- **The engine stays inside its budget.** 45.2 KB gz of 60 KB, unchanged by this pass. **measured.**
- **Nothing secret is in the ship.** `scripts/check-secrets.sh`: 5 known findings, all waived and
  unexpired. **measured.**
- **The V1 freeze still holds.** `scripts/phase-m8-retire-v1.mjs --rehearse`: 11/11 assertions. **measured.**
- **No dead components.** Every file under `ui/` is referenced somewhere; deleting the two toggles left no
  dangling import. **measured** (reference count per component).
- **No stray debug.** Zero `console.log`/`console.debug` and zero `TODO`/`FIXME` outside tests.
  **measured.**

---

## 5. Measurements after this pass

| Measure | Result | Gate |
|---|---|---|
| Client tests | **340 passed**, 28 files | must pass |
| Coverage | statements **93.63%**, branches **84.29%**, functions 82.55% | branches ≥ 84% ✅ |
| Launch payload | **149.1 KB gz** | ≤ 152 KB ✅ |
| Deferred chunks | **36.1 KB gz** | ≤ 40 KB ✅ |
| Engine chunk | **45.2 KB gz** | ≤ 60 KB ✅ |
| `tsc --noEmit` | clean | required |
| PWA invariants | 7/7 | required |
| Shell invariants | 9/9 | required |
| Parity rows | 31 · 0 device · 20 partial · 10 CI · 1 missing · self-test 10/10 | gate open, honest |
| Secrets | 5 waived, none unexpired | required |
| M8 rehearsal | 11/11 | required |
| Translation keys | 1225 per language, identical sets | required |

---

## 6. The next five things, in order

1. **`PAR-1` / `V-2`** — one device session from `docs/qa/PARITY_RUNBOOK.md`. It closes the device gate,
   the side-by-side install claim, and `PERF-02`'s evidence in one sitting, and it is the only finding here
   that no commit can close.
2. **`SEC-01`** — rotate the signing identity. Owner decision, already flagged; every release until then
   carries a compromised key.
3. **`axe` in CI** — `A11Y-01` re-earned the drawer's contract by hand; a runner would keep it earned.
   One dependency, one test file, no gate widened.
4. **`RESUME-1`** — the last V1 flow V2 has not rebuilt. The store already exists for the online door;
   the on-device host needs the same idea around `EngineSnapshot`.
5. **`TEST-06`** — lift `state/setup.ts` and `IdentityCard.tsx` past the floor, then `config.ts`.

---

## 7. What this pass does not claim

- Not a release. Nothing here was published, tagged or uploaded; the V1 1.0.1 artifacts are untouched.
- Not a phone run. Every ✅ above is a CI check, and `PAR-1` is the row that says so in public.
- Not a redesign of the rules. The engine is the same engine; no rule, threshold or count changed.
- Not a measurement of feel. UX-01…05 are judgement, labelled as such: the drawer, the transition and the
  setup step exist because a form is not a game, and only a person on a phone can say whether it worked.
