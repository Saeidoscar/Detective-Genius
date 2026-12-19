# Build & Verification

**Last verified:** 2026-12-17 on a clean container with **no JDK and no Android SDK installed**.

This documents the build that actually runs. It is not the Gradle build described in `README.md`; see §5.

---

## 1. One command

```bash
./build-apk.sh          # ~2 min cold, ~40 s warm
```

Produces `release/DetectiveGenius-release.apk`, `-Testing-1.0.1.apk`, `-debug.apk`.
`release` and `Testing` are the same binary; the debug variant is signed with the debug key.

The script bootstraps everything it needs:

| Tool | Source | Pinned by |
|---|---|---|
| JDK + keytool | `jdk4py` from PyPI | `JDK4PY_VERSION` |
| Kotlin compiler | `kotlin-compiler` from npm | `KOTLINC_NPM_VERSION` |
| AAPT2, bundletool | `bare-apk` from npm | `BARE_APK_VERSION` |
| `android.jar` (API 34) | `Sable/android-platforms` on GitHub | `ANDROID_PLATFORMS_REF` (commit) |
| APK info | `apkutils` from PyPI | `APKUTILS_VERSION` |

All five values live in **`scripts/toolchain.env`** — the single source of truth. The build refuses to start if that file is missing, specifically so that it cannot silently fall back to "whatever is latest".

Set `DG_FORCE_PINNED_JDK=1` to ignore a preinstalled JDK and use the pinned one (CI does this).

---

## 2. Reproducibility

The pipeline is **deterministic given a fixed toolchain**.

| Date | Build | SHA-256 (release) |
|---|---|---|
| 2026-12-17 | run 1 | `d148e27f2ab4b2a547bddd0f7459b84c30a0e7abb1ffc73e3f947f11da1d5d70` |
| 2026-12-17 | run 2 | `d148e27f…5d70` (identical) |
| 2026-12-17 | run 3, from-scratch toolchain bootstrap | `d148e27f…5d70` (identical) |

`resources.arsc` is 4-byte aligned at offset 1347252 and both v2/v3 signatures verify on every build.

**Scope of the claim:** consecutive builds on the same host with the pinned toolchain produce identical bytes, including after deleting `tools/` and `build/` so every download runs again. Cross-host identity additionally requires the same JDK — hence `DG_FORCE_PINNED_JDK` in CI.

**The committed APK is not that artifact.** The tracked `release/*.apk` is `43eac3f0…`, built with an older, unpinned toolchain. From M1 onward, the only artifact that means anything is the one CI produced for a specific commit; the tracked binaries remain as the V1 baseline record until M8.

CI enforces this with a two-build comparison (`.github/workflows/ci.yml`, job `build`) that fails on any difference.

---

## 3. Tests

```bash
scripts/verify-suites.sh            # everything, one exit code
scripts/verify-suites.sh --kotlin   # engine + networking
scripts/verify-suites.sh --js       # the four jsdom suites
```

| Suite | Contents | Entry point |
|---|---|---|
| engine | 23 test functions, 9,000 solver simulations, 500 match simulations | `EngineTestSuiteKt` |
| networking | 10 test functions over real sockets | `NetworkTestSuiteKt` |
| javascript | 4 jsdom suites, 46 assertions | `npm test` in `tests/local-multiplayer` |

Platform neutrality of the engine is a separate gate:

```bash
scripts/verify-targets.sh
```

Compiles `packages/engine-core/src/commonMain` with both the JVM compiler and the JavaScript compiler, then greps for `java.*`, `Math.*`, `System.*`, `kotlinx.*` and `synchronized`. This is what decision D-1 rests on; it is verified to fail when a JVM-only API is introduced.

Each assertion throws `AssertionError`, which exits the JVM with code 1; the wrapper propagates it. This is verified, not assumed — a deliberately broken assertion was injected and the wrapper exited 1.

---

## 4. Secret scan

```bash
scripts/check-secrets.sh
```

Fails on tracked keystores, literal password assignments, and Gradle credential fallbacks. Because SEC-01 is still open, the current findings are waived in `scripts/known-secret-findings.allowlist` **with a 2027-01-31 expiry**; the scan auto-fails after that date. The scan never writes a secret into its own source — detection is by shape, and matched values are redacted from output.

---

## 5. The Gradle path

`gradle :app:assembleDebug` in `README.md` **does not work as written**:

- `gradle/wrapper/` contains only `gradle-wrapper.properties` — there is no wrapper jar, so `./gradlew` cannot start.
- No release has ever been built this way; `build-apk.sh` is the shipped path.
- The Compose dependencies in `app/build.gradle.kts` are never exercised, because the app is a WebView (see `PHASE_0_AUDIT.md` §4).

`README.md` will be corrected when the V2 build lands (M5). Until then, treat `build-apk.sh` as the only supported build.

---

## 6. What a green build does *not* prove

- That the app runs on a device. Nothing here executes Android code; the dex is produced and structurally verified only.
- That the WebView page works at runtime. The jsdom suites cover that separately and are the closest thing to a runtime check.
- That the release is safe to distribute — see SEC-01 / R-1. The current signing key is compromised; do not publish builds made with it.
