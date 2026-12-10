# Conflicts, Reconciliations & Open Questions Register

**Document Version:** 1.0.0  
**Status:** Active  
**Precedence Framework:** Section 2.2 of Master Brief

---

## 1. Conflict Register

### CONFLICT-01: Base Wrong-Guess Allowance Formula
- **Source A (Legacy V1 Code & Docs):** `ValidationRules.kt`, `MAX_MISTAKES = 3`. All player counts have a fixed base allowance of 3 mistakes (eliminated on 3rd).
- **Source B (V2 Master Brief §7.5):** Updated owner rule:
  $$G = \lceil N \times 0.25 \rceil = \lfloor \frac{N + 3}{4} \rfloor$$
  A player is eliminated when their counted wrong guesses exceed $G$ (i.e. eliminated on the $(G + 1)$-th wrong guess).
  - $N=4 \implies G=1$, eliminated on 2nd
  - $N=6, 8 \implies G=2$, eliminated on 3rd
  - $N=10, 12 \implies G=3$, eliminated on 4th
  - $N=14, 16 \implies G=4$, eliminated on 5th
  - $N=18, 20 \implies G=5$, eliminated on 6th
- **Reconciliation & Decision:** The V2 product line implements the updated owner rule $G = \lceil N \times 0.25 \rceil$. The engine is configured with a versioned policy flag (`EngineRuleVersion.V1_CLASSIC` vs `EngineRuleVersion.V2_PROPORTIONAL`), preserving legacy behavior in V1 tests while applying the new proportional formula in V2 online and local matches.

---

### CONFLICT-02: Secret Joker Identification vs Base Guess Allowance
- **Source A (Master Brief §7.5 & §7.7):** Special Joker identification mechanics must not be silently merged into the base allowance $G$.
- **Source B (Existing Engine `DetectiveGameEngine.kt`):** Secret Joker identification has dedicated state tracking (`hasCorrectlyIdentifiedJoker`, `jokerIdentificationFailures`). A correct accusation yields a Golden Envelope bonus; 1st wrong forfeits unused bonus; 2nd wrong triggers immediate elimination (`SECOND_WRONG_JOKER_IDENTIFICATION`).
- **Reconciliation & Decision:** Secret Joker accusations are tracked independently of the 4 mystery challenge guesses. They do NOT increment the ordinary mystery guess counter, and ordinary wrong guesses do not trigger Joker accusation penalties. This prevents double-penalty bugs and respects the high-risk, high-reward nature of Joker hunting.

---

### CONFLICT-03: Offline Local Play vs Online Economy
- **Source A (Master Brief §1 & §6.4):** Offline local play must remain 100% first-class and must never require an account, internet connection, or Clue Coins.
- **Source B (V2 Unified Store §6.1):** One shared currency across persistent modes.
- **Reconciliation & Decision:** Local Play operates completely free of currency constraints. In Local Play, default cosmetic presets are available locally, and offline matches can be launched immediately as a guest with zero network or ledger access.

---

## 2. Open Questions for Owner Review

1. **Joker Bonus Mistake Scaling Bands:**  
   Currently, correct Joker identification awards a Golden Envelope granting bonus mistake allowances. Recommended scaling: $+1$ bonus for $N \le 8$, $+2$ for $10 \le N \le 16$, $+3$ for $N \ge 18$. Does the owner approve this scaling band?
2. **Collective Penalty Timing in Simultaneous Solves:**  
   If Detective A solves their 4th mystery in the exact same server tick that Detective B triggers the collective penalty threshold $\lceil N/2 \rceil$, does detective victory take precedence over collective elimination? (Recommended: Detective 4/4 solve takes priority as immediate victory).
