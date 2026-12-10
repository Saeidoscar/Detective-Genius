# Operations — Deployment & Infrastructure Guide

## 1. Environments
- **Development (`dev`):** Local Docker compose stack with PostgreSQL and Redis.
- **Staging (`stage`):** Cloud-hosted staging environment with mock billing adapters.
- **Production (`prod`):** High-availability container cluster with managed PostgreSQL, Redis cluster, and multi-region CDN.

## 2. Zero-Downtime Deployment
1. Pre-deployment schema migration (additive backward-compatible migrations).
2. Blue/Green service rollout behind cloud load balancers.
3. Active match graceful drain: existing matches finish on old nodes while new lobbies route to new nodes.
4. Post-deployment smoke test verification.
