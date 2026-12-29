# ADR-0005: Local Play Offline Networking Architecture

**Status:** Accepted  
**Date:** December 2026  
**Deciders:** Core Engineering Team  
**Consulted:** Master Product Brief §4.1, §7, §8

---


> **Superseded in part (2026-12-29):** "Local Play" now means only the
> same-device pass-the-phone game on one shared phone. LAN/Wi-Fi/hotspot
> peer-to-peer play was removed from the active client; Online play goes
> through the backend. Kept below as history.

## Context
A non-negotiable core principle of Detective Genius is that Local Play must remain 100% first-class, requiring zero internet access, zero account creation, and zero virtual currency.

## Options Evaluated
1. **Option A: Pure Peer-to-Peer Mesh (WebRTC/Wi-Fi Direct)**
   - *Pros:* No host device required.
   - *Cons:* Vendor-specific Android/iOS Wi-Fi Direct incompatibilities; fragmented group connections.
2. **Option B: Embedded Host Node + Multicast UDP Discovery + Pass-the-Phone Fallback (Recommended)**
   - **Mode 1 (Wireless LAN / Hotspot):** The host device runs an embedded, lightweight server. Other devices discover it via UDP broadcast on port 8889 or connect directly via hotspot gateway (`192.168.43.1`).
   - **Mode 2 (Pass-the-Phone):** Multiple players play on a single shared screen with confidential turn transitions.

## Decision
We adopt **Option B**. This preserves the verified offline multiplayer architecture of Detective Genius while providing a zero-dependency fallback for single-device gatherings.

## Consequences
- Guaranteed offline playability anywhere: camping, flights, basements, or remote locations without internet.
- Zero server hosting cost for local matches.
