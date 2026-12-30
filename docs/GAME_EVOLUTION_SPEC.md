# Game evolution — design specification for the next evolution

**Status:** **PROPOSED DESIGN ONLY. Nothing in this document is implemented, approved, or scheduled.**
**Source of the proposals:** `DETECTIVE_GENIUS_ARENA_HANDOFF.md`, 2026-12-30 (§4.1–§4.7) — the owner's brief, relayed.
**Authority:** the owner decides; the engine stays the single implementation of the rules (`packages/engine-core`).
**Baseline audited:** `main` at `3616c02` (the merge of PR #187). Companion documents: `docs/gameplay/CANONICAL_RULES.md` (rules), `docs/GAME_AUDIT.md` (what a player meets today), `docs/ONLINE_BACKEND_AUDIT.md` (the service), `docs/qa/PARITY_MATRIX.md` (per-flow grade).

---

## 0. How to read this document

Every claim carries one of four labels. They are not decoration — the whole point of the exercise is that
a design document must not let a wish read like a fact.

| Label | Meaning | Test it by asking |
|---|---|---|
| **[CONFIRMED]** | A repository fact, with the path that proves it | "Does the code say this today?" |
| **[PROPOSED]** | The owner's design intent, as briefed | "Did the owner ask for this?" |
| **[RECOMMENDED]** | This agent's engineering advice, offered not decided | "Who agreed to this?" |
| **[UNRESOLVED]** | A decision that changes rules, security or spend — the owner's to make | "Who has to say yes before code?" |

No proposal below is approved. Section 5 is a read-only review of the code as it stands; it changes
nothing. Section 6 lists what this document deliberately does not authorise.

---

## 1. Baseline, verified against the code (not assumed)

The handoff asserts an existing design. Three of those assertions are load-bearing for the proposals, so
all of them were checked against `packages/engine-core` rather than taken from the brief.

### 1.1 Rules, as implemented

| Rule | Value | Where |
|---|---|---|
| Player counts | even, 4–20 | `CANONICAL_RULES.md` §1.1 **[CONFIRMED]** |
| Roles | exactly one Joker, `N-1` detectives | `DomainModels.kt:34` (`PlayerRole { DETECTIVE, JOKER }`), `DetectiveGameEngine.kt:184` **[CONFIRMED]** |
| Authoring | 3 questions written, 3 answered, per player | `CANONICAL_RULES.md` §1.3 **[CONFIRMED]** |
| Sealed package | exactly one per detective, structurally deranged (`k≠i`, `l≠i`, `k≠l`) | `CANONICAL_RULES.md` §1.4 **[CONFIRMED]** |
| Four mysteries | who answered mine, whose I answered, whose questions I hold, whose answers I hold | `CANONICAL_RULES.md` §2 **[CONFIRMED]** |
| Round thresholds | cumulative **2 / 3 / 4** of four solved; all four at any time = immediate victory | `DomainModels.kt:22-24` **[CONFIRMED]** |
| Round length | `N_initial × 5 min`, server-authoritative | `RoundClock.kt` **[CONFIRMED]** |
| Guess economy | **wrong-guess allowance** `A = ⌈N/4⌉ + 1` (survives `A`, eliminated on `A+1`), `+1` Joker reward once | `ValidationRules.kt:37,47,52` **[CONFIRMED]** |
| Joker immunity | cannot be eliminated; exempt from qualification | `CANONICAL_RULES.md` §5 **[CONFIRMED]** |
| Joker target | elimination target `⌈2N/3⌉`, all detectives out, or round-3 timeout | `CANONICAL_RULES.md` §5 **[CONFIRMED]** |
| Accusation | correct = private + Golden Envelope; first wrong forfeits the reward; **second wrong = elimination**; collective penalty at `⌈N/2⌉` distinct correct identifiers eliminates all correct accusers atomically | `CANONICAL_RULES.md` §6 **[CONFIRMED]** |
| Elimination | held package becomes permanently public; 45-second will window; wills rejected after `FINISHED` | `CANONICAL_RULES.md` §7 **[CONFIRMED]** |

### 1.2 Three corrections to the brief's framing

1. **"Evidence fonts are potential authorship clues" is not true today, and cannot be made true by a
   client change.** Each player's hand is a *public* per-player cosmetic in the lobby
   (`RoomModel.kt:115` `signatureStyleId`, rendered at `OnlineScreen.tsx:218`), and evidence is drawn
   in the **reader's** own hand (`InvestigationScreen.tsx:266,442` — `data-signature={evidenceHand}`,
   from the local inventory). So the premise is not installed at all: there is no leak today, and there
   is no clue today. See finding **F-1**.
