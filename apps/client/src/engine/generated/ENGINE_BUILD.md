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
| Sources | `dd10b565a05ef4383ba5081ceeec59f4e3a27aec23b12c73a6b857bdcdeab616` |
| Size | 477,664 bytes as generated, 71 KB gzipped (Vite minifies it to ~42 KB in the lazy chunk) |
| sha256 | `b5fde513adab6453674096ab2cb68e5eff41447c6bfd047f2bf06c2ae0b5fd0e` |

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
