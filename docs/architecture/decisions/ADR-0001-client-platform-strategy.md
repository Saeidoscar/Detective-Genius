# ADR-0001: Cross-Platform Client Architecture Strategy

**Status:** Accepted  
**Date:** December 2026  
**Deciders:** Core Engineering Team  
**Consulted:** Master Product Brief §11

---

## Context
Detective Genius V2 targets Android, iOS, Windows, Linux, and Progressive Web Apps (PWA) with full bilingual support (Persian RTL and English LTR), responsive layouts across mobile, tablet, and desktop viewports, and 100% offline local multiplayer support.

## Options Evaluated
1. **Option A: Pure Kotlin Multiplatform + Compose Multiplatform for all platforms (including Wasm/Web)**
   - *Pros:* Maximizes Kotlin code reuse across all targets.
   - *Cons:* Compose Multiplatform for Web/Wasm has known limitations regarding Persian bidirectional text shaping, bundle sizes, accessibility trees, and mobile browser compatibility for PWA.
2. **Option B: Flutter for native mobile/desktop + Web**
   - *Pros:* Single UI codebase, good canvas rendering.
   - *Cons:* Requires rewriting the entire pure Kotlin game engine into Dart or maintaining an expensive native FFI bridge; larger engine binary sizes.
3. **Option C: Hybrid Multi-Platform Strategy (Recommended)**
   - **Shared Domain Core:** Pure Kotlin domain engine and protocol DTOs for JVM/Android and backend services.
   - **Unified Responsive Client Application (PWA / Web / Native Container):** Built using standard HTML5/TypeScript/CSS3 design tokens with native bidirectional RTL support, service workers for offline caching, WebSockets for realtime online multiplayer, and Android/Desktop web containers (Android WebView / Electron / Tauri) providing seamless cross-platform deployment.

## Decision
We adopt **Option C**. The client UI and shell are implemented using responsive, standards-based web technologies optimized for PWA and packaged into native wrappers for Android, iOS, Windows, and Linux. The game engine remains pure, deterministic, and shared with backend micro-services.

## Consequences
- **Positive:** True 100% cross-platform parity on day one. Persian RTL typography and Bidirectional text render natively in all modern browsers without canvas font shaping bugs. Instant PWA installation on desktop and mobile.
- **Negative:** Native platform bridges (Android permissions, Keychain, in-app billing) require modular platform adapters.