2. **"Guess allowance" is a wrong-guess budget, not a number of guesses to spend.** A correct guess is
   free and never decrements; the counter only moves on a *surviving* wrong challenge. Any dual-Joker
   proposal that "reuses the thresholds" must reuse `ValidationRules`, not a remembered number.
   **[CONFIRMED]**
3. **"Dual Jokers" is an engine change, not a mode flag.** `jokerPlayerId` is a single nullable field
   (`DetectiveGameEngine.kt:32,110`) and `PlayerRole` has two values; the elimination target, the
   collective-penalty denominator and the victory algebra all assume *one* Joker. See **F-4** and
   decisions **D-1…D-8**.

### 1.3 What exists in the client and service today (module map)

| Concern | Module | State |
|---|---|---|
| Authoritative state | `packages/engine-core` (`DetectiveGameEngine`) — all rules, no client derivation | **[CONFIRMED]** `transport/hostApi.ts` header comment; `transport/types.ts` |
| Evidence distribution | engine package assignment + `createClientView` (`DetectiveGameEngine.kt:968`) | **[CONFIRMED]** |
| Per-seat projection | `EngineMatch.projection` = `WireEncoding.encodeView(createClientView(id))` (`EngineMatch.kt:98-105`) | **[CONFIRMED]**, two allowlists |
| Transport (offline/LAN) | `networking/` embedded host; client `transport/LocalHostTransport.ts` | **[CONFIRMED]** |
| Transport (online) | `backend/` Ktor + PostgreSQL; HTTP intents + WebSocket `AUTH/SUBSCRIBE/INTENT/CHAT/PING` (`RealtimeModel.kt:41-57`) | **[CONFIRMED]** |
| Authorisation | per-request session + membership re-check on every push (`MatchService.kt:169,187-205`) | **[CONFIRMED]** |
| Reconnect | tab-scoped resume record (`state/onlineResume.ts`), token rotation with reuse detection (`AuthService.kt:139-161`) | **[CONFIRMED]** |
| Round clock | server loop, only for matches this process holds (`RoundClock.kt`) | **[CONFIRMED]**, single-replica limit (ONL-5/ONL-15) |
| Chat / wills / revealed packages | `HostChatEvent`, `HostWillView`, `HostRevealedPackageView` (`hostApi.ts:57-80`) | **[CONFIRMED]** |
| Localisation | 1225 keys per language, identical sets, `locales.test.ts` + `persian.test.ts` | **[CONFIRMED]** |
| Navigation | `App.tsx` + 16 screens, all non-hub screens lazy | **[CONFIRMED]** |
| Committees / exchange / newsstand / AI | — | **absent** (no matching symbols in `packages/`, `backend/`, `apps/client/src`) **[CONFIRMED]** |

---

## 2. Proposals

Each proposal states: intent **[PROPOSED]**, what exists, what is missing, the information-flow rules it
must respect, and the questions that must be answered before anyone writes code **[UNRESOLVED]**.

### 2.1 Detective's Desk

**[PROPOSED]** A persistent, private investigation workspace: pinned portraits, handwritten-style
question/answer cards, notes, theories, connections; a permanent archive of evidence *legitimately
obtained* in the match; and a visual vocabulary that separates **suspicion** (my belief), **claim** (a
player said so), **observed evidence** (I hold the card), and **confirmed deduction** (the engine said
so). Objective: reward reasoning, not photographic memory.

**Exists:** the board already shows the four mysteries with per-suspect guess state; the archive of
question sets exists in the dossier; nothing persists during a match. **[CONFIRMED]**

**Missing:** any per-match scratch space; any provenance model; any distinction between the four
epistemic kinds above (today a solved mystery and a player's claim render as different UI by accident of
layout, not by contract); any privacy lifecycle.

**Must respect:**
- **Provenance is server-issued.** A card can only be pinned if the projection containing it was served
  to that seat; the Desk may store the *seat's own copy*, never a re-derivation.
