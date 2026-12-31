# DG-ARENA-TRAIN-03 — Conversations about the evidence

Branch `arena/67bd27cf-detective-genius`, base `7b2b18e` (main after PR #199).
All numbers below were re-derived from the commands listed at the end; nothing is copied from memory.

## What changed in the actual game

The offline campaign interview tab is no longer three fixed facts plus stock place/object lines.

- **Typed disclosure context.** `apps/client/src/campaign/dialogue.ts` turns a speaker's answers into
  `Clause` records (`time|place|object|number|person|denial|other`), each carrying an exact-substring
  `quote`, a `relation` (`testimony|original|shared|public`), an opaque `ref-N` source and a `certain`
  flag (inference vs fact). `buildContext()` returns what the *speaker* may say to *this* listener, what
  is withheld, and what the listener already heard. The listener's own dossier, other seats' private
  notes and the answer key never enter the context.
- **Playable follow-ups.** `case.ts` exposes `leads(speaker)`, `hint(speaker)`, `compare(speaker, kind)`
  and `speak(speaker, action, lead)`. `Campaign.tsx` renders a lead picker, `What stood out?`,
  `Why?`, `Compare`, and `What would you share?`, with a `role="log"` transcript and `<bdi dir="auto">`
  isolation for mixed-script lines.
- **Voluntary hint budget.** One detail per speaker→listener per case, stored in `Case.hints`
  (`speaker>listener` counters) so repeat prompts, reopenings and reloads all hit the same bound; a
  reload that drops the ledger is *stricter*, not looser. Denials and one-word answers are never
  volunteered.
- **Comparison gating.** `Compare` is enabled only when both sides hold a detail of the same kind, and
  returns an empty string otherwise.
- **Answer phase.** `reply()` gained `personal()` for regret / habit / hypothetical / trust, and falls
  back to an honest "I do not know" instead of an unrelated object. Evidence regexes are now limited to
  answerable questions (`what did you see`, `where were you`, …) so `/what|چی/` no longer hijacks
  "Why did you change your mind?".
- **Per-question variation.** Bots draw a different place/object per answer (`at(sites, i+n)`), so two
  questions no longer come back with the identical sentence; templates also collapse `..` from quotes.

## Authored vs learned

| Part | Nature |
|---|---|
| Persona voices (`cautious`/`direct`/`skeptical`), prompts, refusal, compare lines | authored, bilingual, hand-written; not a language model |
| Detail extraction, gating, hint ledger, refs, counterfactual invariance | deterministic code |
| Which clause is a lead | deterministic rule (first concrete, certain, non-denial per kind) |
| Personality vs advantage | personas only change wording; no mechanical advantage is attached to them |

## Transcripts (real campaign output, `npx vite-node scripts/train03-report.mts --md`)

English — case 1, seed 11, peer `zal`:

```
You: What would you share?
zal: My sheet says: I saw a torn map on the floor. Nothing more.
You: Who did you see?
zal: My sheet says: The guard from the station. Nothing more.
You: Why?
zal: Because my sheet says: The guard from the station.
You: About the timing
zal: My sheet says: Just after the bank closed. Nothing more.
```

Persian — same case and seed, peer `tahmineh`:

```
کارآگاه: چی می‌تونی بگی؟
tahmineh: همین: یه دوربین خاک‌گرفته، روی زمین.
تو: کی رو دیدی؟
tahmineh: همین: نگهبان بانک رو دیدم.
تو: از کجا می‌گی؟
tahmineh: توی پرونده‌م نوشته: نگهبان بانک رو دیدم.
```

Every quoted span is an exact substring of the peer's own answer sentence. The full 40-line run is in
the appendix below.

## Counterfactual checks (same seed, identical authorized information)

1. Hidden dossiers + a third-party message change → response unchanged.
   - before: `My sheet says: Behind the pier, just after midnight. Nothing more.`
   - after: `My sheet says: Behind the pier, just after midnight. Nothing more.`
2. Selected visible detail changes → response changes.
   - before: `My sheet says: Behind the pier, just after midnight. Nothing more.`
   - after: `My sheet says: Behind the theatre, just before noon. Nothing more.`

Both are also asserted in `src/test/campaign-dialogue.test.ts` (`counterfactuals`), together with the
compare gate (`Compare` is off when my own first answer holds no detail of that kind).

## Measured behaviour

Harness: `apps/client/scripts/train03-report.mts` — 9 table sizes × 2 languages × 3 seeds = 54 games,
594 interviews, 2372 generated lines.

| Measure | Result |
|---|---|
| Unauthorized disclosure (ref ids, seed, other nicknames in any line) | 0 / 2372 |
| Ungrounded sentences (quote not an exact substring of the answer, or answers mutated) | 0 / 889 quoted |
| Repeated sentences within one interview | 0 / 2372 |
| Hint-budget violations (second voluntary detail for the same pair) | 0 / 594 |
| Voluntary hints delivered vs withheld | 594 / 0 (all pairs had one safe detail) |
| Compare opened | 313 / 1483 attempts (1170 refused, each returning empty text) |
| Personal questions answered relevantly (regret/habit/hypothetical/trust, EN and FA) | 20 / 20 |
| Old-save replay (hint ledger restored) | second hint stays withheld; 19/19 tests |

## Gates

- `npx vitest run` — **403 passed / 36 files**; `npm run test:coverage` — 403 passed, statements 94.03%
  (8798/9356), branches 85.55% (2996/3502).
- `npm run typecheck` clean; `npm run build` exit 0.
- `node scripts/check-budget.mjs` — **PASS**: offline campaign **12220 / 12288 bytes gz** (Campaign JS
  11477 + CSS 743), local engine 45.2 / 60 KB, launch 151.4 / 152 KB, deferred 37.3 / 40 KB.
  The campaign margin is only 68 bytes — any further copy in that chunk needs a matching cut.
- `node scripts/check-local-engine.mjs` PASS (12 sources); `check-parity.mjs` gate OPEN;
  `npm run check:shell` 9 invariants; `npm run check:pwa` 7 invariants;
  `node --test scripts/campaign-lab/*.test.mjs` 47/47; `git diff --check` clean.
- UI-driven games: `campaign-ui.test.tsx` plays a case to a loss (no credit) and solves a seeded deal
  from visible claims alone, unlocking case 2; `campaign-dialogue.test.ts` checks the interview panel in
  jsdom (no `ref-*`, no `seed`, disabled hint button after use, `<bdi>` isolation).

## Known weaknesses

- The campaign chunk sits 68 bytes under budget; Persian copy had to be shortened to fit. Only 12 of the
  20 objects are drawable now (places stayed at 20 so seats stay distinguishable).
- Denial clauses are never offered as leads, so a pure negation answer is visible in the excerpts but
  cannot be picked as a follow-up.
- Bots' answers to *engine-assigned* questions are still template sentences; only their wording varies.
  Grounding is exact, but the sentences are not "natural testimony" in the linguistic sense.
- Compare coverage is low (313/1483) because it requires my own first answer to share a detail kind.
- No browser/device verification was possible in this sandbox (no Chromium, no Android tooling), so
  360×740 layout, real RTL rendering, screen-reader order and long-quote wrapping are **unverified**;
  jsdom checks roles/labels only.

## Reproduce

```
cd apps/client && npx vitest run && npm run test:coverage && npm run build \
  && node scripts/check-budget.mjs && npx vite-node scripts/train03-report.mts --md
```

## Appendix — full generated run (case 1, seed 11)

## English (en) · case 1 · seed 11

```
  You: What would you share?
  rudabeh: I saw a blue pen on the floor. — or so I remember it.
  You: Who did you see?
  rudabeh: The guard from the gallery. — or so I remember it.
  You: Why?
  rudabeh: I could be wrong. My note says The guard from the gallery.
  You: About the timing
  rudabeh: Just after the station closed. — or so I remember it.
  You: Why?
  rudabeh: I could be wrong. My note says Just after the station closed.
  You: What would you share?
  zal: My sheet says: I saw a torn map on the floor. Nothing more.
  You: Who did you see?
  zal: My sheet says: The guard from the station. Nothing more.
  You: Why?
  zal: Because my sheet says: The guard from the station.
  You: About the timing
  zal: My sheet says: Just after the bank closed. Nothing more.
  You: Why?
  zal: Because my sheet says: Just after the bank closed.
  You: What would you share?
  tahmineh: Here it is: I saw a dusty camera on the floor.
  You: Who did you see?
  tahmineh: Here it is: The guard from the bank.
  You: Why?
  tahmineh: It is written in my sheet: The guard from the bank.
  You: About the timing
  tahmineh: Here it is: Just after the café closed.
  You: Why?
  tahmineh: It is written in my sheet: Just after the café closed.
```

## Persian (fa) · case 1 · seed 11

```
  کارآگاه: چه چیزی می‌تونی بگی؟
  rudabeh: یه خودکار آبی، روی زمین. — یا حداقل این‌طور یادمه.
  تو: کی رو دیدی؟
  rudabeh: نگهبان گالری رو دیدم. — یا حداقل این‌طور یادمه.
  تو: از کجا می‌گی؟
  rudabeh: شاید اشتباه باشم. یادداشتم می‌گه: نگهبان گالری رو دیدم.
  کارآگاه: چه چیزی می‌تونی بگی؟
  zal: پرونده‌م می‌گه: یه نقشهٔ پاره، روی زمین. نه بیشتر.
  تو: کی رو دیدی؟
  zal: پرونده‌م می‌گه: نگهبان ایستگاه رو دیدم. نه بیشتر.
  تو: از کجا می‌گی؟
  zal: چون پرونده‌م می‌گه: نگهبان ایستگاه رو دیدم.
  کارآگاه: چه چیزی می‌تونی بگی؟
  tahmineh: همین: یه دوربین خاک‌گرفته، روی زمین.
  تو: کی رو دیدی؟
  tahmineh: همین: نگهبان بانک رو دیدم.
  تو: از کجا می‌گی؟
  tahmineh: توی پرونده‌م نوشته: نگهبان بانک رو دیدم.
```
