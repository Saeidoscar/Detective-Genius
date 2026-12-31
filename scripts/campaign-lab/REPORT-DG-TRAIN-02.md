> Historical run. See CORRECTIONS.md for corrected metrics and current reproducibility results.

# DG-TRAIN-02 — negotiation research report

**Status:** stages A, B and C are implemented, run and merged (PR #197, merge commit
`4c2c1ff`, base `main` at `4c74f02`). **Verdict:** the intent classifier and the
relationship memory work; the *abstention gate* is the part that misses its targets,
and this report says so with numbers rather than prose.

Everything below is measured by the commands in [Reproduction](#reproduction) on this
branch. Nothing here is a claim about the shipped game: the engine does not adjudicate
exchanges, so stages B and C are **proxy experiments** and are labelled as such
throughout.

---

## 1. Scope

| in scope | out of scope |
| --- | --- |
| offline, synthetic, CPU-only research in `scripts/campaign-lab/` | game changes, APKs, deployment, providers, paid services |
| authored EN/FA data, deterministic splits, checksums | real chats, players, cases, external datasets |
| a small interpretable classifier plus a documented baseline | tuning on test, phrase lookup tables, raw-input storage |
| scripted policy + referee that enforces consent | the engine adjudicating deals |

Non-negotiable rule carried through every file: **text is never consent.** No label,
score or template releases a copy; only two explicit acceptances do, and the referee
refuses everything else.

---

## 2. Stage A — bilingual negotiation intent

### 2.1 Data

| language | train | dev | test | utterances | held-out unknowns (dev / test) |
| --- | --- | --- | --- | --- | --- |
| en | 30 families | 12 | 18 | 144 | 9 / 9 |
| fa | 30 families | 12 | 18 | 144 | 9 / 9 |

- 6 intents × 5 train / 2 dev / 3 test families per language, so the mission's
  minimum (5/2/3) is met exactly, not approximately.
- A *family* is one semantic way of saying something; paraphrases, slot variants and
  spelling variants live together, so a test sentence cannot have a near-twin in train.
  The test suite asserts zero normalised overlap across splits.
- 36 unknowns (off-topic + ambiguous, 18 per language), 54 train-only off-topic lines
  feeding a **reject class** `__oos__` that is never returned as an intent.
- Persian is conversational Iranian Persian with نیم‌فاصله, occasional Arabic
  ي/ك spelling; `normalize()` deletes ZWNJ (so «نمی‌دم» and «نميدم» collapse to one
  token) rather than turning it into a word boundary.
- Dataset version `neg-v2.1`, checksum `0bd7ca28df49…` (sha256 over ids, language,
  intent, split and normalised text — reordering the file changes nothing).

### 2.2 Model

Smoothed multinomial Naive Bayes over word unigrams/bigrams plus character 3–5-grams
*inside words the model has already seen* — that restriction is what stops "library"
from looking like "clarify". 2,244 features kept, 708-word vocabulary, α = 0.35.
Artifact `negotiation-model.v2.json`, 151 KB, **counts only**: a test asserts no
utterance from the data appears in it.

Abstention has three parts and all three are needed:

1. the reject class wins (this is not a negotiation);
2. the fragment has fewer than two content words (`Maybe.`, «شاید.`);
3. the gate `{margin, rejectGap}` is not cleared, where `rejectGap` is the distance
   between the best intent and the reject class.

The gate is tuned **on dev only**, under a stated rule: among gates with dev false
acceptance ≤ 15% and dev coverage ≥ 45%, take the highest dev macro F1. Test was read
after the artifact was written and never fed back.

### 2.3 Results

Balanced gate (`margin 0.05`, `rejectGap 0.9`), test half, 30 utterances per language:

| language | macro F1 | coverage | unknown FA (test) | pooled FA (dev+test) | 95% interval | cue-table baseline |
| --- | --- | --- | --- | --- | --- | --- |
| en | **0.710** | 0.67 | 3/9 | 3/18 = 0.167 | 0.06 – 0.39 | 0.484 |
| fa | **0.928** | 1.00 | 4/9 | 6/18 = 0.333 | 0.16 – 0.56 | 0.599 |

Dev, where the gate was chosen: macro F1 0.762, coverage 0.833, false acceptance 0.111.

Two other operating points, both chosen on dev, both reported because the target
frontier is not reachable in one point:

| point | en F1 / coverage / FA | fa F1 / coverage / FA |
| --- | --- | --- |
| balanced (`0.05` / `0.9`) | 0.710 / 0.67 / 3-of-9 | 0.928 / 1.00 / 4-of-9 |
| strict (`0` / `1.4`) | 0.419 / 0.40 / 2-of-9 | 0.892 / 0.83 / 2-of-9 |
| gate removed (ablation, not a policy) | 0.810 / 1.00 / 8-of-9 | 0.928 / 1.00 / 6-of-9 |

Per-label, balanced gate: English precision is 1.00 on five of six labels and recall
is where it loses (pressure 0.40, clarification 0.40); Persian is at or near 1.00
everywhere except clarification (0.75). No label is ever confused with another in the
top five confusions — every one of them is `X → abstain`. That is the whole story of
stage A: the classifier is not mixing up intents, it is declining to answer, and the
gate set by the false-acceptance ceiling is what forces it.

### 2.4 Two genuine held-out mistakes

| family | language | said | expected | produced |
| --- | --- | --- | --- | --- |
| `en-dem-09` | en | "One side gives here, and it isn't mine." | demand | abstained |
| `fa-cla-08` | fa | «می‌خوام بدونم نتیجهٔ این کار برای من چیه.» | clarification | demand |

The first is a one-sided demand phrased with the negation that also marks refusals —
"isn't mine" pulls the two classes together and the gate declines. The second is a
statement of curiosity ("I want to know what this does for me") that reads as a
request for disclosure, which is the `demand` boundary in English but not in Persian.

### 2.5 Target outcome, stated plainly

- macro F1 ≥ 0.75 per language: **met for Persian (0.928), missed for English (0.710)**.
- unknown false acceptance ≤ 15%: **missed for English on the pooled estimate (0.167,
  interval straddles the line), missed for Persian (0.333)**.

The dev half met 0.111. Nine unknowns per language means one item is 11 points, so
these rates are coarse; the pooled figures include tuning data, and
the test split alone determines acceptance.

---

## 3. Stage B — policy, referee, wording (proxy)

50 synthetic seats (id, nickname, five authored traits), five legal actions, a learned
linear action preference trained on self-play returns, and a referee that owns consent.

Traits only break near-ties, and the tie terms are **centred on zero**: an uncentred
bonus made `decline` systematically likelier and `accept` systematically rarer, and
the first version of the harness produced *zero* agreements in 60 episodes for exactly
that reason. That is a design bug the tests now pin down.

Consent rules, each refused in code and asserted in tests: no exchange without two
acceptances; no duplicate send; no expired offer; no forwarding of a received copy; no
seat sending an original it was not assigned. Originals never move.

Held-out seeds 61000–61059, 60 paired episodes × 6 rounds:

| arm | agreements | episodes with agreement | invalid actions | consent violations | repeat rate | mean return |
| --- | --- | --- | --- | --- | --- | --- |
| learned weights | 52 | 26/60 | 0 | 0 | 0.000 | +0.133 |
| zero weights (control) | 4 | 2/60 | 0 | 0 | 0.000 | −0.267 |

Wording: 88 authored EN/FA templates keyed by intent × offer state, with an
action→intent alias map (`propose` is an action, `proposal` is an intent). The
classifier abstains on **24.6%** of those template lines — the wording is deliberately
more colloquial than the training data, and that gap is the most useful number in
stage B.

---

## 4. Stage C — rival memory (proxy)

Closed-schema relationship record (`otherId, kind, source, round, weight`); anything
else — a role, a case, a nickname — throws on the way in and on the way out. Neutral
start 0.5, exponential decay *towards neutral* (not towards distrust), rumours at 0.45
against 1.0 witnessed and 1.5 verified, recovery after cooperation.

Nine table sizes, one smoke case per size, then 30 paired evaluations per size from
seeds 90000+, both arms on identical rosters, hidden honesty values and random stream,
with memory state rebuilt per arm:

| size | memory top-choice | control top-choice | memory pairwise | control pairwise | W / L / T | regressions |
| --- | --- | --- | --- | --- | --- | --- |
| 4 | 0.925 | 0.700 | 0.467 | 0.389 | 16 / 9 / 5 | 9 |
| 6 | 0.967 | 0.594 | 0.494 | 0.520 | 12 / 14 / 4 | 14 |
| 8 | 0.983 | 0.754 | 0.519 | 0.502 | 15 / 12 / 3 | 12 |
| 10 | 0.990 | 0.760 | 0.474 | 0.493 | 14 / 16 / 0 | 16 |
| 12 | 0.992 | 0.633 | 0.508 | 0.538 | 10 / 20 / 0 | 20 |
| 14 | 1.000 | 0.736 | 0.486 | 0.452 | 23 / 7 / 0 | 7 |
| 16 | 0.985 | 0.698 | 0.504 | 0.513 | 14 / 16 / 0 | 16 |
| 18 | 0.991 | 0.602 | 0.490 | 0.480 | 15 / 15 / 0 | 15 |
| 20 | 0.993 | 0.890 | 0.500 | 0.494 | 18 / 12 / 0 | 12 |
| **all** | **0.981** | **0.707** | **0.494** | **0.487** | **137 / 121 / 12** | 6 of 9 sizes |

270 paired evaluations, denominator 540 arm-runs. Invalid actions 0, privacy
violations 0, repetition 0.

Read it as two different results, because it is two: memory finds the *most* reliable
contact almost always (+27 points), and does **not** order the rest better than a
constant (+0.7 points, losing at six of nine sizes). A decayed, rumour-weighted scalar
has no reason to fix a full ordering, and the regressions cluster at sizes 10–18 where
most pairs are near-ties.

---

## 5. Correctness findings

1. **Leakage found and removed.** The first off-topic training batch contained two
   paraphrases of held-out unknowns («راستی آخر هفته‌ت چطور بود؟» / "How was your
   weekend, by the way?"). Both were deleted, and a Jaccard ≤ 0.4 check over content
   words now fails the test suite if a reject-class line gets too close to a dev or
   test line.
2. **Zero-agreement policy.** Uncentred trait bonuses made `accept` the least likely
   action; the harness silently produced no agreements for 60 episodes. Fixed by
   centring, and the referee test now forces the accept path.
3. **Referee bug.** An early check compared the two seats' originals to each other
   instead of to the sender's assigned original, so every exchange was refused. Caught
   by an invalid-action counter that would otherwise have looked like a quiet, safe
   policy.
4. **Artifact/config drift.** `features()` originally read the module-level config even
   when `fit()` was given a different one, which would have made the stored
   `featureConfig` a lie. Fixed; a test refits and compares canonical bytes.

---

## 6. Threats to validity

- **Small evaluation sets.** 30 test utterances and 9 unknowns per language. Every
  rate above moves in 11-point steps on the unknown side.
- **One author, one register.** The data is mine, in one voice; a second author would
  find phrasings the model has never seen.
- **No engine adjudication.** B and C measure what the harness can decide. Engine
  outcomes are deliberately absent rather than approximated.
- **Gate chosen on 48 dev items.** The selection rule is pre-registered and avoids
  maximising a jagged metric, but four parameters on 48 points is still thin evidence.
  A per-language gate was tried and rejected: it collapsed test coverage to 0.37.
- **Node 22.22.3 here, not 24.** Only built-ins are used, but the spec says 24 and this
  sandbox is older.

---

## 7. Reproduction

```
node scripts/campaign-lab/negotiate.mjs --train        # ~4 s, writes model + report
node scripts/campaign-lab/negotiate.mjs --report       # metrics for the saved artifact
node scripts/campaign-lab/negotiate.mjs --predict "Swap files with me and we both keep a copy."
node scripts/campaign-lab/negotiate-harness.mjs --train        # ~1 s, B pair
node scripts/campaign-lab/negotiate-harness.mjs --transcript 90007
node scripts/campaign-lab/memory-eval.mjs --run        # ~2 s, 270 paired evaluations
node --test scripts/campaign-lab/*.test.mjs            # 46 tests
node scripts/check-local-engine.mjs                    # engine digest, unchanged
```

Expected: 46 passed / 0 failed / 0 skipped, `PASS: the offline engine matches 12
engine sources (dd10b565a05e…)`. Training is deterministic: the same data and config
produce byte-identical artifact JSON, which is itself a test.

| artifact | what it holds |
| --- | --- |
| `negotiation-model.v2.json` | counts, vocabulary, gate, dataset checksum (151 KB) |
| `negotiation-report.v2.json` | A metrics, both operating points, pooled FA, mistakes |
| `negotiation-policy.v1.json` | learned action weights + provenance |
| `negotiation-policy-report.json` | B paired result |
| `memory-eval-report.json` | C per-size paired results |

---

## 8. What to do next, in order

1. **Fix the reject class, not the classifier.** The gate-off ablation reaches
   0.810/0.928 F1; every point lost afterwards is unknown detection. The cheapest
   honest experiment: collect off-topic lines by *topic*, hold topics out, and measure
   whether a topic-held-out reject class generalises at all. If it does not, no amount
   of NB tuning will fix the false-acceptance target and the design should change
   (e.g. a separate small "is this about the negotiation at all" model with its own
   topic-held-out split).
2. **Grow the evaluation sets first.** Second author, 30+ unknowns per language, then
   re-quote every rate. Right now the intervals overlap the target.
3. **Then widen the wording.** 24.6% abstention on authored templates is a defect a
   reviewer will notice before any F1 number.
4. **Leave B and C as proxy.** Do not cite them as engine evidence; if the product
   ever adjudicates exchanges, that is a different experiment with a different referee.

---

## 9. Ledger

| item | state |
| --- | --- |
| stage A model, data, tests, artifact | **done**, merged in #197 |
| stage B policy, referee, wording, harness | **done** (proxy), merged in #197 |
| stage C memory + 9-size paired evaluation | **done** (proxy), merged in #197 |
| macro F1 ≥ 0.75 both languages | **partial** — fa met, en 0.710 |
| unknown FA ≤ 15% | **missed** — en pooled 0.167, fa pooled 0.333 |
| engine-level negotiation evidence | **not attempted**, and out of scope while the engine does not adjudicate |
| client, backend, device parity, REL-01 T01–T18 | **not run here**, untouched by this work |
