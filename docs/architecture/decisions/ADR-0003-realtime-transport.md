# ADR-0003: Realtime Transport Protocol & Synchronization

**Status:** Accepted  
**Date:** December 2026  
**Deciders:** Core Engineering Team  
**Consulted:** Master Product Brief §8, §12.4

---

## Context
Online multiplayer matches, lobby coordination, chat, and round timer synchronization require low-latency, bidirectional, ordered communication capable of reconnecting gracefully after mobile network drops.

## Options Evaluated
1. **Option A: HTTP Long Polling**
   - *Pros:* Simple firewall traversal.
   - *Cons:* High HTTP header overhead, latency jitter, inefficient for live timers and rapid chat.
2. **Option B: WebSockets with JSON / Binary Protobuf (Recommended)**
   - *Pros:* Standardized bidirectional full-duplex socket, low framing overhead, native browser and mobile support, TLS encryption (WSS).
3. **Option C: WebRTC DataChannels**
   - *Pros:* Peer-to-peer latency.
   - *Cons:* Requires complex STUN/TURN infrastructure, complex peer mesh coordination, incompatible with strict server-authoritative state security.

## Decision
We adopt **Option B: WebSockets (WSS)** for live match orchestration, lobby state, and chat.
- All match events carry monotonic sequence numbers (`seq`).
- Clients acknowledge received events.
- Reconnecting clients submit their last received sequence number (`lastSeq`), and the authoritative server replays missed events or transmits a fresh authorized state snapshot.

## Consequences
- Reliable, low-latency live synchronization.
- Seamless recovery from transient mobile disconnections without match disruption.
