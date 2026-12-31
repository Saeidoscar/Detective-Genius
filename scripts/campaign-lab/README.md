# Synthetic campaign lab

This is an offline baseline. Run from the repository root with Node 24. It imports the committed Kotlin/JS LocalTable, requires no API key or database, and has no path into matchmaking, profiles, rewards or live player data.

```bash
node scripts/check-local-engine.mjs
node --test scripts/campaign-lab/*.test.mjs
set -o pipefail
node scripts/campaign-lab/tournament.mjs 9 0 | gzip -n > /tmp/dg-pilot.jsonl.gz
gzip -t /tmp/dg-pilot.jsonl.gz
```

The two arguments are case count and starting seed. Start with nine for one game at each size. Each seed selects a table by cycling through the nine even sizes. Reproduce a line by rerunning one case with its seed on the same revision. Record the Git SHA with any archive. stdout contains one schema-v1 synthetic match per line. stderr contains aggregate outcomes. Each record includes the seed, ordered profile IDs (seat s0 onward), claim counts, guesses by mystery and basis, engine verdicts, eliminations on guesses, expired rounds and winner. Records omit raw text, answers, transport IDs, wall time and complete views. They support repeatable experiments, not reconstruction of a human match.

## What this measures

The referee handles the deal, question IDs, decisions, round expiry and verdict through the existing engine. Each seat can disclose three first-line clues in public chat. Detectives match statements to their own questions, answers and held evidence. A Joker can use its own dossier to plant false leads. Detectives remember failed guesses and sometimes speculate. No policy receives packet IDs, hidden assignments, a Joker database or another seat’s view. A quiet pass advances the engine clock to the actual deadline. The lab skips optional wills.

The 50 profiles vary recall, disclosure, risk and bluffing. They are hand-set parameters. The English clue sentences deliberately use exact matches and unique details, so results measure this fixture only. They cannot establish human difficulty, dialogue quality or balance. The bilingual classifier in agent.mjs is a separate experiment. It does not interpret conversations in this tournament.

The stage function sketches 20 levels with proposed Joker assignments at 4, 11, 14 and 20. It never forces a role, changes the existing nine-table progress experiment or affects a live game. Before integration, test ambiguous clues, reciprocity, multilingual conversations, and held-out opponents. Preserve a human-only online mode. Only optional Quick Match may fill vacancies with visibly identified AI. Keep live data collection off pending a privacy and retention design.

## Rival ranking v1

Run with Node 24 from the repository root. The default tournament still uses the original agents.

```sh
node scripts/check-local-engine.mjs
node --test scripts/campaign-lab/*.test.mjs
node scripts/campaign-lab/tournament.mjs 9 70000 --trained > /tmp/rivals.jsonl
node scripts/campaign-lab/train.mjs > /tmp/retrained.json
diff scripts/campaign-lab/rival-model.json /tmp/retrained.json
```

The fitted model is shared across profiles. It changes whom a detective picks when the existing policy chooses to speculate. Skill, willingness to take risks, openness and bluffing remain scripted. No changes to online play, accounts, real conversations, cosmetics or the Joker. There is no in-game campaign integration here.

Training uses 450 baseline matches at seeds 10000–10449, cycling through nine table sizes. Each accepted detective guess gives one binary label from the engine verdict. Features are computed from the pre-guess observation, including the detective's own evidence and the public statements. No raw dialogue or identities are saved. Regularized logistic regression ranks candidates within a mystery. Scores are relative, not calibrated odds. Features constant across candidates in a decision only adjust the fit.

Evaluation uses 60 unseen seeds per size, 50000–50539. Each deal runs with the original policy and again with a single rotating focus seat using the model against unchanged opponent policies. Count the focus seat's first speculative guess only, before the two runs can diverge. Count individual detective wins over all assigned seats, including unchanged Joker assignments as zero in both arms. Later play can diverge. The optional --trained tournament instead gives every detective the model.

This measures a fixed English exact-claim scenario with unique clue tokens. It cannot establish open-ended language understanding, personality recognition, human difficulty, generalization to new opponents or long-term trust. Reserve new seeds and new dialogue scenarios before tuning against these results.

## v2 negotiation intent model (DG-TRAIN-02, stage A)

A second, separate model. `agent.mjs` (`trainSeat`) is untouched: it is the v1
baseline and stays the thing the v2 work is compared against.

| file | what it is |
| --- | --- |
| `negotiation-data.mjs` | 120 authored phrase families (6 intents × en/fa × 5 train / 2 dev / 3 test), 36 unknowns (off-topic + ambiguous), 28+28 off-topic *training* lines for a rejection class, and `normalize()` |
| `negotiation-model.mjs` | features, smoothed multinomial Naive Bayes fit, the reject class, the abstention gate, the cue-table baseline, and the metrics |
| `negotiate.mjs` | CLI: `--train`, `--report`, `--predict "<text>"` |
| `negotiation-model.v2.json` | the artifact: counts, vocabulary, gate, dataset checksum. No sentences. |
| `negotiation-report.v2.json` | the metrics file produced by `--train`, for review without re-running |

Reproduce:

```
node scripts/campaign-lab/negotiate.mjs --train
node scripts/campaign-lab/negotiate.mjs --report
node scripts/campaign-lab/negotiate.mjs --predict "Swap files with me and we both keep a copy."
node --test scripts/campaign-lab/negotiation.test.mjs
```

