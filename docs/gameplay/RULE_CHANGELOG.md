# Detective Genius — Rule Changelog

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
