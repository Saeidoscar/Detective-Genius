# Gameplay Upgrade — Audit, Impact Map & Implementation Record

**Source spec:** `Detective_Genius_Gameplay_Upgrade.md` (owner upload, §1 guess economy,
§2 handwriting clues, §3 evidence escrow, §4–6 testing / rollout / DoD).
**Branch:** `arena/f3a1f4df-detective-genius`, cut from `main@d4de82c`.
**Rule:** the spec's implementation order is *audit → implement → test → review*. This file
is the audit; it also records what this branch actually shipped and what it deliberately
did not, because the spec forbids claiming completion without evidence and forbids
silently redesigning preserved rules.

---

## 0. Status at a glance

| Spec section | Status on this branch | Where |
|---|---|---|
| §1 Guess economy | **Implemented** (engine + wire + protocol + UI + tests) | §2 below |
| §1.4 Remove tiered / fixed-three constants | **Implemented** (flat `+1`, legacy constants deleted) | §2.3 |
| §2 Handwriting fonts | **Not implemented** — audit, impact map and blocking decisions only | §3 below |
| §3 Evidence escrow | **Not implemented** — audit, impact map and blocking decisions only | §4 below |
| §4 Unit / regression / security tests | **Implemented for §1**; §2/§3 tests follow their features | §6 |
| §5 Migration notes / rollback | **Written** | §7 |
| §6 Owner approvals | **Outstanding — listed in §5; release is blocked on them** | §5 |

Nothing in §2/§3 was half-built: no dead code, no flag that pretends a feature exists.
Both are gated behind owner decisions that the spec itself marks as open (font pool
licensing, escrow copy-vs-transfer, Joker eligibility), so building them first would
have meant guessing the answers and then rebuilding.

---

## 1. Audit — what the code does today

The engine in `packages/engine-core` is the single authority: the pass-and-play host,
the LAN host (`networking/`) and the online server (`backend/`) all run the same
`DetectiveGameEngine` instance, and the browser client holds no rule at all
(`apps/client/src/test/no-rules.test.ts` enforces that). So a rule change belongs in the
engine, and every surface follows.

### 1.1 Guesses, as implemented before this branch

| # | Rule | Where it lived | Before | Spec |
|---|---|---|---|---|
| 1 | Which allowance rule is dealt | `DetectiveGameEngine.kt:55` `ruleSetVersion` | **defaulted to `V1_CLASSIC`**, and nothing ever passed another value — the JS bridge, the LAN host and the online server all construct the engine without it | V2 proportional |
| 2 | Base allowance formula | `ValidationRules.calculateBaseAllowedWrongGuesses` | `V1_CLASSIC = 2` (flat), `V2_PROPORTIONAL = (N+3)/4` | ⌈N/4⌉ **+ 1** |
| 3 | Elimination boundary | `MysteryValidator.kt:91` | `newMistakes >= totalMistakeAllowance` | tolerated = ⌈N/4⌉+1, eliminated past it |
| 4 | Seeded allowance | `DetectiveGameEngine.startGame` | `calculateEliminationMistakeThreshold(N)` = base + 1 | `calculated + free` |
| 5 | Joker reward | `DetectiveGameEngine` (correct ID) | tiered `min(3, max(1, (N+7)/8))` → 1 at N=4..8, 2 up to 16, 3 at 18..20 | flat **+1**, once per detective per match |
| 6 | Wrong Joker ID | same | first wrong → `bonusMistakeAllowance = 0`; second → eliminated | explicit forfeiture of the reward, ordinary allowance intact |
| 7 | Ledger on the wire | `ProtocolDtos`, `WireEncoding` | `baseMistakeAllowance`, `bonusMistakeAllowance`, `remainingMistakes` | initial / reward / remaining / mistakes / wrong IDs / solved / version |
| 8 | Defaults | `DomainModels.kt:156`, `ProtocolDtos.kt` | `ordinaryMistakeAllowance = 3`, `remainingMistakes = 3`, `?: 3` ×3 | no fixed three anywhere |
| 9 | Unused legacy constants | `ValidationRules.kt:14-15` | `MAX_TOLERATED_MISTAKES = 2`, `ELIMINATION_MISTAKES_THRESHOLD = 3` | delete |

