# Dual Jokers — simulation results

**Status:** research, reproducible, **not** a measurement of the game.
**Harness:** `scripts/dual-joker-sim/` (plain Node 22, no dependencies, seeded).
**Run quoted below:** seed `20261230`, **1,000 trials per cell**, 26 cells, produced in ~2.1 s; the full
machine-readable output is `scripts/dual-joker-sim/results/summary.json`.
**Model documentation:** `scripts/dual-joker-sim/README.md` (thirteen numbered assumptions).
**Decision context:** [`DUAL_JOKER_RESEARCH.md`](DUAL_JOKER_RESEARCH.md) §4 maps these numbers to D-1…D-8.

```bash
node scripts/dual-joker-sim/sim.mjs --trials 1000 --seed 20261230 \
  --out scripts/dual-joker-sim/results/summary.json
node scripts/dual-joker-sim/edges.mjs          # 47/47 assertions
node scripts/dual-joker-sim/sweep.mjs --players 10 --trials 300   # why the pacing is what it is
```

Reproducibility was verified in this session: re-running the command into a second file produced a JSON
document identical to the committed one apart from its timing field.

---

## 1. What this is, in one paragraph

The engine can tell you what a rule *is*; it cannot tell you what a rule would *do* to a table. So the
proposal is modelled separately — four mysteries, cumulative thresholds 2/3/4, the wrong-guess allowance,
Joker identification and its collective wave, immunity, the elimination target, round-3 timeout, Joker
misdirection and Joker coordination — and each of the owner's open questions is run as a single-variable
cell against a control. The numbers below are **properties of the model**. They are useful for ranking
decisions by size, and they are not evidence about how people play.

---

## 2. Adding a second Joker is not a small change (and not in the direction the intuition says)

**Mixed agents** (one third random, one third cautious, one third evidence-driven), 1,000 trials per cell.
"Jokers win" is the share of matches the Joker side takes; 95% intervals are Wilson.

| Seats | Control (1 Joker) | Two Jokers | Δ | Mean rounds (control / dual) |
|---|---|---|---|---|
| 4 | 59.8% [56.7, 62.8] | 85.5% [83.2, 87.5] | +25.7 pp | 1.91 / 1.51 |
| 6 | 73.6% [70.8, 76.2] | 51.4% [48.3, 54.5] | −22.2 pp | 1.52 / 2.05 |
| 8 | 52.7% [49.6, 55.8] | 27.0% [24.3, 29.8] | −25.7 pp | 1.80 / 2.28 |
| 10 | 53.5% [50.4, 56.6] | 47.0% [43.9, 50.1] | −6.5 pp | 1.66 / 1.89 |
| 12 | 68.2% [65.3, 71.0] | 55.7% [52.6, 58.8] | −12.5 pp | 1.46 / 1.69 |

A four-seat table with two Jokers leaves two detectives and is degenerate (marked as such by the harness).
At every *realistic* size, a second Joker makes the Joker side **less** likely to win in this model: the
elimination target stays `⌈2N/3⌉`, so the Joker side must now eliminate nearly every detective, while two
seats that do not gather evidence remove detective progress. That is a property of the model's assumptions
(A-5, A-13) and a hypothesis for the owner to test — not a recommendation.

### Strategy mix matters more than the mode

Ten seats, same rules, four agent mixes:

| Cell | Mostly cautious | Mostly evidence | Coalition (informed) | Mixed |
|---|---|---|---|---|
| Control (1 Joker) | 64.8% | 12.7% | 2.8% | 53.5% |
| Two Jokers | 50.5% | 7.4% | 1.6% | 47.0% |

The spread between profiles (≈60 pp) dwarfs every dual-Joker knob (≤25 pp). **The largest balance lever in
the whole model is information quality, not the number of Jokers** — which is the argument for the Desk,
exchange and committees being decided on play-feel rather than on "it would help detectives".

---

## 3. One variant per decision (10 seats, mixed agents)

Each row changes exactly one thing relative to the default dual-Joker cell (47.0% Jokers).

| Cell | Jokers win | 95% CI | Rounds | Eliminations | Timeouts | Penalty waves / match | Correct accusations / match |
|---|---|---|---|---|---|---|---|
| default (2 Jokers) | 47.0% | 43.9–50.1 | 1.89 | 6.18 | 0 | 0.00 | 0.92 |
| D-1 known | 49.9% | 46.8–53.0 | 1.87 | 6.20 | 0 | 0.00 | 0.88 |
| D-1 unknown | 46.9% | 43.8–50.0 | 1.91 | 6.18 | 0 | 0.00 | 0.92 |
| D-3 either | 46.6% | 43.5–49.7 | 1.91 | 6.16 | 0 | 0.00 | 0.92 |
| D-3 both (identities secret) | **32.0%** | 29.2–35.0 | 2.25 | 6.18 | 126 | 0.00 | 1.00 |
| D-4 pair | **40.7%** | 37.7–43.8 | 1.92 | 6.06 | 0 | 0.01 | 1.79 |
| D-5 allowance on detectives | 47.2% | 44.1–50.3 | 1.91 | 6.20 | 0 | 0.00 | 0.98 |
| D-6 shared reward | 47.1% | 44.0–50.2 | 1.88 | 6.17 | 0 | 0.00 | 0.96 |
| D-6 no reward | 46.5% | 43.4–49.6 | 1.89 | 6.16 | 0 | 0.00 | 0.93 |
| D-7 target on detectives | **71.5%** | 68.6–74.2 | 1.48 | 5.93 | 0 | 0.00 | 0.76 |
| D-8 collective per Joker | 49.9% | 46.8–53.0 | 1.89 | 6.21 | 0 | 0.05 | 0.92 |

