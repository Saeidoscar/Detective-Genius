#!/usr/bin/env bash
# Verifies the built V2 test APK, and refuses to bless an artifact it cannot prove.
#
# Run by CI after `assembleDebug`, but deliberately a plain script: it can be run
# by hand against any build, and every check is readable without the Actions UI.
#
# Usage: scripts/verify-v2-apk.sh [path/to/app-debug.apk]
#   ANDROID_HOME must point at an Android SDK (aapt + apksigner live in build-tools).
#
# Exit codes: 0 all checks passed · 1 a check failed · 2 a tool is missing.
set -uo pipefail

# Run from the repository root, whatever directory the caller used: every path
# below is repository-relative, and the CI job for the shell sets a
# working-directory of its own.
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT" || { echo "verify: FAILED — cannot enter $REPO_ROOT" >&2; exit 1; }

APK_INPUT="${1:-}"
OUT_DIR="artifacts/android"
TARGET="$OUT_DIR/DetectiveGenius-V2-test.apk"
EXPECTED_PACKAGE="com.detectivegenius.online"
EXPECTED_VERSION_NAME="2.0.0"
EXPECTED_VERSION_CODE="1"
V1_PACKAGE="com.detectivegenius"

step() { echo "verify: $1"; }
fail() { echo "verify: FAILED — $1" >&2; exit 1; }

first() { sed -n 1p; }

# --------------------------------------------------------------- collect
if [ -z "$APK_INPUT" ]; then
    APK_INPUT=$(find apps/client/android/app/build/outputs/apk/debug -name '*.apk' 2>/dev/null | sort | first)
fi
[ -n "$APK_INPUT" ] || fail "no APK found (did assembleDebug run?)"
[ -f "$APK_INPUT" ] || fail "APK not found at '$APK_INPUT'"
mkdir -p "$OUT_DIR" || fail "cannot create $OUT_DIR"
cp "$APK_INPUT" "$TARGET" || fail "cannot copy the APK to $TARGET"
step "artifact: $TARGET ($(stat -c %s "$TARGET" 2>/dev/null || echo '?') bytes)"

[ -n "${ANDROID_HOME:-}" ] || fail "ANDROID_HOME is not set"
AAPT=$(find "$ANDROID_HOME/build-tools" -name aapt -type f 2>/dev/null | sort -r | first)
APKSIGNER=$(find "$ANDROID_HOME/build-tools" -name apksigner -type f 2>/dev/null | sort -r | first)
[ -n "$AAPT" ] || fail "aapt not found under $ANDROID_HOME/build-tools"
[ -n "$APKSIGNER" ] || fail "apksigner not found under $ANDROID_HOME/build-tools"
command -v unzip >/dev/null 2>&1 || fail "unzip is not available"

# --------------------------------------------------------------- identity
BADGING=$("$AAPT" dump badging "$TARGET" 2>&1) || fail "aapt dump badging failed: $(printf '%s' "$BADGING" | head -c 400)"
PKG=$(printf '%s\n' "$BADGING" | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | first)
VERSION_NAME=$(printf '%s\n' "$BADGING" | sed -n "s/.*versionName='\([^']*\)'.*/\1/p" | first)
VERSION_CODE=$(printf '%s\n' "$BADGING" | sed -n "s/.*versionCode='\([^']*\)'.*/\1/p" | first)
MIN_SDK=$(printf '%s\n' "$BADGING" | sed -n "s/^sdkVersion:'\([^']*\)'.*/\1/p" | first)
TARGET_SDK=$(printf '%s\n' "$BADGING" | sed -n "s/^targetSdkVersion:'\([^']*\)'.*/\1/p" | first)
step "badging: package=$PKG version=$VERSION_NAME code=$VERSION_CODE minSdk=$MIN_SDK targetSdk=$TARGET_SDK"

[ "$PKG" = "$EXPECTED_PACKAGE" ] || fail "package is '$PKG', expected $EXPECTED_PACKAGE"
[ "$PKG" = "$V1_PACKAGE" ] && fail "package collides with V1 — it would replace the shipped app"
[ "$VERSION_NAME" = "$EXPECTED_VERSION_NAME" ] || fail "versionName is '$VERSION_NAME', expected $EXPECTED_VERSION_NAME"
[ "$VERSION_CODE" = "$EXPECTED_VERSION_CODE" ] || fail "versionCode is '$VERSION_CODE', expected $EXPECTED_VERSION_CODE"
[ -n "$MIN_SDK" ] || fail "minSdk is missing from the artifact"
[ -n "$TARGET_SDK" ] || fail "targetSdk is missing from the artifact"

# --------------------------------------------------------------- signature
# The test build is signed with the throwaway Android debug key. The V1 keystore
# is leaked (SEC-01) and must never appear here.
if ! SIGOUT=$("$APKSIGNER" verify --verbose --print-certs "$TARGET" 2>&1); then
    fail "the APK signature does not verify: $(printf '%s' "$SIGOUT" | head -c 400)"
fi
printf '%s\n' "$SIGOUT" | grep -qi "Android Debug" \
    || fail "the APK is not signed with the Android debug key: $(printf '%s' "$SIGOUT" | head -c 400)"
SIGNER=$(printf '%s\n' "$SIGOUT" | sed -n 's/^Signer #1 certificate DN: //p' | first)
step "signature verifies (${SIGNER:-Android Debug})"

# --------------------------------------------------------------- fresh assets
# A stale dist/ would make the artifact a lie about the commit it came from.
[ -f apps/client/dist/index.html ] || fail "apps/client/dist/index.html is missing — the web bundle was not built"
unzip -p "$TARGET" assets/public/index.html > /tmp/dg-apk-index.html 2>/dev/null \
    || fail "cannot read assets/public/index.html out of the APK"
LOCAL=$(sha256sum apps/client/dist/index.html | cut -d' ' -f1)
IN_APK=$(sha256sum /tmp/dg-apk-index.html | cut -d' ' -f1)
[ "$LOCAL" = "$IN_APK" ] || fail "the APK carries a stale web bundle (in APK $IN_APK, freshly built $LOCAL)"
step "the APK carries the bundle this run built"

# --------------------------------------------------------------- record
SHA256=$(sha256sum "$TARGET" | cut -d' ' -f1)
SIZE=$(stat -c %s "$TARGET")
printf '%s  %s\n' "$SHA256" "DetectiveGenius-V2-test.apk" > "$TARGET.sha256" || fail "cannot write the checksum sidecar"
[ -f artifacts/android/ANDROID_TEST_INSTRUCTIONS.md ] \
    || fail "artifacts/android/ANDROID_TEST_INSTRUCTIONS.md is missing"
if [ ! artifacts/android/ANDROID_TEST_INSTRUCTIONS.md -ef "$OUT_DIR/ANDROID_TEST_INSTRUCTIONS.md" ]; then
    cp artifacts/android/ANDROID_TEST_INSTRUCTIONS.md "$OUT_DIR/ANDROID_TEST_INSTRUCTIONS.md" \
        || fail "cannot copy the instructions next to the artifact"
fi

step "APK: $SIZE bytes, sha256 $SHA256"
step "V2 test APK verified: installs beside V1, debug-signed, assets current"
