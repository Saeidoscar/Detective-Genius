# Dual-Joker balance simulation

**Research code. Not the game.** Nothing in this directory is imported by the client, the backend or
`packages/engine-core`, and no command here can change a rule. It exists to answer one question before
anyone writes the flagship mode: *what would each open decision do to a table's win rate?*

The rules live in `packages/engine-core`. This is a small model of them, written in plain Node with no
dependencies, seeded so that two people running the same command get the same numbers.

```bash
node scripts/dual-joker-sim/sim.mjs                          # the published matrix
node scripts/dual-joker-sim/sim.mjs --trials 4000            # more trials, same cells
node scripts/dual-joker-sim/sim.mjs --players 10 --out r.json # one size, machine-readable
node scripts/dual-joker-sim/edges.mjs                        # adversarial assertions (47 of them)
node scripts/dual-joker-sim/sweep.mjs --players 10           # why the pacing numbers are what they are
```

`results/summary.json` is the run quoted in [`docs/DUAL_JOKER_SIMULATION.md`](../../docs/DUAL_JOKER_SIMULATION.md):
1,000 trials per cell, 26 cells, seed `20261230`.

## What is modelled

Four mysteries per detective; cumulative round thresholds 2/3/4; wrong-guess allowance and elimination on
exceeding it; Joker identification (correct → +1 allowance once; first wrong → forfeit; second wrong →
eliminated); the collective penalty wave; Joker immunity; the elimination target; round-3 timeout; Joker
misdirection; and coordination between two Jokers.

Each detective spends a fixed number of actions a round on three things: gathering evidence, attempting a
mystery (the attempt *is* the guess — right solves it, wrong costs allowance), or accusing someone of being
the Joker. Accusation quality is a parameter, not a deduction: the model does not know how a human decides
whose name to say.

## What is not modelled

Chat, language-level bluffing, the *content* of evidence packages, wills, reconnect latency, human error,
reaction to other players' behaviour, and anything the rules have not decided. Round length is a number of
actions, not a clock — the real game gives a round `N × 5` minutes.

## Assumptions (each is a place the model chose)

| ID | Assumption | Where |
|---|---|---|
| A-1 | The model's pacing (5 actions/round, one evidence item per attempt) was chosen so the *control* lands in a plausible zone, not measured from real play | `rules.mjs` |
| A-2 | A mystery is solved by a correct guess; a wrong guess costs allowance and nothing else | `match.mjs` |
| A-3 | Round qualification eliminates every living detective below the cumulative threshold | `match.mjs` |
| A-4 | Naming a pair costs the same as naming one suspect (strict double-cost is a separate cell) | `match.mjs`, `sim.mjs` |
| A-5 | The allowance is frozen at the deal from its basis count, as the engine freezes it from `N_initial` | `match.mjs` |
| A-6 | "Both Jokers must survive" is operationalised as **both identities stay secret** — the brief does not define it, and Jokers cannot be eliminated at all | `match.mjs` |
| A-7 | "Per-Joker collective threshold" is operationalised as `ceil(ceil(N/2) / jokers)` | `match.mjs` |
| A-8 | A disconnected seat never acts (the pessimistic reconnect pole) | `match.mjs` |
| A-9 | Victim order for simultaneous victory checks is a switch; in practice ties do not arise (finding F-SIM-1) | `match.mjs` |
| A-10 | The collective wave fires once per match, over distinct *detectives* who identified correctly | `match.mjs` |
| A-11 | Joker misdirection removes one evidence item from a random living detective | `match.mjs` |
| A-12 | A deliberate late revelation raises the accusation rate aimed at that Joker for one round | `match.mjs` |
| A-13 | Accusation quality is a strategy parameter (`identifyAccuracy`), standing in for deduction | `match.mjs` |

## Rules drift

The rule numbers are mirrored (`rules.mjs`), not imported, so that proposed variants can be modelled
without touching production code. That means drift is possible: if `ValidationRules` or
`GameRound.requiredMysteries` changes, these constants must be re-checked by hand. `edges.mjs` asserts the
baseline table (`allowance`, `jokerTarget`, `collectiveThreshold`, `2/3/4`) against the figures published
in `docs/gameplay/CANONICAL_RULES.md`, so a silent drift shows up as a failing assertion.

## What this cannot tell you

Whether the mode is *fun*, whether players will understand two Jokers, or whether the exploit the brief
worries about (a Joker revealing late to bait collective accusations) is attractive to a human. It can
tell you which decisions move a win rate by more than a few points; it cannot tell you which decision is
right. Section 3 of the research document keeps the owner's decisions open.
