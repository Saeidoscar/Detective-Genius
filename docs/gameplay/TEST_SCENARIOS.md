# Detective Genius — Test Scenarios & Deterministic Match Matrix

**Scope:** Automated Verification of V2 Canonical Rules  
**Execution Harness:** `EngineTestSuite` and V2 Multi-Platform Test Runner

---

## 1. Base Wrong-Guess Formula Boundary Matrix

| Scenario ID | Players ($N$) | Allowed Wrong Guesses ($G$) | Safe State ($M = G$) | Eliminated State ($M = G + 1$) |
|:---:|:---:|:---:|:---:|:---:|
| **SCEN-01** | 4 | 1 | 1 wrong guess $\rightarrow$ Active | 2nd wrong guess $\rightarrow$ Eliminated |
| **SCEN-02** | 6 | 2 | 2 wrong guesses $\rightarrow$ Active | 3rd wrong guess $\rightarrow$ Eliminated |
| **SCEN-03** | 8 | 2 | 2 wrong guesses $\rightarrow$ Active | 3rd wrong guess $\rightarrow$ Eliminated |
| **SCEN-04** | 10 | 3 | 3 wrong guesses $\rightarrow$ Active | 4th wrong guess $\rightarrow$ Eliminated |
| **SCEN-05** | 12 | 3 | 3 wrong guesses $\rightarrow$ Active | 4th wrong guess $\rightarrow$ Eliminated |
| **SCEN-06** | 14 | 4 | 4 wrong guesses $\rightarrow$ Active | 5th wrong guess $\rightarrow$ Eliminated |
| **SCEN-07** | 16 | 4 | 4 wrong guesses $\rightarrow$ Active | 5th wrong guess $\rightarrow$ Eliminated |
| **SCEN-08** | 18 | 5 | 5 wrong guesses $\rightarrow$ Active | 6th wrong guess $\rightarrow$ Eliminated |
| **SCEN-09** | 20 | 5 | 5 wrong guesses $\rightarrow$ Active | 6th wrong guess $\rightarrow$ Eliminated |

---

## 2. Invariant & Edge Case Scenarios

- **SCEN-10 (Joker Immunity):** Inject $G + 5$ wrong guesses and expired round timeouts directly on the Joker player ID. Assert Joker remains active with `isEliminated == false`.
- **SCEN-11 (Cumulative R1 Threshold):** In Round 1, Detective A solves 2/4 (qualifies), Detective B solves 1/4. Trigger Round 1 timeout. Assert Detective A advances to Round 2; Detective B is eliminated and their package is published.
- **SCEN-12 (Round 3 Timeout Joker Win):** Progress to Round 3 with active detectives holding 3/4 solved. Expire Round 3 timer. Assert `phase == FINISHED`, `winnerType == JOKER`, and reason indicates Round 3 timeout.
- **SCEN-13 (Collective Joker Penalty):** In $N=6$ match ($T_{\text{collective}} = 3$), 3 detectives submit correct Joker accusations. Assert all 3 accusers are eliminated atomically and their packages revealed publicly.