**Ranking by size:** D-7 (~+24 pp) ≫ D-3 (−15 pp) > D-4 (−6 pp) > D-1 (+3 pp) > D-5/D-6/D-8 (≤1.5 pp,
inside each other's intervals).

---

## 4. Sensitivity cells (each changes an assumption, not a rule)

| Cell | What it changes | Jokers win (mixed unless stated) | Reading |
|---|---|---|---|
| Coalition agent | detectives share information (stands in for committees/exchange) | 1.2% [0.7, 2.1] | Informed detectives nearly shut the Joker side out — the reason §6 of the spec calls committee caps a design question, not a nicety |
| Deceptive Joker | a Joker reveals in round 3 to bait accusations (`revealBait` 0.5) | 46.4% [43.3, 49.5]; reveal reached in 8.9% of matches | The bait works only if enough detectives take it; one Joker cannot reach the five-identifier wave alone |
| Disconnected seats | 10% of seats never act | 55.4% [52.3, 58.5] | Absent players help the Joker side by ~8 pp — reconnect quality is balance |
| Victory order | Joker victory checked first | 45.1% [42.0, 48.2] | Within noise: ties do not arise (F-SIM-1) |
| Pair costs two | a pair that names two innocents counts as two wrong identifications | 45.3% [42.2, 48.4] | Corrects only part of the pair's gift (D-4 stays strong at 40.7%) |
| Everything cautious, passive Joker | the low-aggression pole | 49.8% [46.7, 52.9] | The mode is not knife-edge on aggression |

---

## 5. Findings from the harness

- **F-SIM-1 — Victory precedence is not a balance lever.** With victories checked after every action, a
  detective's fourth mystery and a Joker's final elimination almost never land in the same action; the
  order switch changed the outcome in **0 of 500** matched-seed trials. Precedence is an engine-ordering
  question (`DetectiveGameEngine.kt:534,551,645,862`), not a mode option. The harness asserts this rather
  than pretending to measure it (`edges.mjs`).
- **F-SIM-2 — Two Jokers get *weaker* at realistic sizes in this model**, because the elimination target
  stays on `N`. Whether that is true of the real game depends on how much a Joker's misdirection is worth,
  which is A-11 and unmeasured.
- **F-SIM-3 — The pair accusation is a large informational gift** (correct accusations per match 0.92 →
  1.79, −6 pp for the Joker side) even when the strict double-cost reading is applied.
- **F-SIM-4 — The collective penalty is nearly unreachable.** It requires `⌈N/2⌉` distinct detectives to
  identify correctly; mean waves per match are 0.00–0.05 across every cell. The penalty as written is a
  trap that a table must walk into *together*, and D-8's variants are therefore indistinguishable. If the
  penalty is meant to be reachable under two Jokers, the threshold's *shape* has to change — an owner
  decision.
- **F-SIM-5 — The largest lever measured is information quality**, not any Joker question: the quality gap
  between agent mixes is ~60 pp, roughly 2.5× the largest dual-Joker knob.
- **F-SIM-6 — Both-Jokers-must-survive (D-3) has a second-order cost the brief does not mention**: under
  the A-6 operationalisation, a *single* detective naming a *single* Joker voids the Joker side's win.
  That is a large, cheap detective play, and it is the kind of rule a play-test finds in ten minutes and a
  spreadsheet never finds.

---

## 6. Limits, stated

- **The model is not the engine.** Numbers are properties of the model; the engine is the rules. Nothing
  here was produced by `packages/engine-core`, and no game code was executed.
- **Pacing is calibrated, not measured.** `sweep.mjs` chose the action budget so the control lands in a
  40–60% zone for mixed agents; a different pace moves every absolute number (though not the ordering of
  the decision cells, which is what the table is for).
- **Agents are simple.** They do not bluff, do not model each other, do not chat, and do not learn. A
  human table that deduces well looks like the coalition cell, and that cell is a warning about the model's
  sensitivity, not a prediction about people.
- **Round length is actions, not minutes.** "Rounds" here is how many rounds a match lasted, not a clock.
- **No human play.** Consistent with `PAR-1`: 0 of 26 parity rows have been played on hardware, so no claim
  here can be checked against real tables yet.
- **Two Jokers at 4 seats is degenerate** and is labelled so; the mission asks for 4/6/8/10/12 where valid.

---

## 7. What the harness cannot answer

Whether the mode is fun; whether a Joker's misdirection feels good; whether a table will accept two Jokers
at ten seats; whether the late-reveal bait is attractive to a human; whether D-2 (a Joker channel) is safe
to moderate. Those need a play-test and an owner decision — in that order.
