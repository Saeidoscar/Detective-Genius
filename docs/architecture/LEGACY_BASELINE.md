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
   - Legacy Release: `release/DetectiveGenius-release.apk` (v1.0.1, code 2, SHA-256: `e756dbc7d4b878fdd10d50535d2316f236fa8cc56e21697e42df5919aabb78c7`).
   - V2 Release: Dedicated multi-platform build targets (`v2/`).

---

## 2. Verified Legacy Test & Build Baseline

- **Engine Test Suite:** 21 test suites passing (9,000 assignment solver simulations, 500 deterministic match simulations).
- **Network Test Suite:** 10 integration test suites passing.
- **Standalone Build:** Passes AAPT2 resource compilation, kotlinc bytecode compilation, Google D8 dexing, 4-byte ZipAlignment, and dual Google v2/v3 signing.