**The fixed-three the spec complains about was real, and row 1 is why.** The V2 formula
existed, was unit-tested (`testV2ProportionalWrongGuessAllowanceAcrossAllPlayerCounts`
passed a V2 argument the application never passed), and was never wired: every shipped
match ran `V1_CLASSIC`, i.e. a flat two tolerated mistakes at every table size — eliminated
on the third wrong guess whether there were four players or twenty. The spec's own
description of the current behaviour ("a fixed three guesses irrespective of player count")
matches the shipped engine exactly.

So the practical change is this table, not a uniform loosening:

| N | 4 | 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20 |
|---|---|---|---|---|---|---|---|---|---|
| tolerated before (V1 flat) | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| tolerated now (⌈N/4⌉+1) | **2** | **3** | **3** | **4** | **4** | **5** | **5** | **6** | **6** |
| dies on wrong guess before → now | 3rd → 3rd | 3rd → **4th** | 3rd → **4th** | 3rd → **5th** | 3rd → **5th** | 3rd → **6th** | 3rd → **6th** | 3rd → **7th** | 3rd → **7th** |

Four seats is unchanged — which is a useful cross-check, because the spec's table gives
`initial = 2` at N=4 and that is exactly what the old fixed rule delivered there. Larger
tables gain room in proportion. This is the balance change the owner is asked to confirm
(ORD-03); `ValidationRules.FREE_ALLOWANCE = 0` reverts to ⌈N/4⌉ if the proportional part is
wanted without the extra mistake.

### 1.2 What the spec's ledger already had, and what it did not

Already true before this branch, verified in the engine (not re-implemented):

- N frozen at match start (`originalPlayerCount`, captured in `startGame`).
- The Joker never guesses (`submitGuess` rejects him) and never accrues mistakes.
- Rejections are free: `InvalidSubmission` (wrong phase, unknown player), `PlayerEliminated`
  and `AlreadySolved` return before any counter is touched.
- No reset at round boundaries: `onRoundTransition` rewrites `solvedChallenges` for
  qualification but never the mistake ledger.
- No mutation after terminal state: `submitGuess`/`submitJokerIdentification` require
  `GamePhase.INVESTIGATION`; `FINISHED` rejects.
- One authoritative ledger per detective: `PlayerProgress` in the engine's locked state;
  the client receives a projection and is re-read on every state push.

Genuinely missing, added by this branch: the reward-once guard, explicit forfeiture,
"tolerated vs fatal" arithmetic on the wire, and a maximum an observer can check.

### 1.3 Where the old numbers leaked out of the engine

- `DomainModels.PlayerProgress.ordinaryMistakeAllowance = 3` and
  `ProtocolDtos.ClientPlayerViewDto.baseMistakeAllowance/remainingMistakes = 3` — the
  "fixed three" as a *default*, which is what any projection bug would have fallen back to.
- `DetectiveGameEngine.createClientView` `?: 3` fallbacks (three of them).
- `backend/server/…/match/SnapshotCodec.kt` — the online server snapshots `PlayerProgress`
  to PostgreSQL; the field had to be reinterpreted, not just renamed.
- `apps/client/src/ui/screens/InvestigationScreen.tsx:207` printed `remainingMistakes` with
  no denominator, so "2" could mean "two left of two" or "two left of three".
- Legacy V1 copy (`ui_allowed_mistakes_g_ceil_0_25_n_a_detective`, `ui_mistakes_0_3`,
  `ui_correct_guess_bonus_mistake_credit_first_m`) describes the old arithmetic. Those keys
  belong to the frozen V1 artifact (`scripts/build-apk.sh` must still reproduce it
  byte-for-byte), so they are **not** edited; V2 screens carry their own strings (§2.5).

---

## 2. Implemented — the guess economy (§1)

### 2.1 The rule, as code

`ValidationRules` now states the spec's three quantities instead of hiding them inside a
threshold helper:

```kotlin
const val FREE_ALLOWANCE = 1          // the spec's one free mistake
const val JOKER_REWARD = 1            // flat, once per detective per match
fun calculateCalculatedAllowance(n) = (n + 3) / 4        // ⌈N × 0.25⌉
fun calculateInitialAllowance(n)   = calculateCalculatedAllowance(n) + FREE_ALLOWANCE
fun calculateMaximumAllowance(n)   = calculateInitialAllowance(n) + JOKER_REWARD
```

**`ruleSetVersion` now defaults to `V2_PROPORTIONAL`** (row 1 above): the engine that ships
is the engine the tests describe. `V1_CLASSIC` survives only as an explicit opt-in, which
nothing in the repository passes.

