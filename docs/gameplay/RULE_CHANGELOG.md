# Detective Genius — Rule Changelog

## [2.1.0-gameplay-upgrade] - 2026-12-17
### Changed
- **The shipped engine was running the V1 rule.** `DetectiveGameEngine.ruleSetVersion`
  defaulted to `V1_CLASSIC` and no caller — JS bridge, LAN host, online server — ever passed
  another value, so every match used a flat two tolerated mistakes no matter how many players
  sat down, while the V2 proportional formula was unit-tested on a path no player took. The
  default is `V2_PROPORTIONAL` now; `V1_CLASSIC` is an explicit opt-in nothing uses.
- **Free allowance (§1 of the Gameplay Upgrade):** the initial allowance is now
  $\lceil N \times 0.25 \rceil + 1$ **tolerated** wrong guesses, so a detective is
  eliminated on the $(\lceil N/4 \rceil + 2)$-th. At four seats that is two survived
  and death on the third (previously one survived, death on the second). One mistake
  more at every table size.
- **Elimination boundary made explicit:** the engine stores what a detective may
  *survive*; the test is `used > allowance`, not `used >= allowance`.
- **Joker reward is flat:** +1 mistake, once per detective per match, at every table
  size. The tiered 1/2/3 reward (never approved — see ORD-01) is removed, and a
  `jokerRewardGranted` guard makes "once" enforceable rather than intended.
- **Forfeiture is recorded:** a first wrong Joker identification moves the reward to
  `forfeitedAllowance` instead of silently zeroing it, so the seat can be told what it
  lost. The ordinary allowance is still untouched.
- **Wire protocol 2 → 3**, because snapshots written under the old economy store the
  elimination threshold where the engine now reads tolerated mistakes.

### Removed
- `ValidationRules.MAX_TOLERATED_MISTAKES` and `ELIMINATION_MISTAKES_THRESHOLD`
  (fixed-three leftovers of the V1 rule set, unreferenced).
- The `?: 3` projection fallbacks that turned "no data" into "three mistakes".

### Preserved
- Three-round cumulative targets 2/4, 3/4, 4/4 and the $5N$-minute round timers.
- Joker immunity and omniscience; Joker victory at $\lceil 2N/3 \rceil$ or round-3 timeout.
- Second wrong Joker identification eliminates immediately.
- Collective wave at $\lceil N/2 \rceil$, once per match, all correct identifiers together.
- Public evidence publication on elimination and the 45-second will window.

## [2.0.0-canonical] - 2026-12-10
### Changed
- **Base Wrong-Guess Allowance Formula (§7.5):** Replaced legacy fixed 3-mistake limit with dynamic formula proportional to original player count:
  $$G = \lceil N \times 0.25 \rceil = \lfloor \frac{N + 3}{4} \rfloor$$
  Detectives are eliminated on their $(G + 1)$-th incorrect mystery guess.
- **Independence of Joker Accusations (§7.5, §7.7):** Explicitly isolated secret Joker accusation errors from the base mystery guess counter $G$, preventing double-penalty bugs.

### Preserved
- Three-Round Cumulative Qualification thresholds (2/4 in R1, 3/4 in R2, 4/4 in R3).
- Per-round timer formula $T = 5N$ based immutably on $N_{\text{initial}}$.
- Round 3 timeout definitive Joker victory.
- Joker permanent immunity and elimination target $T = \lceil 2N/3 \rceil$.
- Single sealed evidence package model ($Q_k, A_l$) and derangement invariants.
- Collective Joker identification penalty threshold at $\lceil N/2 \rceil$.
- 45-second Will window and public evidence package disclosure upon elimination.
