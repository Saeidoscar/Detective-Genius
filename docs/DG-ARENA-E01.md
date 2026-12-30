# Detective Genius · Arena assignments for PR #191

Work from the current head of Saeidoscar/Detective-Genius PR #191, branch `feature/reciprocal-evidence`. Record the exact SHA. Read AGENTS.md and apps/client/AGENTS.md. Run one assignment per session and branch. Use test data only. Return a reviewable diff, exact commands, results, limitations and the SHA tested. No merge, release, paid API, deployment, dependency bump, credential changes or gameplay redesign. Never print account tokens, messages, private views or raw WebSocket frames.

## Product decisions

Each player retains their original. Both obtain case-scoped read access to the other original only after two explicit choices. An acquired copy cannot be offered. This restriction applies to game actions. A person can still describe or bluff about what they saw. The Joker uses the same original-only protocol. No role data, attribution, private notebook or Joker database travels with a copy. Negotiation uses letters. A letter, a crossed offer or a call is never acceptance. Expire at 60 seconds, round boundary or loss of the same active connections. Preserve confirmed grants on reconnect and restart. No change to public evidence, canonical guesses, one-phone play or victory.

## A · Evidence QA · highest priority

Own tests only. Start with backend/server/src/test/kotlin/com/detectivegenius/backend/{ExchangeTest,MatchIntentHttpTest}.kt and scripts/test-pc-client.mjs. Use an isolated PostgreSQL 17 database and the commands in .github/workflows/pc-test.yml. JDK 21, Gradle 8.14 and Node 24. No production DB. Run the existing four-client test first. Then simulate:

1. Same pair offers simultaneously. Verify exactly one pending offer and zero copies. Decline, withdraw, retry and send stale accept against a later offer.
2. Race withdrawal and acceptance using a barrier. Verify a single committed result or no grant on both sides. A lost HTTP response followed by refresh may never duplicate a grant. Test DB rollback and restart.
3. Disconnect then replace either connection. Advance the clock through TTL and round change. Eliminate a participant before acceptance and after commitment. Verify only the eliminated original becomes public.
4. Force a Joker participant via test setup. Compare raw response **field names and counts only** across all seats. Verify original-only Q&A, no author or role fields, and no offer visible to bystanders. Repeat the chain A↔B then B↔C, checking C never receives A.
5. Exercise 4, 10 and 20 seats. Measure projected frame size and p95 latency. Report baseline versus candidate. Do not invent a pass threshold.

A privacy failure blocks release. Report the failing test before touching implementation. Record any timing side channels from global state-version changes separately.

## B · Language and visual QA · independent of A

Own English and Persian copy review and screenshots only. Review the seven rules, question suggestions, answering, desk, negotiation, evidence tabs, guesses, elimination, verdict, settings and profile. Look for leftover developer wording and contradictory references to holding one dossier. Keep the four official mysteries tied to the original. Never imply copying hardware, screenshots or paraphrases can be prevented. Use a single informal Persian voice, standard spelling, Persian digits and نیم‌فاصله. Keep player names isolated. English should read like one detective speaking to another.

Try an all-Persian game and mixed-script names. Capture synthetic examples at 360, 768 and 1280 px in both themes and with reduced motion. Check 20-seat scrolling, keyboard focus, incoming offers, cancel, expiry, stale offers, file switching, pin isolation and a reopened letter. Compare all ten prompts before play. Ask two native readers per language to flag unnatural wording if available. Mark unavailable review explicitly. Change only agreed strings and corresponding assertions. Never remove an assertion to obtain a pass.

## C · Synthetic campaign lab · independent of A and B

Own scripts/campaign-lab only. Run `node --test scripts/campaign-lab/agent.test.mjs`. Build a small reproducible held-out bilingual evaluation with original synthetic negotiations, including pressure, polite refusals, ambiguous offers, bluffing, short Persian replies and irrelevant input. Separate training and evaluation by scenario, not by translated string. Report confusion matrix, abstention rate and errors by language. Avoid claims of general dialogue intelligence from six examples.

Simulate independent seats across 4, 6, 8, 10, 12, 14, 16, 18 and 20. The current lab scores one simulated reputation point per distinct stage victory. It is an experiment. Treat any future profile reward as server-adjudicated and idempotent. No access to real chat, voices, full host state, correct answers, hidden roles, account history or personal photos. Do not import the lab into the live client. The assistant may flag a textual overlap, never mark an official deduction or accept an exchange.

For future cosmetic continuity, design a versioned manifest of approved asset IDs, parent revision, style seed, consent and provenance, with rollback and deletion. Keep appearance independent of competitive ability. No generation service, purchases, photo uploads or real profile writes.

## Working method and review

Use targeted red/green tests and fresh verification as in [Superpowers TDD](https://github.com/obra/superpowers/tree/main/skills/test-driven-development) and [verification](https://github.com/obra/superpowers/tree/main/skills/verification-before-completion). For UI use the project's pinned [Unslop](https://github.com/heydamir/unslop/blob/86c7e48a902b3ebab404a79489efdf16ae068773/skills/unslop/SKILL.md) and its RTL reference. Read only the assigned paths and relevant diff first. Avoid repeating full logs or running unrelated expensive builds on each edit. Cap failed attempts at two per distinct environmental blocker, then provide evidence and continue independent cases. No automatic external skill installs.

Return one concise table of tested, failed and unrun checks. Attach only redacted failures and synthetic screenshots. Separate PR per assignment. Keep A's review independent of implementation. No committees, multiple Jokers, live shows or additional public disclosure features.