`calculateEliminationMistakeThreshold(n)` remains as the boundary an *observer* reasons
about (initial + 1: the guess that kills) and `calculateBaseAllowedWrongGuesses` remains
for the V1-compatibility call sites; both are derived from the constants above so the two
names cannot drift apart again.

### 2.2 Ledger semantics (per detective, authoritative)

| Field | Meaning |
|---|---|
| `ordinaryMistakeAllowance` | initial **tolerated** mistakes = ⌈N/4⌉ + 1 |
| `bonusMistakeAllowance` | total reward granted this match (0 or 1) |
| `forfeitedAllowance` | reward explicitly forfeited by a first wrong Joker ID |
| `ordinaryMistakesUsed` | wrong ordinary guesses actually charged |
| `jokerIdentificationFailures` | wrong Joker IDs (0, 1, then elimination) |
| `jokerRewardGranted` | makes "+1 once per match" enforceable, not merely intended |
| `totalMistakeAllowance` | `ordinary + bonus − forfeited` |
| `remainingMistakes` | `max(0, total − used)` — tolerated mistakes still unused |
| `isOnLastChance` | `remaining == 0 && !eliminated` (the next mistake is fatal) |

Elimination is `newMistakes > totalMistakeAllowance` (strictly greater), so a detective
with 2 tolerated mistakes survives two and is eliminated on the third, exactly as §1 says.
Joker immunity is untouched: he has no ledger arithmetic path at all.

### 2.3 Removed

- The tiered reward `min(3, max(1, (N+7)/8))` — replaced by the flat constant. This also
  re-aligns the code with `docs/gameplay/OPEN_RULE_DECISIONS.md` ORD-01, which already
  recorded "+1" as the active baseline and the 1/2/3 scaling as *proposed, not approved*.
- `MAX_TOLERATED_MISTAKES` / `ELIMINATION_MISTAKES_THRESHOLD` (V1 leftovers).
- The `?: 3` projection fallbacks; the projection now reads the ledger it was given.

### 2.4 Forfeiture, made explicit

First wrong Joker ID no longer zeroes a counter anonymously; it moves the granted reward
into `forfeitedAllowance` (badge notices read "reward forfeited" instead of "bonus: 0").
The ordinary allowance is never touched — §1 keeps the existing Joker-ID penalty, and
`CANONICAL_RULES.md` §6 already said "base allowances remain intact".

### 2.5 Surfaces that had to follow