- **Notes never leave the device by default.** No note field may enter an intent payload, a projection,
  or an audit row unless the owner later asks for sharing. **[RECOMMENDED]**
- **No hidden author IDs in client metadata.** A Desk card must not carry `authorPlayerId` unless the
  projection legitimately carries it — see F-3 for the exact boundary (pre-elimination packages
  deliberately omit authors).
- **Storage:** localStorage with a per-match key, versioned like `state/storage.ts`; survives a reload,
  dies with the match unless archived into the dossier. **[RECOMMENDED]**

**Design notes:** mobile portrait first; the Desk is a *sibling* of the board, not a replacement, so a
player can still read the official projection. Persian RTL mirroring is global (dir on `<html>`), so
layout must be logical properties, not left/right hard-coded. Both themes already exist as tokens.

**[UNRESOLVED]** D-10 (persistence + privacy lifecycle), D-9 (whether hands ever become clues).

### 2.2 Reciprocal evidence exchange

**[PROPOSED]** Two players negotiate (and may bluff) before **mutually** agreeing to swap complete
evidence packages; nobody sees anything until both consent; after a successful exchange both may archive
what they legitimately received.

**Exists:** nothing. No proposal/accept frames, no exchange state, no consent record. **[CONFIRMED]**

**Missing / required semantics:** server-authoritative, atomic, explicit consent, expiry, cancellation,
idempotency. **[RECOMMENDED]** the exchange should be a two-phase handshake held in match state
(`exchangeId`, `initiator`, `target`, `expiresAt`, `state ∈ {OFFERED, ACCEPTED, DECLINED, EXPIRED,
CANCELLED}`), because a client-side handshake cannot be trusted to be atomic when both seats act at once.

**Must respect:**
- No disclosure on one-sided accept; a disconnect mid-handshake resolves to `EXPIRED`, not to a
  half-exchange.
- Elimination or round transition mid-offer: **[UNRESOLVED]** D-11.
- Idempotency: today intents carry no client key (**F-2**), so a retried accept could double-apply; an
  exchange must carry its own `exchangeId` and be reject-on-duplicate.
- The engine's rule surface is the only place this may live — the backend must not implement a second
  opinion (**F-4** shows why: the same mistake in two places is how a game develops two rulesets).

**[UNRESOLVED]** D-11 (failure semantics), D-12 (retention after a betrayal).

### 2.3 Trusted committees

**[PROPOSED]** Temporary alliances of ≥3 players; all members consent before mutual package disclosure;
cooperation may accelerate deduction while every member still competes individually; Jokers may
infiltrate. Open: membership visibility, invitations, withdrawal, joining, overlap, repeat disclosure,
whether consent resets when membership changes.

**Exists:** nothing. **[CONFIRMED]**

**Design constraints [RECOMMENDED]:**
- A committee is a *consent graph*, not a chat room: the existing private chat already covers talk.
- Disclosure should be a property of the **edge** (A→B) recorded with a timestamp, so "who saw what when"
  is answerable; a set-of-members model cannot answer it after a withdrawal.
- Overlap: cap simultaneous edges per player (2–3) or a table's information graph collapses into one
  clique and the game becomes solvable by sitting still.
- Retraction: leaving stops future disclosure but must not erase what was already seen — the same rule
  the engine already applies to a public package after elimination.

**[UNRESOLVED]** D-12, D-13 (visibility, overlap cap, consent reset).

### 2.4 Dual Jokers — the proposed ten-player flagship

**[PROPOSED]** Eight detectives, two Jokers. Detectives compete individually; Jokers win collectively;
Jokers use privileged knowledge to avoid investigation, misdirect, infiltrate, coordinate where rules
permit, and may deliberately reveal late to bait collective accusations when detectives need guesses.

**Exists:** one Joker. **[CONFIRMED]** `PlayerRole` has two values, `jokerPlayerId` is singular, and
every Joker-side number is written for one: `⌈2N/3⌉` target, `⌈N/2⌉` collective penalty, single
accusation target.

**Missing:** role assignment for two; dual-victory algebra; accusation targeting; per-Joker knowledge;
the answer to "what does a Joker know about the other Joker".

**Explicitly unresolved (do not implement until decided):** D-1 mutual knowledge · D-2 communication ·
D-3 win condition · D-4 accusation targeting · D-5 threshold denominator/rounding · D-6 guess reward ·
D-7 elimination target · D-8 collective penalty.

