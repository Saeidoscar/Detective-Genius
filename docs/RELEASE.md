# Releasing Detective Genius V2

A signed artifact exists **only** as the output of CI from a tag, with a key that is
not in the repository.

## Where the APKs on the Releases page come from

| Release | Built by | Signed with | What it is |
|---|---|---|---|
| `v1.0.1` | already shipped | the V1 key in `keystore/` (leaked — SEC-01) | the installable game; CI attaches the very file in `release/` and refuses if its SHA-256 changed |
| `v2.0.0-test.*` | `.github/workflows/release-assets.yml` from a `v2.0.0-test*` tag | Android **debug** key | sideloadable test build: package `com.detectivegenius.online`, installs beside V1, plays a full match against a laptop host, cannot host by itself |

Nothing in the test path touches the owner's upload key, and `release.yml` refuses
`-test` tags outright, so a test tag can never masquerade as a production release.
To publish another test build: push a tag such as `v2.0.0-test.2` on `main`.

### Current state — 2026-12-25

| | |
|---|---|
| Shipped artifact | `release/DetectiveGenius-release.apk` — V1 1.0.1, `com.detectivegenius`, SHA-256 `43eac3f0…0519`. It is the one file `build-apk.sh` rebuilds byte for byte, and `v1-installable` refuses to publish it if that hash moved |
| Repository copy of the test build | `release/DetectiveGenius-V2-test.apk` — the identical bytes to the newest prerelease asset, with its `.sha256` beside it. It is **copied, not built**, by `.github/workflows/refresh-release-apk.yml`: V2 needs an Android SDK this repository does not vendor, so the trustworthy copy is the one CI verified, and the workflow holds the download to the release's own checksum before committing it |
| Latest prerelease | `v2.0.0-test.6` (2026-12-24) — debug-signed, `com.detectivegenius.online`, built from `main` at `a90f357` (the V2 profile overhaul): 8 476 723 bytes, SHA-256 `e0529231…4177`, also committed as `release/DetectiveGenius-V2-test.apk` |
| How far behind `main` | A long way. `main` is at `2e55eb3` and carries the whole online service, the durable room-code guard and the reload resume — `a90f357` has none of it. The committed APK is still the right *release*; it is simply not the current tree |
| Next candidate | `v2.0.0-test.7`, on the first `main` commit that passes all **twelve** CI checks. Cut it **after** the merge, not from a working branch: the workflow builds whatever commit the tag names and does not re-run the suites |
| Production | **Not possible yet.** It needs the owner actions below (upload key, Play App Signing, production tag) and a closed parity gate |

To publish another test build, from `main`:

```bash
git checkout main && git pull --ff-only
git tag v2.0.0-test.7 && git push origin v2.0.0-test.7
```

The tag is annotated and describes the build, so `git show v2.0.0-test.6` says what the
asset is without opening the Releases page.

Every test build installs **beside** V1 and can be updated in place by the next test build,
because all of them share `com.detectivegenius.online` and the debug key. Uninstall it before
installing a build signed with a different key.
 Everything below is the owner's path to the first release;
the agent cannot do steps 1–3 because they require credentials and a Play Console
account.

---

## 1. Create the upload key (owner, offline)

Do this on a machine you trust, never in the repository, never in CI.

```bash
keytool -genkeypair -v \
  -keystore dg-upload-v2.jks \
  -alias dg-upload-v2 \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=Detective Genius, O=Detective Genius, C=FI"
```

Keep two copies in separate places (a password manager and an offline backup).
**If this key is lost, you cannot ship an update to `com.detectivegenius.online`
again.** Play App Signing makes this survivable only after enrolment, and only
because Google holds the app-signing key rather than this upload key.

Record the certificate digest — it is what CI will compare against:

```bash
keytool -list -v -keystore dg-upload-v2.jks -alias dg-upload-v2 \
  | grep 'SHA256:'
```

## 2. Enrol in Play App Signing (owner)

1. Play Console → the app → *Setup → App integrity → Play App Signing*.
2. Enrol, and upload **the first AAB/APK built with this upload key** so Google
   can take over the app-signing key.
3. Write down the app-signing certificate SHA-256 that the Console shows. It is
   what users' devices will verify; the upload certificate is only what CI signs
   with.

This is decision **D-2** — see `docs/security/KEY_ROTATION.md` for why the old key
is not simply deleted.

## 3. Set the secrets (owner)

Repository → *Settings → Secrets and variables → Actions*:

| Secret | Value |
|---|---|
| `DG_UPLOAD_STORE_BASE64` | `base64 -w0 dg-upload-v2.jks` |
| `DG_UPLOAD_STORE_PASSWORD` | keystore password |
| `DG_UPLOAD_KEY_ALIAS` | `dg-upload-v2` |
| `DG_UPLOAD_KEY_PASSWORD` | key password |
| `DG_UPLOAD_CERT_SHA256` | the digest from step 1, lowercase, no colons |

## 4. Tag

The tag must equal `versionName` in `apps/client/android/app/build.gradle`;
the workflow refuses otherwise, because a release whose tag disagrees with the
installed version is a support incident waiting to happen.

```bash
# bump versionCode and versionName first
git tag v2.0.0
git push origin v2.0.0
```

`Release` then: builds, signs, verifies, and publishes with the SHA-256 in the
notes.

---

## What the workflow refuses to do

| Refusal | Why |
|---|---|
| Build without all five secrets | An unsigned or debug-signed "release" installs fine and cannot be updated through Play. Worse than no release. |
| Publish when the cert is not `DG_UPLOAD_CERT_SHA256` | A release signed by the wrong key is unshippable and unfixable after the fact. |
| Publish when the package is not `com.detectivegenius.online` | Signing V1's package by accident would overwrite the shipped app. |
| Publish from a tag that disagrees with `versionName` | Confusing two versions is a support burden with no upside. |
| Build at all on a non-tag push | Releases come from tags; branch builds are the `shell` CI job. |

## What is verified, and how

| Claim | Verification |
|---|---|
| The APK is signed | `apksigner verify --print-certs` |
| It is signed by the *configured* key | cert digest compared to `DG_UPLOAD_CERT_SHA256` |
| The package is V2's | `aapt dump badging` |
| The downloadable file is the built file | SHA-256 printed in the release notes and shipped as a `.sha256` |
| The signing path works at all | `dry-run` job: signs with a throwaway key and verifies it, on every PR touching the Android shell |

The dry run matters: before it existed, no code path had ever produced a signed
release artifact, so "we can sign a release" was an untested claim (register item
TEST-4).

## Verifying a download

```bash
sha256sum detective-genius-v2.0.0.apk
# compare with the SHA-256 in the release notes
```

An APK hash tells you the file is the one CI built. It does **not** tell you the
certificate is the one you expect — for that:

```bash
apksigner verify --print-certs detective-genius-v2.0.0.apk
```

## Reproducibility

V1's build is byte-identical across runs and CI enforces it. **V2's APK is not
reproducible**: Gradle, AGP and dependency versions are pinned, but signing
timestamps and packaging order make the bytes differ between builds. The hash in
the release notes therefore identifies *that* artifact, not "a build of that
commit". Making V2 byte-reproducible is separate work and is not claimed here.