| Surface | Change |
|---|---|
| `core/protocol/ProtocolDtos.kt` + `WireEncoding.kt` | ledger sent as `ordinaryMistakesUsed`, `baseMistakeAllowance` (tolerated), `bonusMistakeAllowance`, `forfeitedAllowance`, `remainingMistakes`, `maximumMistakeAllowance`, `jokerRewardGranted` |
| `backend/…/SnapshotCodec.kt` | persists the two new fields; `CURRENT_PROTOCOL_VERSION` bumped to 3 because the *rules* changed (the codec's own comment: "a change to the rules bumps the protocol version"), so a snapshot taken under the old economy is refused with `SnapshotRejected` instead of resuming under arithmetic it was not written for |
| `apps/client/src/transport/onlineApi.ts` | `ONLINE_PROTOCOL = 3`, so a stale cached client is told to reload instead of mis-rendering the ledger |
| `apps/client/src/transport/hostApi.ts` | parses the new fields; no arithmetic |
| `InvestigationScreen` | "Mistakes left 2 of 2" plus a last-chance line when `isOnLastChance`; reward/forfeiture lines |
| `i18n` en + fa | new keys, same key count per language |
| `Rulebook.kt` (JS bridge) | `initialAllowance(n)`, `maximumAllowance(n)`, `jokerReward()` so the rules screen prints engine numbers rather than a copy |

The client still computes nothing: it prints `remainingMistakes` and
`maximumMistakeAllowance` and says "last chance" from `isOnLastChance`.

---

## 3. Not implemented — handwriting clues (§2)

### 3.1 Impact map (what it would touch)

| Area | Files | Work |
|---|---|---|
| Profile + persistence | `core/model/DomainModels.kt` (`PlayerProfile`/prefs), `apps/client/src/profile/*`, backend `accounts`/profile tables + routes, `SnapshotCodec` | per-language font choice, versioned, migrated |
| Join gate | `online` room join, `networking/` LAN join, pass-and-play seating | "choose a font before you can sit down" |
| Match snapshot | `DetectiveGameEngine.startGame` → `QuestionAssets`/`AnswerAssets` font ids | frozen at start, immutable mid-match |
| Attribution privacy | `ClientPackageDto`, `PublicRevealedPackage`, `myQuestions`/`myAnswers` | font id per question/answer, opaque content ids only, no author ids (the projection already hides authors — this must not become a side channel) |
| Rendering | `QuestionSheet`/`MyNotebook`/`PackageCard`/`EliminationLetter`, notice paper component | portrait letter layout, font-per-run (mixed letters) |
| Assets | `apps/client/public/fonts` (420 KB today), `scripts/check-pwa.mjs` precache, OSS license manifest | ≥2 licensed handwriting faces per language, manifest, budget gate |
| Samples | new "realistic Q/A sample" generator + preview component | preview before joining, optional neutral sentence as a clue |
| Reduced motion / dark / contrast | `styles`, existing `prefers-reduced-motion` rules | preserved |

### 3.2 Why it is not in this change

It needs four owner decisions that the spec itself leaves open (font pool and licence —
including whether Nastaliq counts as handwriting for Persian; sample visibility: public or
unlocked with the package; whether samples are shown before the match or only in
`FINISHED`; how an existing profile is prompted), plus licensed font binaries this
environment cannot obtain or verify. Guessing any of them changes what players see on
every screen in the game, and the spec's own rule is "keep unresolved behaviour behind a
flag or block the release". Both are therefore escalated, not improvised.

---

## 4. Not implemented — evidence escrow (§3)

### 4.1 Impact map

| Area | Files | Work |
|---|---|---|
| Domain | new `core/model/Exchange.kt`, engine state machine | PENDING → COMMITTED/DECLINED/CANCELLED/EXPIRED/INVALIDATED |
| Authority | `DetectiveGameEngine` (single mutation point, `lock.locked`), `backend/…/match/MatchService.kt`, `networking/` LAN host | offer/accept atomic both-grant commit, idempotency keys, rate limit |
| Persistence | `SnapshotCodec`, backend tables + migration | offers must survive a restart or be invalidated by it |
| Wire | `ProtocolDtos`, `WireEncoding`, `HostHttpApi` routes, `backend` routes | offer id + counterpart only; never a client-supplied package body |
| Privacy | projections | read-only copies of *original* packages, no author ids, Joker excluded by default, no role-revealing errors |
| UI | new exchange screen + i18n | receipts and badges drawn from trusted records only |
| Tests | engine, backend, LAN, E2E | partial-delivery, double-commit, replay, expiry, elimination mid-offer |

### 4.2 Why it is not in this change

A bilateral atomic trade is a new trust boundary: it must be transactional on the online
server *and* on a LAN host that the spec itself says is "trusted by convention". The open
decisions (copy vs transfer, whether the Joker may ever participate, 60 s vs round end,
per-round limits, whether an eliminated player's offers invalidate or merely stop) change
the data model, so implementing before they are answered would mean writing the state
machine twice. It is also the one part of the spec that needs a new database migration,
which is exactly the sort of thing to land in its own reviewable PR.

---

## 5. Owner decisions required (blocking release, not review)

The spec's DoD makes "owner approves outstanding design decisions" part of done. These are
open; each is written to be answerable with a word.

| ID | Question | Default if unanswered |
|---|---|---|
| **ORD-03** | Confirm the balance change: tolerate ⌈N/4⌉ **+1** mistakes (death on G+2) rather than ⌈N/4⌉ (death on G+1)? | shipped as the spec says; `FREE_ALLOWANCE = 0` reverts it |
| **ORD-04** | Elimination boundary: "used > tolerated" (this branch) or "used ≥ tolerated"? | `>` — matches §1's table |
| **ORD-05** | Do *correct* guesses stay free (they do not consume allowance)? | yes — unchanged |
| **ORD-06** | First wrong Joker ID forfeits the +1 reward only, or the whole remaining allowance? | reward only (`CANONICAL_RULES.md` §6) |
| **ORD-07** | Collective wave: denominator `N` including the Joker, ⌈N/2⌉, one wave per match — keep? | keep (unchanged here) |
| **ORD-08** | Handwriting: which licensed faces per language, and is a face's sample public or unlocked by holding the package? | feature not built |
| **ORD-09** | Escrow: copy or transfer, Joker eligibility, per-round trade limit. | feature not built |
| **ORD-10** | Do the frozen V1 strings (`ui_allowed_mistakes_*`) stay wrong, or may the frozen artifact be re-cut? | stay wrong; V2 carries the new copy |
| **ORD-11** | The "first wrong Joker ID forfeits the reward" rule cannot fire: a correct identification blocks every later accusation, and the reward is only ever granted on that same correct identification. Allow repeat accusations after a success (making the forfeiture real), or accept that the penalty is vestigial? | left as it is, with the branch recorded and the test asserting the reachability it actually has |

`docs/gameplay/OPEN_RULE_DECISIONS.md` carries the same list in the repo's own format.

---

## 6. Tests

Engine suite (`packages/engine-core/commonTest`, the same file CI's `jsNodeDevelopmentRun`,
`verify-suites.sh` and the JVM/Wasm target jobs compile):

- `testV2ProportionalWrongGuessAllowanceAcrossAllPlayerCounts` — rewritten: for every even N,
  the rule functions, the engine's seeded ledger and the projection must agree on the
  tolerated count, the ceiling and the fatal guess.
- `testMistakesAndElimination` — rewritten: two tolerated mistakes at four seats, last-chance
  flag on the second, death on the third.
- `testGuessEconomyFlatJokerRewardAcrossAllPlayerCounts` — new: flat +1 at all nine table
  sizes, one envelope per detective, guard set, projection agrees.
- `testGuessEconomyForfeitureIsRecordedAndNeedsARewardToBite` — new: nothing to forfeit costs
  nothing; a rewarded detective cannot accuse again (ORD-11); the ordinary allowance is never
  touched.
- `testGuessEconomyRejectionsCostNothing` — new: wrong phase, blank suspect, unknown seat,
  Joker submission, re-solve, eliminated seat — the `PlayerProgress` record is unchanged.

Client suite (jsdom, against the rebuilt artifact): the board prints `n / m`, the last-chance
line appears at zero, the forfeiture line appears when the reward was given up, and the
Persian strings keep the corpus's informal register.

**Measured on this branch** (commands in §8):

- Engine suite on Node, via the pinned `kotlinc-js` (the same sources CI compiles):
  `=== ALL ENGINE TESTS PASSED SUCCESSFULLY! ===`, including the 9,000-assignment and
  500-match simulations.
- `npx vitest run` — 341 passed, 1 skipped.
- `npx tsc --noEmit` clean; budget 150.3 KB of 152; PWA 7/7; parity gate open.
- Backend and networking suites run in CI on the PR; the first run caught a hard-coded `2`
  in `MatchHttpTest` and the CI deployment smoke test (both updated with the protocol bump),
  and the engine-suite assertions above.
- **CI on the final commit: 12/12 jobs green** — Backend (Ktor + PostgreSQL), Regression
  suites (Kotlin engine + networking + JavaScript), Deployment (image, proxy, restore drill),
  Engine on JS + Wasm, Engine platform targets, React client, PWA behaviour, APK build +
  reproducibility, parity, secrets ×2.

## 7. Migration & rollback

- **Protocol:** 2 → 3. Old snapshots are refused (`SnapshotRejected`) rather than resumed
  with new arithmetic; a match mid-flight at deploy time ends with the existing
  "snapshot not supported" path, which the online docs already describe. Rooms themselves
  are unaffected (`room.protocolVersion` stays 1).
- **Existing players:** no profile/settings data is touched by §1 — nothing to migrate.
- **Rollback:** revert the branch. No schema migration, no data rewrite; the only durable
  change is that snapshots written under protocol 3 would be refused by pre-change code,
  which is the same gate in the other direction.
- **Feature flags:** none added, because §1 is a straight rule change with a one-constant
  revert. §2/§3, when built, land behind flags as the spec requires.

---

## 8. Reproduction

```bash
export JAVA_HOME=<jdk>; export PATH="$JAVA_HOME/bin:$PATH"
./scripts/build-local-engine.sh && node scripts/check-local-engine.mjs   # engine artifact, reproducible
cd apps/client && npx tsc --noEmit && npx vitest run                    # client
node scripts/check-parity.mjs && node apps/client/scripts/check-budget.mjs
```

Measured results for this branch: see the PR description (`### Verification`).
