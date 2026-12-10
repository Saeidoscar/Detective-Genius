# Quality Engineering — Master Test Plan

## 1. Test Levels
1. **Unit & Mathematical Verification:** Pure Kotlin domain engine tests validating the $G = \lceil 0.25N \rceil$ formula and derangement distributions.
2. **Deterministic Match Simulations:** Automated simulation runs (500+ matches per run) covering all player counts ($N=4 \dots 20$) and edge cases.
3. **Integration Tests:** REST API validation, WebSocket packet flows, and session authorization checks.
4. **Multi-Client Concurrency Tests:** Simulated network packet drops, reconnection mid-round, and simultaneous guess evaluations.
5. **UI & Accessibility Tests:** Screen-reader traversal, Persian RTL alignment, touch target sizing, and high-contrast styling.
