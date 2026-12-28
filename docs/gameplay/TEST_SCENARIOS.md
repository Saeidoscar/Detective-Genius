# Detective Genius — Test Scenarios & Deterministic Match Matrix

**Scope:** Automated Verification of V2 Canonical Rules  
**Execution Harness:** `EngineTestSuite` and V2 Multi-Platform Test Runner

---

## 1. Guess Economy Boundary Matrix

The allowance $A = \lceil N/4 \rceil + 1$ counts the wrong guesses a detective may
**survive**; the next one is fatal. `EngineTestSuite.testV2ProportionalWrongGuessAllowanceAcrossAllPlayerCounts`
walks every row and asserts the engine's own state, not just the formula.

| Scenario ID | Players ($N$) | Tolerated ($A$) | Safe State ($M = A$) | Eliminated State ($M = A + 1$) |
|:---:|:---:|:---:|:---:|:---:|
| **SCEN-01** | 4 | 2 | 2 wrong guesses $\rightarrow$ Active, last chance | 3rd wrong guess $\rightarrow$ Eliminated |
| **SCEN-02** | 6 | 3 | 3 wrong guesses $\rightarrow$ Active, last chance | 4th wrong guess $\rightarrow$ Eliminated |
| **SCEN-03** | 8 | 3 | 3 wrong guesses $\rightarrow$ Active, last chance | 4th wrong guess $\rightarrow$ Eliminated |
| **SCEN-04** | 10 | 4 | 4 wrong guesses $\rightarrow$ Active, last chance | 5th wrong guess $\rightarrow$ Eliminated |
| **SCEN-05** | 12 | 4 | 4 wrong guesses $\rightarrow$ Active, last chance | 5th wrong guess $\rightarrow$ Eliminated |
| **SCEN-06** | 14 | 5 | 5 wrong guesses $\rightarrow$ Active, last chance | 6th wrong guess $\rightarrow$ Eliminated |
| **SCEN-07** | 16 | 5 | 5 wrong guesses $\rightarrow$ Active, last chance | 6th wrong guess $\rightarrow$ Eliminated |
| **SCEN-08** | 18 | 6 | 6 wrong guesses $\rightarrow$ Active, last chance | 7th wrong guess $\rightarrow$ Eliminated |
| **SCEN-09** | 20 | 6 | 6 wrong guesses $\rightarrow$ Active, last chance | 7th wrong guess $\rightarrow$ Eliminated |

---

## 2. Invariant & Edge Case Scenarios

- **SCEN-10 (Joker Immunity):** Inject $G + 5$ wrong guesses and expired round timeouts directly on the Joker player ID. Assert Joker remains active with `isEliminated == false`.
- **SCEN-11 (Cumulative R1 Threshold):** In Round 1, Detective A solves 2/4 (qualifies), Detective B solves 1/4. Trigger Round 1 timeout. Assert Detective A advances to Round 2; Detective B is eliminated and their package is published.
- **SCEN-12 (Round 3 Timeout Joker Win):** Progress to Round 3 with active detectives holding 3/4 solved. Expire Round 3 timer. Assert `phase == FINISHED`, `winnerType == JOKER`, and reason indicates Round 3 timeout.
- **SCEN-13 (Collective Joker Penalty):** In $N=6$ match ($T_{\text{collective}} = 3$), 3 detectives submit correct Joker accusations. Assert all 3 accusers are eliminated atomically and their packages revealed publicly.
- **SCEN-14 (Flat Joker Reward):** At every even $N$, a correct accusation awards exactly
  $+1$ and `jokerRewardGranted` becomes true; a second correct identification is refused and
  pays nothing. Asserted by `testGuessEconomyFlatJokerRewardAcrossAllPlayerCounts`.
- **SCEN-15 (Recorded Forfeiture):** A detective earns the envelope, then names the wrong
  suspect. Assert `bonusMistakeAllowance` still 1, `forfeitedAllowance` 1,
  `totalMistakeAllowance` back to the ordinary allowance, `ordinaryMistakeAllowance`
  unchanged, and the seat still alive. Asserted by
  `testGuessEconomyForfeitureIsExplicitAndSparesOrdinaryAllowance`.
- **SCEN-16 (Rejections Are Free):** Wrong-phase, blank-suspect, unknown-seat and
  Joker-submitted guesses, a re-solve of a solved mystery, and a guess from an eliminated
  seat all leave the `PlayerProgress` record identical. Asserted by
  `testGuessEconomyRejectionsCostNothing`.
- **SCEN-17 (No Reset Across Rounds):** Mistakes spent in Round 1 are still spent in Round 2;
  a round transition changes `solvedChallenges`, never the allowance.
