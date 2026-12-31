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
