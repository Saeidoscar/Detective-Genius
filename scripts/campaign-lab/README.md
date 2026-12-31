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
