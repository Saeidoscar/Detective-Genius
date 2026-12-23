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
| Sources | `e17454075d7b81ed23a56b270cfc8d26dc391b8861b518faa4aef2931666363b` |
| Size | 446,414 bytes as generated, 66 KB gzipped (Vite minifies it to ~42 KB in the lazy chunk) |
| sha256 | `519ab1b81ef268dcf2787d0951e4339d65256d695950495e83fc8701fa616e9d` |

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