**Preservation requirement:** deception must stay a *choice*. Any rule that punishes a deliberate Joker
reveal by construction (e.g. auto-eliminating on self-claim) removes a strategic option and is therefore
out of bounds unless the owner says otherwise. **[RECOMMENDED]**

### 2.5 Public Newsstand

**[PROPOSED]** A shared public feed, distinct from private letters, chat, and the Desk: round
announcements, eliminated players' wills, officially released evidence, major events; chronological,
provenanced, official notices visually distinct from player statements; no private exchanges, notes,
hidden identities or server-only data.

**Exists:** all the raw material is already in the projection — round/phase, `HostWillView`,
`HostRevealedPackageView` (author + answerer nicknames after elimination, by design), chat. What is
missing is a *feed*: today those sit in separate panels. **[CONFIRMED]**

**Must respect [RECOMMENDED]:** the feed is a *view* over projection data, not a new source of truth; a
server-side feed table would become a second opinion about what happened and must not be introduced
without the owner's decision. Entries need a monotonic sequence per match so two clients cannot order
them differently.

**[UNRESOLVED]** D-14 (will timing: the existing 45-second window versus immediate publication).

### 2.6 Human versus AI

**[PROPOSED]** AI detectives and Jokers that reason under uncertainty, keep theories, and negotiate or
bluff using only what their role may see; AI detectives must never see the solution map; AI Jokers may
use role-authorised knowledge only. Difficulty, latency, cost, disclosure and fair play are open.

**Exists:** nothing. **[CONFIRMED]** No bot seat, no provider, no spend.

**Constraints [RECOMMENDED]:** an AI seat must be a *client* of the same projection API, occupying a
seat exactly like a human, so the allowlists in `createClientView`/`encodeView` are the security
boundary rather than prompt discipline. Disclosure that a participant is AI is a product decision, not a
prompt decision. No provider integration and no paid API use is authorised by this handoff.

**[UNRESOLVED]** D-15 (disclosure, provider, budget).

### 2.7 Physical and cross-platform vision

**[PROPOSED]** One ruleset across mobile, desktop, tabletop and possibly consoles; a live-show format
with ten detective offices, a shared library, physical dossiers and a neutral **Chief Inspector**
facilitator who may release predetermined public clues if play stalls.

**[CONFIRMED]** The engine is already platform-neutral Kotlin compiled to JS/Wasm, so "one ruleset" is
the existing architecture rather than a new project. The Chief Inspector is a *facilitator*, not a
playable role. Physical logistics stay out of the core rules **[RECOMMENDED]**: anything the facilitator
may release must be expressed as an engine permit (a "release a predetermined clue" action with the
clue fixed before play), or the tabletop version becomes a different game.

**[UNRESOLVED]** D-16 (how facilitator actions are represented), and any platform build — none is
authorised.

---

## 3. Decision register

Only the owner can close these. Each lists options, the tradeoff that matters, what this document
recommends (advice, not a decision), and the cheapest experiment that would inform it.

