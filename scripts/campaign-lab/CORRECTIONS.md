# Campaign audit and offline play

The original report describes a historical run. Run the three commands below from this directory with Node 24.24.0. Repeating both training commands produced byte-identical model and report files locally. The B report now uses a portable path. The checked-in policy has been regenerated from the checked-in source.

```sh
node negotiate.mjs --train
node negotiate-harness.mjs --train
node memory-eval.mjs --run
node --test *.test.mjs
```

* A now uses the published unknown manifest for both tuning and reporting. English and Persian test false acceptance were 3/9 and 4/9. Both missed 15%. English macro F1 was 0.710, Persian 0.928. The historical pooled numbers include tuning examples. Free text must never grant consent.
* B produced agreements in 26/60 episodes against 2/60. Abstention on authored lines was 21.2% against 18.1%. These are proxy outcomes.
* C now draws the same observations in both arms, audits rankings for missing, repeated, nonfinite and unauthorized entries, excludes tables without eligible pairs from paired comparisons and awards half credit for tied scores. Compare only different reliability groups. Within each group the generator uses a single cooperation probability, so no individual ordering can be inferred. Mean across sizes was 0.933 vs 0.500, with 253 wins, 0 losses, 1 tie and 16 ineligible tables. Selecting any reliable contact reached 0.983 vs 0.709. This does not identify the most honest individual. The audit covers ranking validity and memory schema only.
* Campaign uses the Kotlin LocalTable, fitted suspect ranking and two response weights from B. Interview text, personality modifiers, exchanges, progression and turn scheduling are local rules for this mode. A and C stay experimental. No live multiplayer changes. The player always investigates as a detective. Leaving a case checkpoints the seed and submitted actions on this device. Discard or finish to remove the current transcript. Unsubmitted drafts are temporary. No cloud backup.