Design commitments:

* **Splits are frozen by family before fitting.** A family is one way of saying
  something; paraphrases, slot variants and spelling variants live together, so a
  test line can never have a near-twin in train. The tests assert this.
* **Intent only.** The classifier says *what move this is*, never *what to do about
  it*; policy is `negotiation-policy.mjs`, wording is `negotiation-dialogue.mjs`.
* **Text is never consent.** The classifier has no "agree" label and no output that
  releases a copy; `accept` exists only as a policy action, and only an explicit
  mutual agreement releases anything.
* **Abstention is a first-class answer.** Three rules: the trained `__oos__` class
  fires (this is not a negotiation), the fragment has fewer than two content words,
  or the gate (`margin`, `rejectGap`) is not cleared. All thresholds are tuned on dev
  only; test is read once, after the artifact is written.
* **No raw input stored.** The artifact holds feature counts; a test asserts that no
  utterance from the data appears in it.

### Stage A result (test half, 30 utterances per language)

| language | model macro F1 | coverage | unknown false acceptance | cue-table baseline |
| --- | --- | --- | --- | --- |
| en | 0.710 | 0.67 | 0.333 (3/9) | 0.484 |
| fa | 0.928 | 1.00 | 0.444 (4/9) | 0.599 |

Nine unknowns per language cannot carry a 15% claim, so `negotiation-report.v2.json`
also reports the pooled rate over both halves (a measurement, never a selection input):

| language | pooled unknowns | pooled false acceptance | 95% interval |
| --- | --- | --- | --- |
| en | 3/18 | 0.167 | 0.06 – 0.40 |
| fa | 6/18 | 0.333 | 0.16 – 0.56 |

Stricter dev-selected operating point (`margin 0`, `rejectGap 1.4`): en 0.419 F1 /
0.40 coverage / 2-of-9 FA; fa 0.892 / 0.83 / 2-of-9. With the gate removed entirely
the classifier reaches 0.810 (en) and 0.928 (fa), but accepts 89% and 67% of unknowns
— that ablation is where the loss lives.

One finding worth keeping: the first off-topic training batch contained two lines that
were paraphrases of held-out unknowns («راستی آخر هفته‌ت چطور بود؟», "How was your
weekend, by the way?"). They were removed and a Jaccard ≤ 0.4 check over content words
now guards the reject class against exactly that mistake.

The macro-F1 target (≥0.75 both languages) is met for Persian at the balanced point
and missed for English; the false-acceptance target (≤15%) is missed on the test half
for both languages (dev was 0.111). Nine unknowns per language means one item is 11
points, and the reject class does not generalise from authored topics to unseen ones —
a bag-of-words detector with 180 training lines is the bottleneck, not intent
recognition.

## v2 negotiation policy, wording and harness (stage B)

| file | what it is |
| --- | --- |
| `negotiation-policy.mjs` | 50 synthetic seats with authored traits, five legal actions, a learned linear action preference, and the referee that owns consent |
| `negotiation-dialogue.mjs` | 88 authored EN/FA templates, keyed by intent × offer state, with an action→intent alias map |
| `negotiate-harness.mjs` | `--train` (fit + save weights), `--report`, `--transcript <seed>` |
| `negotiation-policy.v1.json`, `negotiation-policy-report.json` | weights and the paired report |

This is a **proxy experiment**: the engine does not adjudicate exchanges. What is
measured is what the harness can actually decide — agreements reached, illegal actions,
and whether a copy ever moved without two explicit acceptances.

Consent, enforced in code rather than in prose: `accept` is filtered out of the action
set unless an offer is pending *and* symmetric; the referee refuses exchange without
two acceptances, refuses duplicates, expiry, forwarding, and any seat sending an
original it was not assigned. Originals never move; only copies do.

Held-out seeds 61000–61059, 60 paired episodes, 6 rounds:

| arm | agreements | episodes with agreement | invalid | consent violations | repeat rate | mean return |
| --- | --- | --- | --- | --- | --- | --- |
| learned weights | 52 | 26/60 | 0 | 0 | 0.000 | 0.133 |
| zero weights (control) | 4 | 2/60 | 0 | 0 | 0.000 | −0.267 |

The classifier abstains on 24.6% of the authored template lines — the wording is
deliberately more colloquial than the training set, and that is a real gap, not a
rounding error.

## v2 rival memory (stage C)

`rival-memory.mjs` keeps a closed-schema relationship record (id, kind, source, round,
weight) with neutral start 0.5, decay towards neutral, rumours weighted 0.45 against
1.0 witnessed and 1.5 verified, and recovery after cooperation. `memory-eval.mjs`
runs nine table sizes (4–20), one smoke case per size, then 30 paired evaluations per
size from seeds 90000+.

Proxy metrics only (no engine outcomes): 270 paired evaluations, memory vs control
(no memory). Best-contact accuracy **0.981 vs 0.707**; full pairwise ordering
**0.494 vs 0.487** — paired 137 wins / 121 losses / 12 ties, with regressions at six
of nine sizes. Invalid actions 0, privacy violations 0, repetition rate 0 throughout.
Read that as: memory reliably finds the *most* reliable contact and does not
reliably order the rest, which is what a decayed, rumour-weighted scalar should do.
