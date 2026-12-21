# Contributing to Detective Genius

This file is the shortest path from "I want to change something" to "it is
merged and the change is provable". The project's rules are strict on purpose:
it is a game whose rules were once duplicated in two places and quietly drifted
apart, and most of what follows exists to stop that happening again.

If you only read one section, read [The five rules](#the-five-rules).

---

## The five rules

1. **The rules live in exactly one place.** Game logic is
   `packages/engine-core` (Kotlin). The React client, the WebView shell and the
   docs may *describe* a rule; nothing else may *compute* one. The client cannot
   re-derive `maxMistakes`, an elimination, a threshold or a winner — even when
   it would be three lines. `apps/client/src/test/no-rules.test.ts` fails the
   build if rule logic appears in client source.
2. **Nothing is "supported" until a check has actually run.** A claim in a doc,
   an issue or a commit message must name the command that proves it, and the
   command must have been run. If it cannot be run here (a phone-only check, an
   App Store submission), say so and file it as an owner action instead of
   implying it is done.
3. **V1 is frozen.** `app/src/main/assets/www/index.html` and the Kotlin shell
   that wraps it are a shipped product. They may be changed only when a
   milestone explicitly says so, and never in a way that removes the ability to
   build the APK (`./build-apk.sh`).
4. **Pass-the-phone is preserved.** Any V2 feature must keep working on one
   device passed around a table. A feature that only works with N devices on a
   network is a different feature, not an upgrade.
5. **One language at a time, 100% of it.** Persian mode is 100% Persian, English
   mode is 100% English — visible text *and* `aria-label`s. No fallback language
   is configured on purpose: a missing key must be loud.

---

## Layout

| Path | What it is | Can I change it? |
| --- | --- | --- |
| `packages/engine-core/` | Canonical game rules and protocol types (Kotlin Multiplatform) | Yes — this is where rules change |
| `networking/` | Host server (`EmbeddedHttpServer`), discovery beacons, client protocol | Yes, with tests |
| `apps/client/` | V2 React + TypeScript client (Android/iOS/web shell via Capacitor) | Yes |
| `app/` | V1 Android shell, WebView bridge and the shipped `index.html` | **Frozen** (rule 3) |
| `design-system/` | Theme/colour resources compiled into the V1 APK | Careful — the build needs it |
| `prototypes/` | Reproducible experiments (e.g. the LAN join harness) | Yes; outside CI by design |
| `tests/` | JavaScript suites: jsdom engine tests, PWA browser tests | Yes |
| `docs/` | Decisions, audits, runbooks, the issue register | Yes — and expected |

`docs/architecture/SYSTEM_OVERVIEW.md` describes what actually exists.
`docs/architecture/API_CONTRACTS.md` describes the wire. `docs/KNOWN_ISSUES.md`
is the authoritative issue register: if an issue and the register disagree, the
register wins.

---

## Build and test

Everything below runs on Linux, macOS or WSL. Nothing needs Android Studio
unless you are running the APK on a device.

```bash
# Everything: Kotlin suites, JavaScript suites, client tests, checks
scripts/verify-suites.sh

# Kotlin only (engine + networking + the HTTP server tests)
scripts/verify-suites.sh --kotlin

# V2 client
cd apps/client
npm ci
npm run typecheck        # strict, exactOptionalPropertyTypes
npm test                 # 82 tests: language purity, no-rules guard, screens
npm run test:coverage    # same, with the thresholds CI gates on
npm run build            # tsc + vite + precache manifest
node scripts/check-budget.mjs
npm run check:shell      # package id, cleartext policy, no committed keys
npm run check:pwa        # manifest, icons, no API caching

# V1 APK (frozen, must keep building)
./build-apk.sh           # writes into release/ — `git checkout -- release/` afterwards
```

The Kotlin suites are `fun main()` programs, not JUnit, because this repository
has no Maven or Gradle. Their assertions throw and the process exits non-zero;
`scripts/verify-suites.sh` is the single command CI gates on. Adding a suite
means adding a `run_kotlin_suite` line there.

### Running the app

- **Web/PWA:** `cd apps/client && npm ci && npm run dev`, then open the printed
  URL. The web build has no multiplayer (ADR-0009) — do not add the join UI to it.
- **Android shell:** `npm run build:shell` (sets `VITE_LAN_JOIN=true`), then
  `npx cap sync android` and build from `apps/client/android`.
- **V1 APK:** `./build-apk.sh`; install `release/DetectiveGenius-debug.apk` with
  `adb install -r`. The build is reproducible — two runs produce a byte-identical
  unsigned artifact; if that stops being true, that is the bug.

---

## Adding a string

Both locale files, always, in the same commit:

```text
apps/client/src/i18n/locales/en.json
apps/client/src/i18n/locales/fa.json
```

- Keep the same interpolation placeholders in both (`{{count}}`, `{{round}}`);
  a test fails if they differ.
- Never write a rule as code inside copy (`ceil(N/2)`, `0.25 * N`). Say it in
  words: "half the players, rounded up". A test fails on the symbols.
- Never put markup in copy (`<br>`); the renderer treats strings as text.
- Persian strings may contain a short allowlisted set of Latin tokens (protocol
  names, acronyms, proper nouns) declared in `apps/client/src/test/locales.test.ts`.
  Adding one is a deliberate edit to that list.
- Numbers are formatted, not interpolated raw: use `formatNumber` /
  `formatDuration` from `apps/client/src/i18n/format.ts` so Persian mode shows
  Persian digits.

## Changing a rule

1. Change `packages/engine-core` and its tests (`EngineTestSuite`). Nothing else.
2. If the change is player-visible, update the corresponding copy in *both*
   locale files, in prose.
3. If the wire changes, update `docs/architecture/API_CONTRACTS.md` in the same
   commit and add a case to the relevant suite (`NetworkTestSuite`, or
   `HttpServerTestSuite` if the HTTP surface moved).
4. If it changes what the V1 host sends, check
   `apps/client/src/transport/HttpPollTransport.ts` still parses both shapes —
   V1's state uses `realPlayers`/`currentRound`, the Kotlin server's uses
   `players`/`round`.

## Changing the transport contract

`MatchTransport` in `apps/client/src/transport/types.ts` is implemented by the
HTTP transport and by `InMemoryTransport` (tests/dev replay). Adding a method to
the interface means implementing it in both, and it must be something the screens
can *display* rather than interpret — link health is a status, not a decision.

---

## Evidence, and how to write a commit

A commit that claims something must carry the proof:

```text
fix(networking): honour a client-supplied playerId at /api/join

ENG-2. `/api/join` assigned `p_<timestamp>` and ignored what the caller sent, so
a caller that kept its own id changed nothing on every action while still
receiving 200 OK. The server now adopts a well-formed id, which is what makes
rejoin-after-kill possible (CLI-2), and answers 409 UNKNOWN_PLAYER for an action
from an id it does not know. The action is still queued for that case: V1's host
UI can send one before it has polled, and V1 is frozen.

Verified:
  scripts/verify-suites.sh --kotlin
    PASS engine / PASS network / PASS http-server (4 new cases, real HTTP)
```

Rules for the message body:

- Name the register item (`ENG-2`, `CLI-7`, …) and the file paths.
- State what was **not** done, and why, if a reader could reasonably assume it.
- Paste the command you ran and its result. "Tests pass" alone is not evidence.
- Do not claim a device check you did not perform.

## Pull requests

- One concern per PR. A PR that fixes a bug and reformats a file will be asked
  to split.
- CI must be green: `verify-suites`, the client job (typecheck, tests, coverage
  thresholds, audit of shipped dependencies, build, budget, shell and PWA
  invariants), the signing dry-run, and the gitleaks scan.
- If the change makes a documented statement false, update the document in the
  same PR. Stale docs are treated as bugs here.
- If the change closes a register item, move it in `docs/KNOWN_ISSUES.md` with
  today's date and the evidence line, and add its issue number to
  `docs/qa/issue-closures.tsv` so the closure is applied when it merges.

## Decisions

Architecture decisions are recorded as ADRs under
`docs/architecture/decisions/`. A decision that changes the plan (a milestone
being re-scoped, a target being dropped) needs an ADR, not a comment in a PR.
When a decision is genuinely the owner's — money, signing keys, device purchases,
a platform commitment — it belongs in `docs/OWNER_ACTIONS.md`, not in a code
review.
