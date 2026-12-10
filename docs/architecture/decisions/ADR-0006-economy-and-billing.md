# ADR-0006: Virtual Currency Ledger & Ethical Cosmetic Economy

**Status:** Accepted  
**Date:** December 2026  
**Deciders:** Core Engineering Team  
**Consulted:** Master Product Brief §6

---

## Context
Detective Genius V2 introduces a single virtual currency (**Clue Coins**) to support long-term development while strictly prohibiting pay-to-win mechanics and predatory monetization patterns.

## Principles & Non-Negotiables
1. **Single Visible Currency:** One unified balance for Clue Coins across all game modes.
2. **Cosmetic & Customization Only:** No purchases that provide gameplay advantages (no extra guesses, no clues, no role advantages, no timer boosts).
3. **No Gambling / Loot Boxes:** Transparent direct purchasing of specific cosmetic items.
4. **Offline Isolation:** Local Play is 100% free and does not require currency or store access.
5. **Double-Entry Ledger:** All balance mutations are recorded as immutable, server-authoritative ledger entries with unique transaction IDs and idempotency keys.

## Architecture
- **Ledger Model:**
  - `account_id`: UUID
  - `amount`: Signed integer (positive for earns/purchases, negative for spends)
  - `reason_code`: Enum (`CAMPAIGN_REWARD`, `ACHIEVEMENT_REWARD`, `STORE_PURCHASE`, `REFUND`)
  - `idempotency_key`: Client-supplied unique token preventing duplicate execution on retry.
- **Billing Adapters:** Server-side receipt validation via Google Play Billing API and Apple StoreKit 2 API. Client callbacks are never trusted as proof of payment.

## Consequences
- Compliant with App Store / Google Play digital goods guidelines.
- Protects game balance and player trust.
