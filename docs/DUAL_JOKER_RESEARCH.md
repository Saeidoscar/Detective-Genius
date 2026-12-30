# Dual Jokers — where the single-Joker assumption lives

**Status:** research. **No rule changed, no engine code touched, no mode built.**
**Base:** `main` at `9d61e9d` (merge of PR #188).
**Companion:** [`DUAL_JOKER_SIMULATION.md`](DUAL_JOKER_SIMULATION.md) — the seeded harness, its results and its limits.
**Proposal under study:** ten seats, eight detectives, two cooperating Jokers; detectives win individually, Jokers collectively (owner brief, 2026-12-30, §4.4).

---

## 0. How to read this

**[CONFIRMED]** = verified in the repository at the cited path. **[PROPOSED]** = the owner's intent.
**[RECOMMENDED]** = engineering advice. **[UNRESOLVED]** = an owner decision; nothing below selects one.

D-1…D-8 are the eight open questions from `GAME_EVOLUTION_SPEC.md` §3. This document's job is to say, for
each of them, *what the code currently does*, *what alternatives exist*, and *what the simulation saw* —
and then to leave the choice open.

---

## 1. The single-Joker assumption, traced

Twelve places encode "one Joker". Nine are state or rules; three are the surfaces that consume them.

| # | Where | Today | What a second Joker forces |
|---|---|---|---|
| 1 | `DomainModels.kt:34` | `enum class PlayerRole { DETECTIVE, JOKER }` | Roles stay two-valued; what changes is the *set of seats* holding `JOKER`. A `Set<String>` of Joker ids, not a second role constant **[RECOMMENDED]** |
| 2 | `DetectiveGameEngine.kt:32,110` | `jokerPlayerId: String?` | Replace with `jokerPlayerIds: Set<String>`; every `jokerPlayerId == x` becomes `x in jokerPlayerIds` (11 call sites, all inside the engine) |
| 3 | `DetectiveGameEngine.kt:183-197` | `assignJoker(playerId, target)` seals one `JokerLetter` | `assignJokers(ids)` seals one letter **per** Joker; the letter's `jokerTarget` is shared |
| 4 | `DetectiveGameEngine.kt:279-283` | random choice of exactly one seat | deal 2 of N without replacement, same RNG path (determinism and replay depend on it) |
| 5 | `DetectiveGameEngine.kt:152,394` | one `JokerCompleteDatabase` | one database **per** Joker, or one shared, depending on D-1 (mutual knowledge) |
| 6 | `ValidationRules.kt:73` | `jokerTarget = (2N + 2) / 3` — a function of the table | D-7: keep N, or use `N - jokers`. Simulation says this is the largest lever (§5) |
| 7 | `ValidationRules.kt:79`, `DetectiveGameEngine.kt:145-149` | collective wave at `(N + 1) / 2`, counted over the table | D-8: unchanged, per-Joker, or over detectives. The wave is **almost unreachable** in the model (§5, F-SIM-4) |
| 8 | `DetectiveGameEngine.kt:673-744` | `submitJokerIdentification(playerId, accusedPlayerId)` — one suspect | D-4: one suspect, or a pair. With two Jokers, "correct" means "the accused is *a* Joker" |
| 9 | `DetectiveGameEngine.kt:37-48,120` | `gameEndReason` names one victor type and one target | Endgame algebra: two identities, two possible reveals, one winner side |
| 10 | `WireEncoding.kt:155-171` | `jokerTarget`, `eligibleEliminationCount`, `collectivePenaltyServed` are public; `jokerReveal.jokerPlayerId` is gated by `privateToJoker` | The public stake stays one number; the *reveal* must carry a set, and must stay gated |
| 11 | `hostApi.ts:49,284`; `InvestigationScreen.tsx`, `FinishedScreen.tsx:26` | `role: 'DETECTIVE' \| 'JOKER'` per player, and the client finds "the Joker" at the end | A reveal screens a list; the case-end beat reads two names |
| 12 | `state/onlineResume.ts`, `MatchService` projections | one Joker per match is projected the same way on reconnect | Nothing structural — projections are per seat and already rebuild from engine state **[CONFIRMED]** |

Two further surfaces are *not* Joker-count-dependent and should stay untouched: the round clock
(`RoundClock.kt`) and the reconnect/resume path (`state/onlineResume.ts`), both of which operate on
`stateVersion` and membership rather than roles **[CONFIRMED]**.

---

## 2. What is already role-safe, and must stay that way

The dual-Joker work is a *multiplication* of a hidden role, so the existing sanitisation is the thing to
protect. Four properties hold today and are load-bearing:

1. **A seat's own role only.** `createClientView` computes `role = if (isCurrentJoker) JOKER else DETECTIVE`
   (`DetectiveGameEngine.kt:1054-1055`), and each player summary reports `DETECTIVE` for everyone until
   `phase == FINISHED` (`:980`). With two Jokers, "is this seat a Joker" becomes a set membership check —
   and the summary sanitisation must remain a *phase* test, not a role test.
2. **The reveal is gated, not public.** `jokerReveal` is emitted only inside `if (privateToJoker)`
   (`WireEncoding.kt:160-170`), and `FinishedScreen.tsx:26` reads the revealed role from the summary that
   is only truthful once the match is over.
3. **Two allowlists on the wire.** `EngineMatch.projection` = `WireEncoding.encodeView(createClientView(id))`
   (`EngineMatch.kt:98-105`): a field reaches a client only if *both* maps name it. A new
   `jokerPlayerIds` field therefore fails closed, which is the correct default for a mode that adds a
   second secret.
4. **The Joker database is not in a detective's projection.** `allPackages` with `authorId` sits inside the
   `privateToJoker` branch (`WireEncoding.kt:140-152`).

**Test obligation [RECOMMENDED]:** any dual-Joker engine work must ship with a projection test that walks
every seat and asserts the *other* Joker's identity is absent before `FINISHED` — the mirror of the
existing single-Joker leak tests. Without it, the mode's first bug will be a leak, not a balance problem.

---

## 3. Migration options

| Option | Sketch | Cost | Risk | **[RECOMMENDED]** |
|---|---|---|---|---|
| **A. Generalise the engine** | `jokerPlayerIds: Set<String>`; `assignJokers(list)`; per-Joker letters/databases; accusations test membership; endgame algebra parameterised by Jokers | Touches 9 of the 12 rows above, all inside `packages/engine-core`; wire gains one array; UI gains a list | The engine is the single ruleset; a generalisation that keeps single-Joker behaviour byte-identical is testable (`ruleSetVersion`) | **Yes** — one code path, two configurations |
| **B. Fork a dual-Joker engine** | A separate engine class for the flagship mode | Cheapest to start, worst to live with: two rulebooks, two test suites, two opinions about a wrong guess | Exactly the failure the repository has already paid for once (V1 vs V2 divergence) | No |
| **C. Pre-baked "2 Jokers" flag with hard-coded numbers** | Keep one id, add `secondJokerPlayerId`, special-case every third line | Looks small; makes every future rule (a third role, an ally) a conditional | Silent drift: the ordinary path and the special path diverge | No |

Option A's compatibility contract, in one sentence: **with one Joker, every observable — projections, wire
bytes, elimination reasons, endgame strings, snapshot round-trips — must be identical to today**, and that
is provable by running the existing engine suite unchanged plus a snapshot golden test.

---

## 4. D-1 … D-8, mapped to code

| ID | Question | Today's code says | Alternatives | Simulation evidence (10 seats, 1,000 trials, mixed agents) |
|---|---|---|---|---|
| **D-1** | Do the Jokers know each other? | One Joker; nothing to know. `JokerCompleteDatabase` is per Joker (`:152`) | Known at deal · learned by accusing · never | Known **49.9%** vs unknown **46.9%** Joker win — ~3 pp, and the 95% intervals overlap (46.8–53.0 vs 43.8–50.0). Real but not decisive |
| **D-2** | How do they communicate? | No private channel exists beyond chat; no Joker-only channel | Private channel · public chat only · none | **Not simulable.** A channel is a game-design and moderation question; modelling it would require inventing a chat policy and calling the invention a result |
| **D-3** | Must both survive? | One Joker, immune (`CANONICAL_RULES.md` §5) | Both · either · collective threshold | Operationalised as "both identities stay secret": **32.0%** vs **46.6%** — the second-largest lever measured. The brief does not define "survive" for an immune role; see A-6 |
| **D-4** | How are accusations aimed? | One suspect, membership test (`:673-744`) | Single · pair · single with a "Joker or not" signal | Pair (same cost, one suspect needed): **40.7%** vs **46.6%**, and correct accusations per match rise from 0.92 to 1.79 — a large informational gift |
| **D-5** | Threshold denominator | `allowance = (N+3)/4 + 1` on the table (`ValidationRules.kt:37-52`) | Keep N · scale on detectives · reduce by one | On detectives: **47.2%** vs **47.0%** — no measurable effect at 10 seats (two Jokers shift the divisor by 0–1) |
| **D-6** | Guess reward | `+1` allowance, once per detective, per match | Per Joker · shared pool · removed | Shared **47.1%**, none **46.5%**, per-Joker **47.0%** — indistinguishable in this model |
| **D-7** | Elimination target | `(2N+2)/3` on the table (`ValidationRules.kt:73`) | Keep N · on detectives · per-Joker quota | On detectives: **71.5%** vs **47.0%** — **the largest lever by far**, worth ~24 pp |
| **D-8** | Collective penalty | `(N+1)/2` distinct correct identifiers, once per match (`:79`, `:733-744`) | Keep N · per Joker · both required | Per-Joker: **49.9%** vs **47.0%**, but the wave fires in 0.05 matches per match on average: the penalty is nearly unreachable under independent accusation (F-SIM-4) |

**Read the table as**: only three of the eight questions move a win rate by more than 5 pp in this model
(D-7, D-3, D-4). That is not proof they are the only ones that matter — it says where a decision *costs
balance*, and where the decision can be made on taste instead of arithmetic.

---

## 5. What must not be copied blindly

1. **"Reuse the thresholds" is not a rule.** The allowance is a *wrong-guess budget*
   (`A = ⌈N/4⌉ + 1`), not a number of guesses to spend; a correct guess never decrements it. Any dual-Joker
   text that says "the same three guesses" is reading a different game.
2. **The Joker target is a pacing dial, not a constant.** Moving it to the detective count changes the
   Joker win rate by 24 pp. If a second Joker is added and the target is left on N, the mode is
   *harder* for Jokers at 6–12 seats, which is the opposite of the intuition that "two Jokers is
   stronger".
3. **The collective penalty is a trap nobody can set.** Five distinct detectives must correctly identify
   the same Joker; with independent accusations that essentially never happens in the model, and a late
   revelation by one Joker does not get there either (the bait cell moves the win rate by 0.6 pp). If the
   penalty is meant to punish a coordinated table, the current threshold is the wrong shape for two
   Jokers — but changing it is an owner decision, not a fix.
4. **Immunity means "survive" needs a definition.** D-3 cannot be answered until someone says what
   "a Joker survives" means when no path eliminates a Joker. The simulation had to invent one (A-6), and
   invented assumptions are exactly what this document refuses to report as findings.

---

## 6. Open questions, in the order they block work

1. **D-7** — decide the elimination target's basis. It is the largest lever and the cheapest to state.
2. **D-3** — decide what "both Jokers survive" means, or drop the wording. Everything about the mode's
   endgame follows from it.
3. **D-1 + D-2** — decide whether the Jokers know each other and whether they get a channel. D-1 is a
   ~3 pp question; D-2 is a design and moderation question that this harness cannot touch.
4. **D-4** — decide whether a pair can be named. It is a large informational gift for one action.
5. **D-5, D-6, D-8** — these can be decided late; the model finds no balance cost either way.

**None of these is decided here.** The next document, [`DUAL_JOKER_SIMULATION.md`](DUAL_JOKER_SIMULATION.md),
is the evidence behind the numbers in this table, including what the model is unable to see.
