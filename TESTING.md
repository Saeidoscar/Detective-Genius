# Detective Genius — Testing & Verification Report

## Test Execution Summary

### Pure Kotlin Engine Test Suite (`EngineTestSuite.kt`)
1. `testValidationRules`: Question length, duplicate check, player count bounds (4–20, even).
2. `testAssignmentSolverInvariantsAcrossPlayerCounts`: Single package invariants over 9,000 simulations.
3. `testCompleteGameFlowAndRules`: Lobby -> Question Creation -> Answering -> Distribution -> Investigation.
4. `testMysteryChallengesAndPartialCorrectnessSecrecy`: Deductions, duplicate guess guard, secrecy.
5. `testMistakesAndElimination`: Ordinary mistakes accumulation and elimination threshold.
6. `testWinnerDeterminationAndImmediateVictory`: Solving 4/4 in any round grants immediate detective victory.
7. `testRoundsAndCumulativeQualification`: Round 1 needs 2/4; Round 2 needs 3/4; qualification timeout eliminations.
8. `testRoundTimersFormula`: Duration equals `originalPlayerCount * 5` minutes per round.
9. `testJokerPermanentImmunity`: Direct attempts to eliminate Joker with any reason are rejected without mutations.
10. `testJokerCompleteDatabaseDistribution`: Complete read-only dossier delivered privately to Joker only.
11. `testPublicEvidencePackageReveal`: Eliminated ordinary detective's evidence package is made public to all players.
12. `testSecretJokerIdentificationAndBonusMistakes`: Private Golden Envelope, bonus mistake allowance, first wrong forfeit, second wrong elimination.
13. `testCollectiveJokerIdentificationPenalty`: Atomic elimination of all players who submitted correct Joker accusations when collective threshold `ceil(N / 2)` is reached ($N$ explicitly includes the Joker; verified for $N=4$ threshold 2, and $N=6$ threshold 3).
14. `testJokerVictoryByEliminationTarget`: Elimination target `ceil(2N/3)` achieved triggers Joker win.
15. `testJokerVictoryByRound3Timeout`: Round 3 timeout without 4/4 solver triggers Joker win.
16. `testWillSubmissionAndValidation`: 45-second Will opportunity upon detective elimination.
17. `testSnapshotAndRestoreWithNewRules`: Persistence and state recovery of round state, revealed packages, and correct identifiers.
18. `testDataPrivacySanitization`: Client views sanitized with zero secret leaks.

### Networking & Protocol Test Suite (`NetworkTestSuite.kt`)
1. `testDiscoveryAndQrCode`: QR payload encoding, decoding, and input validation.
2. `testMultiClientMultiplayerAndStateSync`: 4 clients connected, ready status, state synchronization.
3. `testPrivateChatStrictIsolation`: Private chat delivered exclusively to intended recipient.
4. `testDuplicateMessageProtection`: Deduplication via messageId cache.
5. `testJokerPrivacyAndWillBroadcastingOnWire`: Zero Joker identity/database leaks to non-Joker clients; public Will broadcast.
6. `testJokerIdentificationAndPublicEvidenceOnWire`: End-to-end wire testing of secret Joker accusation and public package reveal.

**Status:** 24/24 Tests Passed (100% Pass Rate).

---

## Local Multiplayer Engine Suite (JavaScript / jsdom)

The shared-device engine is verified against the shipped asset tree — the suite
boots `app/src/main/assets/www/index.html` itself, so it cannot drift from what
the APK contains.

```
cd tests/local-multiplayer
npm install
npm test
```

- `engine.test.js` — 15 cases: full initialization through the real UI, player
  switching in sequence and at random, independent guessing/histories,
  independent mystery progress, evidence isolation, the Joker archive and its
  access gate, round persistence, elimination reveals, restart cleanliness, UI
  consistency, the pass-the-phone handoff gate, the no-first-player-fallback
  invariant, and save/resume round-tripping.
- `smoke.test.js` — 10 cases: boot, navigation across all 15 screens,
  localisation, chat, scenario replay, the badge renderer, roster id uniqueness,
  and the handoff gates on the question and answer turns.
- `toggles.test.js` — 11 cases: the Settings sound/haptic switches stay native
  checkboxes (the audio layer reads `.checked`), each one is a labelled row drawn
  by the `dg/controls.css` component, tapping the row fires exactly one `change`,
  `playSfx()` still obeys the sound switch, the choice survives a relaunch, and
  the single sound switch drives the master audio controller with no duplicate
  control left on the screen.

- `language.test.js` — 10 cases: dictionary parity in both languages, every
  `data-i18n` / `data-i18n-placeholder` key resolving, no Persian character left
  anywhere after switching to English (hidden modals included), no stray Latin
  word after switching to Persian, placeholders following the switch, the
  script-built panels (radar, store, lobby, board) re-rendering, and the visual
  layer rebuilding its own cards.

Architecture and root-cause notes: `docs/LOCAL_MULTIPLAYER_STATE.md`.
Settings switch behaviour notes: `docs/SETTINGS_SWITCHES.md`.
Localization rules and guarantees: `docs/LOCALIZATION.md`.
