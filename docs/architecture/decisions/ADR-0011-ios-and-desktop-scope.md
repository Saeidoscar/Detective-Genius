# ADR-0011: iOS leaves the 2.0 promise; desktop stays out

**Status:** Accepted
**Date:** 2026-12-17
**Deciders:** Product owner
**Consulted:** Register items D-3 (#53), V-3 (#56), PLAT-1 (#90), PLAT-2 (#91), decision D-5 (#54)

---

## Context

The V2 plan promised Android, iOS and web from one React client over a shared
Kotlin engine (ADR-0001, ADR-0008). Eight months in, the state of play is:

- **Android**: a Capacitor shell that builds in CI and has never run on a device
  (V-2). It is the only packaged target anyone can install.
- **Web/PWA**: builds, installs, works offline, and has no multiplayer by
  design, because an HTTPS page cannot reach a plain-HTTP LAN host (ADR-0009).
- **iOS**: nothing. No Xcode project, no `@capacitor/ios`, no build, no device.
  Producing one needs a Mac, a signing identity, $99/year, a second device
  matrix, and a store review per release.

Meanwhile the thing that actually gates the product is not platform count: it is
that **the V2 client has never rendered a real match on a phone** (PAR-1: 0 of 21
parity rows). Every hour spent on a fourth platform is an hour not spent on the
first one working.

## Decision

1. **iOS is dropped from the 2.0 promise.** V2 ships for Android and web. Register
   items V-3 (#56) and PLAT-1 (#90) are parked: they stay open as "not planned
   for 2.0", not as bugs to fix.
2. The **client stays platform-neutral**: no Android-only API in
   `apps/client/src`, no assumption that a Capacitor plugin exists. Adding iOS
   later remains a packaging problem, not a rewrite. This is what ADR-0008
   already bought.
3. **Desktop remains out of scope** (register item PLAT-2, closed 2026-12-17): the PWA runs in a desktop
   browser because browsers run it; nothing targets desktop as a product.
4. **Persian-first stays the default** (D-5, confirmed rather than changed): a
   stored choice wins, otherwise a browser that clearly prefers English gets
   English, everything else gets Persian. `resolveInitialLanguage` is the only
   place that decides, and it is tested.

## Consequences

- **Positive:** the release-critical path is Android-only plus a web build that
  already exists. The 2.0 checklist shrinks by a platform, a signing identity,
  a device matrix and a review process.
- **Positive:** "we support iOS" stops being a claim this repository cannot back.
  Claims that cannot be verified are the defect this project keeps finding in
  itself.
- **Negative:** an iOS audience is deferred, and if it is ever revisited the
  Capacitor project, signing and store work is a fresh start. That is accepted.
- **Neutral:** nothing in the code changes today. `apps/client/android` stays the
  only shell; `npm run check:shell` keeps proving the package identity so the two
  apps can still be installed side by side.

## Revisit when

PAR-1 is green (21/21 on device) **and** a Mac is available **and** there is a
reason to believe iOS installs would exceed the cost of maintaining a second
store, signing identity and device matrix. That is a new ADR, not a reopening of
this one.
