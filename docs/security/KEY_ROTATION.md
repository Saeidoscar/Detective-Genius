# Signing key lineage and rotation record

**Status:** ⏳ **PENDING — owner action.** Nothing in this document has been executed.
**Finding:** SEC-01 (see [`../KNOWN_ISSUES.md`](../KNOWN_ISSUES.md)) · **Decision:** D-2
**Waived until:** 2027-01-31 (`scripts/known-secret-findings.allowlist`)

---

## Why this cannot be done by an agent

The V1 release key is compromised in the ordinary sense: `keystore/detectivegenius-release.jks`
is committed, and its password is a literal in `build-apk.sh` and as a fallback in
`app/build.gradle.kts`. Anyone who can read the repository can sign an update for
`com.detectivegenius`.

Rotation is not a code change. It requires:

1. a Play Console account (Play App Signing enrolment),
2. a new upload key generated on hardware the owner controls,
3. accepting a new app-signing lineage in Google's console.

The agent has none of those, and deleting the keystore from the index without them
would not revoke anything — it would only break the V1 build (`build-apk.sh` signs
with it) and the byte-reproducibility gate that depends on a signed APK.

## Current lineage

| App | Package | Signing identity | State |
|---|---|---|---|
| V1 (shipped) | `com.detectivegenius` | `keystore/detectivegenius-release.jks`, alias `detectivegenius` | **Compromised.** Key and password both in the repository. |
| V2 (new) | `com.detectivegenius.online` | none yet — CI reads `DG_UPLOAD_*` secrets | **Blocked on D-2.** No upload key exists, so no signed V2 release can be produced. |

V2's package is new, so it has no users and no signing history to protect. That is
the one advantage of this situation: V2 can start clean, as long as it never
reuses V1's key. `docs/RELEASE.md` is the procedure.

## The rotation plan (owner)

1. Generate `dg-upload-v2.jks` offline; never commit it. → `docs/RELEASE.md` §1
2. Enrol V2 in Play App Signing; Google holds the app-signing key. → §2
3. Store the five `DG_UPLOAD_*` secrets. → §3
4. Tag the first release; confirm the workflow's cert check passes. → §4
5. **Only after** the first V2 release is live: decide V1's fate. V1 and V2 are
   different packages, so V1's compromised key cannot be used to update V2 —
   but it *can* still sign V1 updates, which is why V1 should be retired (M8)
   rather than maintained.
6. Then, and only then, remove the V1 keystore from the index and delete the
   literal password from the build. Do both in one reviewed commit, together with
   deleting the three waivers in `scripts/known-secret-findings.allowlist`. The
   secret scan will fail if a waiver is left behind, and will fail if the material
   is removed without the waiver — deliberately, so the two cannot drift apart.

## What M7 did and did not do

**Done (verified):**

- A CI release path exists that signs only with secrets and refuses otherwise
  (`.github/workflows/release.yml`), including a **dry-run job** that signs with a
  throwaway key and verifies the certificate on every PR touching the shell. The
  signing configuration is therefore exercised, not assumed.
- The keystore waiver is now **path-scoped**: `SEC-01-KEYSTORE` covers exactly the
  two pre-existing files. A newly committed keystore is reported as `NEW-KEYSTORE`
  and fails immediately (negative-tested). Previously the waiver would have
  covered any keystore added before 2027-01-31.
- The password is no longer republished in documentation — three audit documents
  quoted it verbatim; they now say `<V1 release password>`. It remains in git
  history, which is why rotation, not redaction, is the fix.
- `gitleaks` runs on the working tree in CI with a config that names its exceptions
  and explains them (`.gitleaks.toml`).

**Not done, deliberately:**

- The V1 keystore is still in the index, and the password is still in `build-apk.sh`
  and `app/build.gradle.kts`. Removing them without rotation would break the
  legacy build and revoke nothing.
- No upload key was generated. There is no `DG_UPLOAD_*` secret. The release
  workflow has never produced a *published* artifact — only a dry run.

The honest summary: **M7 built the machine that will rotate the key, and proved it
turns. The key itself is still the owner's to turn.**
