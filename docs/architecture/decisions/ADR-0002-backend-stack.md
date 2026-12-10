# ADR-0002: Backend Architecture & Technology Stack

**Status:** Accepted  
**Date:** December 2026  
**Deciders:** Core Engineering Team  
**Consulted:** Master Product Brief §12

---

## Context
Online V2 requires genuine server-authoritative multiplayer orchestration, matchmaking, user identity, transactional Clue Coins ledger, campaign AI opponents, and social systems (friends, clubs) capable of serving thousands of concurrent matches with low latency.

## Options Evaluated
1. **Option A: Microservices Architecture (Distributed Kubernetes Cluster)**
   - *Pros:* Independent scaling of ledger, matchmaker, and game servers.
   - *Cons:* Premature operational complexity, network hop latency, distributed transaction complexity for game states.
2. **Option B: Modular Monolith on Kotlin/Ktor or Node.js/TypeScript (Recommended)**
   - *Pros:* Single deployable artifact with strictly bounded internal domains (Auth, Lobby, Match, Ledger, Social, Campaign, AI). Simple deployment via Docker/containers, high-throughput in-memory state coordination, zero inter-service network overhead during matches.
3. **Option C: Serverless Functions (AWS Lambda / Cloudflare Workers)**
   - *Pros:* Auto-scaling.
   - *Cons:* Cold starts, lack of persistent in-memory match state for real-time timers and WebSocket rooms, higher long-term cost for constant WebSocket connections.

## Decision
We adopt **Option B: Modular Monolith**. The V2 backend is designed as a modular monolith running in Node.js/TypeScript (or Kotlin/Ktor) with clean internal domain boundaries. State persistence uses PostgreSQL for relational data and transactional ledger, with in-memory authoritative room state machines backed by Redis for pub/sub clustering.

## Consequences
- Fast developer velocity and simple local testing.
- Low operational cost.
- Clear module boundaries allow future extraction of high-throughput services (e.g. Matchmaker or Ledger) if scale warrants.
