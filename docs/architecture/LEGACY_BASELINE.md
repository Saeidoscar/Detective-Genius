# Detective Genius — Legacy Baseline & Preservation Record

**Baseline Commit SHA:** `d027ab8c7656fa704b84169e0eb75c8293632c6d`  
**Target Branch for V2:** `arena/664bbefb-detective-genius`  
**Legacy Package ID:** `com.detectivegenius`  
**V2 Package ID:** `com.detectivegenius.online` (Android) / `com.detectivegenius.online.v2` (Web/Desktop)  
**Date:** December 2026

---

## 1. Preservation Invariants

1. **Non-Destructive Development:**  
   The legacy Android application, pure Kotlin engine, and standalone build pipeline (`./build-apk.sh`) remain 100% buildable, signed, and testable independently.
2. **Distinct Application Identity:**  
   The V2 release uses independent application IDs, installation footprints, manifest namespaces, local storage namespaces, and API versions to guarantee that installing or running V2 never overwrites or corrupts legacy V1 installations.
3. **Independent Release Pipelines:**  
   - Legacy Release: `release/DetectiveGenius-release.apk` (v1.0.1, code 2). **SHA-256 measured on `2981268`: `43eac3f001c1dd445c1104a369c7e161013b06ba83ebff19138d740c5c4d0519`.** The previously recorded `e756dbc7…` could not be reproduced from any tracked artifact, and GitHub releases `v1.0.0`/`v1.0.1` carry no attached assets.
   - V2 Release: Dedicated multi-platform build targets (`v2/`).

---

## 2. Verified Legacy Test & Build Baseline

> Re-measured 2026-12-17 by executing every suite (see `docs/architecture/PHASE_0_AUDIT.md` §3).

- **Engine Test Suite:** 23 test functions, all passing (9,000 assignment-solver simulations, 500 deterministic match simulations). Executed as `EngineTestSuiteKt`.
- **Network Test Suite:** 10 test functions, all passing over real sockets.
- **Frontend Suites:** 4 jsdom suites, 46 assertions, all passing.
- **Standalone Build:** Passes AAPT2 resource compilation, kotlinc bytecode compilation, Google D8 dexing, 4-byte ZipAlignment, and dual Google v2/v3 signing. Verified by a clean build in a container with no JDK and no Android SDK.
- **Reproducibility:** **not reproducible.** A clean rebuild produced `d148e27f…` against the committed `43eac3f0…`, because toolchain versions are unpinned and signing embeds timestamps. Artifact hashes in this repository do not prove provenance until CI pins versions.

These are `fun main()` entry points rather than a test framework, but assertions throw and therefore exit non-zero on failure (verified by injecting a deliberate failure). `scripts/verify-suites.sh` runs them all and returns a single exit code.
