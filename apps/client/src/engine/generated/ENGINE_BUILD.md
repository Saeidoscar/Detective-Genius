# `engine.js` — the canonical rules, compiled for the browser

This directory holds a **build output that is committed on purpose**.

`engine.js` is `packages/engine-core` — the same Kotlin that the LAN host runs on
the JVM — compiled to a single ES module. It is what makes the pass-the-phone
mode real: one phone can run a complete game with no host, no network and no
second implementation of the rules.

| | |
|---|---|
| Built from | `packages/engine-core/src/commonMain` + `src/jsMain` |
| Kotlin compiler | 2.5.0 (`kotlin-compiler` from npm, or any `kotlinc-js`) |
| Module | ES module, `-target es2020`, DCE on |
| Export | `LocalTable` (`com.detectivegenius.bridge.LocalTable`) |
| Sources | `a82bc5c87a8e10839915231fd88e6455003781f5a8e815203e84ae770b97c5e7` |
| Size | 470,750 bytes as generated, 70 KB gzipped (Vite minifies it to ~42 KB in the lazy chunk) |
| sha256 | `3703b14d76489832b8b259a4cb029f88a59b8bedf9485965e63664889fef0db2` |

## Regenerating

```bash
./scripts/build-local-engine.sh           # rebuild and overwrite engine.js
./scripts/build-local-engine.sh --check   # fail if the committed file is stale
```

The script needs a JDK (17+) and `kotlinc-js`. If `kotlinc-js` is not on `PATH` it
fetches the pinned compiler from npm into `.engine-toolchain/` (git-ignored) —
no Gradle and no Android SDK are involved, which is why this can be rebuilt on a
machine that has never built the app.

Staleness is checked by `scripts/check-local-engine.mjs`, which CI runs in the
**React client** job. It hashes the engine sources and compares that fingerprint
with the `Sources` line above — no JVM, no Kotlin, no Gradle — and fails when the
rules changed without this file being rebuilt. That is the only way a change to
the rules could silently fail to reach the offline game.

## Why not build it during `npm run build`

The client build must not require a JVM. It also must not require the internet to
fetch a compiler. Committing the artifact keeps `npm ci && npm run build`
self-contained; the CI check keeps it honest.

## Editing rules

Do **not** edit `engine.js` or `engine.d.ts`'s exported surface by hand. Change
`packages/engine-core`, then rebuild. `LocalTable`'s methods are the host-side
verbs (`questions`, `answers`, `guess`, `accuseJoker`, `will`, `tick`, `view`),
and each one delegates its decision to `DetectiveGameEngine`; the projection it
returns is produced by `WireEncoding`, the same allowlist the HTTP host uses.
