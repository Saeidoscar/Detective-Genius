# Joker and Will — Authoritative Gameplay Specification

**Repository:** `Saeidoscar/Detective-Genius`  
**Status:** Authoritative Canon Specification (Per `Detective_Genius_Corrected_Gameplay_Overhaul.md`)  
**Architecture:** Pure Engine (`game-engine`), Core DTOs (`core`), Network Host Server (`networking`), Web & Native UI (`app`)

## 1. Core Principles & Architecture

- **Authoritative Rules:** All match rules, roles, timers, cumulative round qualification, and eliminations are strictly enforced by the host engine.
- **Three Rounds Cumulative Engine:** Match is played across three rounds with cumulative qualification thresholds:
  - **Round 1:** Minimum 2 of 4 mysteries solved to advance.
  - **Round 2:** Minimum 3 of 4 mysteries solved in total to advance.
  - **Round 3:** Solve all 4 of 4 mysteries to win.
- **Per-Round Timer Formula:** `roundDurationMinutes = originalPlayerCount * 5` minutes per round. Obsolete 8-hour clocks and overtime are removed.
- **Permanent Joker Immunity:** The Joker can **NEVER** be eliminated by any mechanic or code path. The Joker does not solve mysteries, undergo round qualification, or make mystery deductions.
- **Complete Read-Only Database for Joker:** After evidence packages are assembled and distributed, the Joker receives the complete database containing all questions, answers, and package author/answerer/recipient mappings.
- **Public Evidence-Package Reveal:** Every eliminated ordinary detective's evidence package becomes public permanently to all players upon elimination for any reason.
- **Secret Joker Identification:** Active ordinary detectives can secretly accuse a suspect of being the Joker:
  - **Correct:** Private Golden Envelope feedback; grants bonus mistake allowance (`minOf(3, maxOf(1, (originalPlayerCount + 7) / 8))`).
  - **First Incorrect:** Forfeits unused bonus mistake allowance; base 3 allowances remain untouched.
  - **Second Incorrect:** Detective is eliminated immediately (`SECOND_WRONG_JOKER_IDENTIFICATION`); package revealed.
  - **Collective Penalty Threshold:** When distinct correct identifiers reach `(originalPlayerCount + 1) / 2`, all correct identifiers are eliminated atomically (`COLLECTIVE_JOKER_IDENTIFICATION_PENALTY`) and their packages revealed publicly.
- **Joker Victory Objective:** `ceil(2N/3)` detective eliminations (`(2 * originalPlayerCount + 2) / 3`), or Round 3 timeout without detective victory.
- **Immediate Detective Victory:** When any ordinary detective solves all 4 mysteries at any time in any round, immediate detective victory is declared.

## 2. Joker Elimination Target

| Original Players ($N$) | Joker Target $\lceil \frac{2N}{3} \rceil$ | Collective Threshold $\lfloor \frac{N+1}{2} \rfloor$ | Bonus Mistakes | Round Duration (Min) |
|---:|---:|---:|---:|---:|
| 4 | 3 | 2 | +1 | 20 min |
| 6 | 4 | 3 | +1 | 30 min |
| 8 | 6 | 4 | +1 | 40 min |
| 10 | 7 | 5 | +2 | 50 min |
| 12 | 8 | 6 | +2 | 60 min |
| 14 | 10 | 7 | +2 | 70 min |
| 16 | 11 | 8 | +2 | 80 min |
| 18 | 12 | 9 | +3 | 90 min |
| 20 | 14 | 10 | +3 | 100 min |

## 3. The Will System

When an ordinary detective is eliminated for any reason:
1. Marked eliminated with explicit `EliminationReason`.
2. Held evidence package is permanently revealed to all players.
3. If the game has not ended, one Will opportunity (Accusation, Revelation, or Question) is offered for 45 seconds.
4. Player transitions to spectator status.