| ID | Decision | Options | Tradeoff | **[RECOMMENDED]** | Experiment |
|---|---|---|---|---|---|
| **D-1** | Do the two Jokers know each other? | known at deal · learn by accusing · never | Known = coordination, but one leaked seat exposes both; unknown = richer bluffing, weaker collective play | Known, with knowledge *not* published in any projection until a Joker is publicly revealed | 200 simulated 10-seat matches per option, measure Joker win rate and detective deduction speed |
| **D-2** | Joker communication | private channel · none · via public chat only | A private channel is a second private chat to build and to police; none keeps one protocol | Public-chat-only at first (zero new surface), revisit with data | Count Joker coordination events in simulation under each option |
| **D-3** | Joker victory | both must survive · either · collective threshold | "Both" makes one lucky accusation a game-ending event; "either" makes the pair a hydra | Both must survive, and detect the resulting accusation-value spike in the experiment | Simulate accusation spam against a Joker pair |
| **D-4** | Accusation targeting with two Jokers | name one suspect (each accusation independent) · name a pair · name one, engine reports "Joker or not" | Naming a pair halves the search space for one guess — a large economy change | Independent single accusations; no pair guesses | Compare expected accusations-to-identification under both |
| **D-5** | Thresholds with two Jokers | keep `A = ⌈N/4⌉+1` on N=10 · scale by detective count · reduce by one | Two Jokers removes a competitor but adds a second hidden role; N-scaling may now be too kind to detectives | Scale on `N - jokers` for the *allowance only*, keep everything else on N — then measure | Grid: 8/10/12 seats × 1/2 Jokers, wrong-guess survival distribution |
| **D-6** | Joker reward (Golden Envelope) | per Joker once · shared pool · removed in dual mode | A shared pool makes one correct accusation worth two seats' reward | Per-Joker once, and only the accuser holding the correct identity receives it | Measure reward-driven accusation timing |
| **D-7** | Elimination target with two Jokers | `⌈2N/3⌉` on N · on detectives only · per-Joker quota | Any change here moves the whole pacing of a 10-seat match | Keep `⌈2N/3⌉` on N first; it is the only number with existing balance evidence | Simulated match-length distribution |
| **D-8** | Collective penalty with two Jokers | `⌈N/2⌉` distinct correct identifiers · per Joker · both required | "Both required" makes the penalty nearly unreachable; per-Joker doubles the trap | `⌈N/2⌉` distinct correct identifiers, unchanged, and no penalty for identifying only one Joker | Adversarial: detectives all identify one Joker — what does the penalty do? |
| **D-9** | Are hands ever authorship clues? | keep hands private per reader (today) · reveal each author's hand on released evidence · server-assigned per-package hands | Today's model leaks nothing and clues nothing; the middle option makes the lobby's public cosmetic the answer key (**F-1**) | Server-assigned per-*package* hands, revealed only for released evidence, and the lobby cosmetic stays decorative | Play-test whether players actually reason from hands |
| **D-10** | Desk persistence & privacy lifecycle | device-local per match · account-scoped server store · exportable archive | Server storage creates a new private-data store with retention duties; local storage dies with the device | Device-local per match, exportable to the dossier on the player's command | Prototype with localStorage; measure abandonment vs. use |
| **D-11** | Exchange failure semantics | expire on disconnect · cancel on round change · both | "Both" is simplest to explain and hardest to exploit | Both, with an explicit `EXPIRED`/`CANCELLED` reason surfaced to both seats | Adversarial: disconnect/reconnect mid-handshake, duplicate accepts |
| **D-12** | Retention after a betrayal | keep what was seen · erase on withdrawal · keep but mark | Erasing is unenforceable on the client (the cards are already rendered) | Keep and mark — the same honesty the engine already applies to public evidence | Test that a retracted edge never serves a *new* card |
| **D-13** | Committee visibility & overlap | public membership · private · visible to members only; cap or no cap | Public membership turns infiltration into theatre; no cap collapses the graph | Members-only visibility, cap 2 simultaneous edges, consent resets on any membership change | Simulate information-graph density vs. Joker win rate |
| **D-14** | Will timing in the Newsstand | publish at submission · after the 45 s window · at round end | Immediate publication can be gamed by a fast accuser; round-end publication loses drama | Publish at window close (45 s), which matches the existing engine timer | Measure whether immediate publication changes accusation behaviour |
| **D-15** | AI disclosure & cost | labelled always · labelled on request · unlabelled | Unlabelled is a fairness and trust problem; always-labelled changes the social game | Always labelled at the seat, and no provider spend without explicit approval | Dry-run one seat behind a feature flag with a stub "AI" that only uses projections |
| **D-16** | Facilitator actions (Chief Inspector) | out of the engine · an engine permit with pre-fixed clues · a scripted scenario file | Out of the engine forks the ruleset; a permit keeps one implementation | An engine permit whose clue list is sealed before play, so it cannot be improvised | Paper prototype: does a stalled table recover with 2 pre-sealed clues? |

---

## 4. Validation plan before any implementation

**[RECOMMENDED]** Nothing above should be coded before these exist, because every one of them can be
built *without* new game rules and would tell the owner whether the rules are wanted.

### 4.1 Engine-level simulation (no UI, no network)

The engine is pure and already testable head-lessly (`packages/engine-core/src/commonTest`, run by
`scripts/verify-suites.sh`). Extend it with a scenario runner that:

- plays complete matches for `N ∈ {4,6,8,10,12,14,16,18,20}` with scripted policy profiles (random,
  memory-less heuristic, memory-keeping heuristic) across ≥ 2,000 seats per cell;
