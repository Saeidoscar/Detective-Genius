# ADR-0004: Authentication, Identity & Account Recovery

**Status:** Accepted  
**Date:** December 2026  
**Deciders:** Core Engineering Team  
**Consulted:** Master Product Brief §5, §13

---

## Context
Detective Genius V2 requires low-friction onboarding for new players while providing secure account persistence for online multiplayer, Clue Coin balances, and cosmetic inventory.

## Options Evaluated
1. **Option A: Mandatory Email/Password registration before playing**
   - *Pros:* Easy account recovery.
   - *Cons:* High churn rate; prevents casual party play.
2. **Option B: Dual-Tier Identity (Guest Sessions + Account Linking) (Recommended)**
   - **Tier 1 (Guest):** Instant play with an anonymous cryptographically generated UUID and local credential key. No personal data collected. Fully enables Local Play, Campaign, and casual lobbies.
   - **Tier 2 (Linked Account):** Players can link their guest account via email/password, Google Sign-In, or Apple ID. Unlocks cloud backup, cross-device sync, and purchase protection.

## Decision
We adopt **Option B**. Every user starts immediately with a secure guest identity. Account linking is accessible directly from Profile -> "Backup your account" with explicit explanation of backup benefits.

## Consequences
- Zero friction for party game nights.
- Complete compliance with privacy regulations (GDPR, COPPA) by minimizing data collection until the player explicitly requests account linking.