- reports: match length, elimination reasons, Joker win rate, distribution of wrong guesses survived,
  time-to-four-mysteries, and the frequency of the round-3 timeout ending;
- runs the **dual-Joker** cells side by side with single-Joker 10-seat, so D-5/D-7 have a baseline to be
  measured against rather than an intuition.

### 4.2 Adversarial tests (each is a named test, not a hope)

| Attack | Expected engine/server behaviour |
|---|---|
| Detective submits a guess with a fabricated `suspectId` | rejected; no allowance decrement |
| Client asks for another seat's projection | `403`/refusal; membership re-checked (`MatchService.kt:187-205`) |
| Two accepts for one exchange | second rejected on `exchangeId`; no double disclosure |
| Consent race: A accepts while B cancels | one terminal state, reported to both seats |
| Joker deliberately reveals at low detective allowance | engine applies the *existing* rules; no special case (validates 2.4's preservation requirement) |
| Reconnect mid-round | seat resumes, timer continues, no duplicate will/guess |
| Duplicate `INTENT` frame (same content, twice) | one state transition (today: phase guards; with F-2 fixed: an idempotency key) |
| Leak probe: project for every seat, assert no ground-truth keys | `createClientView` + `encodeView` allowlists must make this fail closed |
| Committee member withdraws then rejoins | no new cards served across the retracted edge |

### 4.3 UI-level checks for the Desk and Newsstand

Both are new screens and both are exposed to the same three gates the rest of the client already passes:
the payload budget (launch 149.1 of 152 KB — a new *eager* screen would break it, so lazy chunks are
mandatory), the i18n parity gate (both locales, identical key sets, Persian house style), and the parity
matrix (a new screen must claim a row, exactly as `SETUP-1` did). RTL and both themes must be checked in
the same run.

---

## 5. Read-only readiness review

Read-only. No fix was applied, because this handoff authorises documentation only.

### 5.1 What is genuinely well-defended today **[CONFIRMED]**

- **Two independent allowlists on the way out.** `createClientView` (engine) and `WireEncoding.encodeView`
  (wire) both have to name a field for it to reach a client; a new engine field therefore fails *closed*
  (`EngineMatch.kt:98-105`). This is the property the whole hidden-information design rests on.
- **Projection is pulled per seat, never broadcast.** The socket's job is to *nudge*
  (`MatchHub.kt`, `MatchService.kt:54`); each client then fetches its own view.
- **Authorisation is per request and re-checked on every push**, with the caller resolved from a session
  rather than from the payload (`MatchService.kt:169,187-205`).
- **Tokens rotate, and reuse is treated as an attack** (`AuthService.kt:139-161`).
- **Room codes cannot be ground out** (`V9__room_join_throttle.sql`, `JoinThrottle.kt`), and intents are
  rate-limited (`RateLimiter.kt`).
- **The round clock is server-owned** and only ticks matches the process has verified (`RoundClock.kt`).
- **Localisation is mechanically enforced**, not promised: identical key sets, Persian house style,
  placeholder parity (`locales.test.ts`, `persian.test.ts`).
- **Offline and online are the same rules**, and CI asserts the compiled JS engine still matches its 12
  Kotlin sources (`check-local-engine.mjs`).

### 5.2 Findings

| ID | Severity | Finding | Evidence | Affects |
|---|---|---|---|---|
| **F-1** | **High** (design blocker) | Each player's hand is a public cosmetic in the lobby, while evidence is drawn in the reader's own hand. So "fonts as authorship clues" is neither implemented nor implementable client-side: the natural implementation would publish the answer key. | `RoomModel.kt:115`; `OnlineScreen.tsx:218`; `InvestigationScreen.tsx:266,442` | 4.1, 4.4, D-9 |
| **F-2** | **Medium** | Intents carry **no client-supplied idempotency key**. `callId` is Ktor's audit correlation id (`MatchRoutes.kt:12`, `AuditLog.kt:28`), not a dedupe key; duplicates are prevented only by phase guards inside the engine. Exchange and committee consent need real dedupe. | `MatchRoutes.kt:76,119,132`; `MatchSocket.kt:277` | 4.2, 4.3 |
| **F-3** | **Medium** | The provenance boundary is narrow and easy to break. Before elimination a package carries questions and answers only — **no author** (`hostApi.ts:55-59`); after elimination it carries author and answerer nicknames (`hostApi.ts:61-68`). Any Desk/exchange feature must reuse the post-elimination shape only for legitimately released evidence. | `hostApi.ts:55-68` | 4.1, 4.2, 4.5 |
| **F-4** | **Medium** | Dual Jokers is not a configuration: one `jokerPlayerId`, two roles, and three Joker-side numbers written for a single Joker. Duplicating any of that in the backend would create a second ruleset. | `DomainModels.kt:34`; `DetectiveGameEngine.kt:32,110`; `CANONICAL_RULES.md` §5-6 | 4.4 |
| **F-5** | **Low** | The round clock ticks only matches held in the process's memory; the deployed shape is single-replica by design (ONL-5/ONL-15). A Newsstand that persists events must live in PostgreSQL, not in process state. | `RoundClock.kt` doc block | 4.5 |
| **F-6** | **Low** | No public-feed sequence exists. Two clients cannot be guaranteed to order "released evidence vs. will" identically without a per-match monotonic number. | `hostApi.ts:57-80`; no `seq` field in any event type | 4.5 |
| **F-7** | **Low** | The launch payload is 149.1 KB of 152. A new eager screen or a large new component in the launch chunk fails the gate. The Desk and Newsstand must be lazy chunks. | `node scripts/check-budget.mjs` | 4.1, 4.5 |
| **F-8** | **Medium** (evidence gap) | Nothing on the backend or the Kotlin engine was executed in this environment: no JVM, no Docker, no PostgreSQL. Client evidence is real (340 tests); server evidence is CI-only (230 `@Test`s). Engine/networking suites need `scripts/verify-suites.sh` on a machine with a Kotlin toolchain. | this session | all |
| **F-9** | **Low** | Device parity is still 0 of 26 parity rows executed on hardware; every "works" claim in this document means "CI proves the mechanism". | `node scripts/check-parity.mjs` | all |

No finding above is a *leak today*. F-1 and F-3 are constraints on the proposals, F-2/F-6 are missing
mechanisms the proposals will need, and F-8/F-9 are honesty about evidence.

### 5.3 Commands run in this session, with outcomes

| Command | Outcome |
|---|---|
| `cd apps/client && npx vitest run` | **340 passed, 28 files** |
| `cd apps/client && npx tsc --noEmit` | **clean** |
| `bash scripts/verify-suites.sh --js` | **ALL SUITES PASSED** (10/10 jsdom suites) |
| `node scripts/check-parity.mjs` | no integrity errors · 0/26 on device · 20 partial · 1 missing · gate open |
| `node scripts/check-local-engine.mjs` | PASS — offline engine matches 12 engine sources |
| `node scripts/phase-m8-retire-v1.mjs --rehearse` | 11/11 assertions |
| `bash scripts/check-secrets.sh` | 5 known findings, all waived and unexpired |

**Not run, and why:** the backend suite (230 tests) needs Docker + PostgreSQL; the Kotlin engine,
networking and HTTP suites need a JVM/Kotlin toolchain; the APK reproducibility job needs the Android
SDK. All three run in CI on push (12 checks). Nothing was executed against a production service, and no
external API was called.

---

## 6. Explicitly not authorised by this document

- No gameplay, rule, balance or threshold change; no dual-Joker implementation.
- No UI, database migration, dependency, deployment or release change.
- No AI provider integration or paid API usage.
- No new platform build (desktop, console, tabletop).
- No widening of any gate: 84% branch coverage, 152 KB launch / 40 KB deferred / 60 KB engine budgets,
  the M8 allowlist and the parity evidence rules all stand as they are.

---

## 7. The next three tasks

1. **Close D-1…D-8 for dual Jokers — as a decision record, not code.** The engine simulation in §4.1 is
   the cheapest input: it needs no UI, no network and no owner time beyond reading the numbers.
2. **Close D-9 (hands as clues) and D-10 (Desk lifecycle) together**, because they interact: a Desk that
   archives evidence is the first feature that would make a hand-as-clue mechanic *visible*. F-1 is the
   constraint to design against.
3. **Add a real idempotency key to intents before any consent feature** (F-2), since exchange and
   committee consent are the first flows where a retried request is worse than a failed one. That is a
   small, testable change with no player-visible behaviour — and it is the only item here that is
   arguably a prerequisite rather than a proposal.
