#!/usr/bin/env bash
#
# Builds the pass-the-phone engine: `packages/engine-core` compiled to JavaScript
# for the web client, written to `apps/client/src/engine/generated/engine.js`.
#
#   ./scripts/build-local-engine.sh
#
# Staleness is checked without a JVM by `scripts/check-local-engine.mjs`, which
# compares a fingerprint of the engine sources against the one recorded here.
# That is the check CI runs; it needs neither Gradle nor Kotlin.
#
# Why a committed build output: the offline game must work in a browser that has
# never seen Gradle or a JVM, and the client build (`npm run build`) must not
# depend on a Kotlin toolchain. The artifact is therefore checked in, and CI's
# `--check` mode is what stops it drifting from the sources it claims to be.
#
# Why this pipeline instead of Gradle: Gradle's Kotlin/JS tasks emit a Node
# module laid out for `kotlinc`'s own runtime and task wiring. The client needs a
# single self-contained ES module with one export, and it needs it to come out
# byte-identical on every run (the CI check compares bytes, not behaviour). The
# straightforward `kotlinc-js` klib -> JS pipeline gives exactly that, and the
# Gradle build still compiles the same `jsMain` sources in the engine job, so a
# source-level mistake fails there too.
#
# Requirements: Java 17+ (`JAVA_HOME` or `java` on PATH) and `kotlinc-js`.
# If `kotlinc-js` is absent, the pinned compiler is fetched once from npm into
# `.engine-toolchain/` (git-ignored); no Gradle, no Android SDK.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENGINE_VERSION="${ENGINE_VERSION:-2.5.0}"
OUT="$ROOT/apps/client/src/engine/generated/engine.js"
TOOLCHAIN="$ROOT/.engine-toolchain"
BUILD_DIR="$(mktemp -d)"
if [ "${1:-}" = "--check" ]; then
  echo "note: --check moved to scripts/check-local-engine.mjs (no JVM needed)." >&2
  exec node "$ROOT/scripts/check-local-engine.mjs"
fi
if [ "${1:-}" != "" ]; then
  echo "usage: $0" >&2
  exit 2
fi

cleanup() { rm -rf "$BUILD_DIR"; }
trap cleanup EXIT

# --------------------------------------------------------------- java
if [ -z "${JAVA_HOME:-}" ]; then
  if command -v java >/dev/null 2>&1; then
    JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v java)")")")"
    export JAVA_HOME
  else
    echo "error: no JDK found. Set JAVA_HOME, or install one (Java 17+)." >&2
    exit 1
  fi
fi
if [ ! -x "$JAVA_HOME/bin/java" ]; then
  echo "error: JAVA_HOME=$JAVA_HOME does not contain bin/java." >&2
  exit 1
fi

# --------------------------------------------------------- kotlinc-js
# A candidate is only usable when the JS standard library sits in its ../lib:
# a `kotlinc-js` from a package that ships the JVM compiler alone looks right and
# fails three steps later.
usable() {
  local bin="$1"
  [ -n "$bin" ] && [ -x "$bin" ] || return 1
  [ -f "$(dirname "$bin")/../lib/kotlin-stdlib-js.klib" ]
}

find_kotlinc() {
  usable "${KOTLINC_JS:-}" && { echo "$KOTLINC_JS"; return; }
  usable "${KOTLIN_HOME:-}/bin/kotlinc-js" && { echo "$KOTLIN_HOME/bin/kotlinc-js"; return; }
  if command -v kotlinc-js >/dev/null 2>&1; then
    usable "$(command -v kotlinc-js)" && { command -v kotlinc-js; return; }
  fi
  echo ""
}

KOTLINC="$(find_kotlinc)"
if [ -z "$KOTLINC" ]; then
  if ! usable "$TOOLCHAIN/package/bin/kotlinc-js"; then
    echo "kotlinc-js not found; fetching kotlin-compiler@$ENGINE_VERSION from npm once…"
    rm -rf "$TOOLCHAIN"
    mkdir -p "$TOOLCHAIN"
    ( cd "$TOOLCHAIN" && npm pack "kotlin-compiler@$ENGINE_VERSION" >/dev/null 2>&1 && tar xzf kotlin-compiler-*.tgz )
  fi
  KOTLINC="$TOOLCHAIN/package/bin/kotlinc-js"
fi
if [ ! -x "$KOTLINC" ]; then
  echo "error: could not obtain kotlinc-js." >&2
  exit 1
fi

# The JS standard library ships inside the same distribution.
LIB_HOME="$(cd "$(dirname "$KOTLINC")/../lib" && pwd)"
STDLIB="$LIB_HOME/kotlin-stdlib-js.klib"
if [ ! -f "$STDLIB" ]; then
  echo "error: kotlin-stdlib-js.klib not found next to $KOTLINC." >&2
  exit 1
fi

# ------------------------------------------------------------ compile
# Sorted so the input order — and therefore the output — is stable.
SOURCES=()
while IFS= read -r file; do SOURCES+=("$file"); done < <(
  find "$ROOT/packages/engine-core/src/commonMain" "$ROOT/packages/engine-core/src/jsMain" \
    -name '*.kt' | LC_ALL=C sort
)
if [ "${#SOURCES[@]}" -eq 0 ]; then
  echo "error: no engine sources found." >&2
  exit 1
fi

OPTS=(-opt-in=kotlin.time.ExperimentalTime -opt-in=kotlin.js.ExperimentalJsExport)

# Step 1: sources -> packed klib.
"$KOTLINC" "${OPTS[@]}" \
  -Xir-produce-klib-file \
  -ir-output-dir "$BUILD_DIR/klib" \
  -ir-output-name engine \
  -libraries "$STDLIB" \
  "${SOURCES[@]}"

# Step 2: klib -> one ES module, dead code eliminated.
"$KOTLINC" "${OPTS[@]}" \
  -Xinclude="$BUILD_DIR/klib/engine.klib" \
  -Xir-produce-js \
  -Xir-dce \
  -ir-output-dir "$BUILD_DIR/out" \
  -ir-output-name engine \
  -libraries "$STDLIB" \
  -module-kind es \
  -target es2020

BUILT="$BUILD_DIR/out/engine.mjs"
if [ ! -f "$BUILT" ]; then
  echo "error: the compiler produced no engine.mjs." >&2
  exit 1
fi

# The one export the client depends on. A module without it is not a build.
if ! grep -q 'LocalTable as LocalTable' "$BUILT"; then
  echo "error: the built module does not export LocalTable." >&2
  exit 1
fi

# ------------------------------------------------------------- publish
mkdir -p "$(dirname "$OUT")"
cp "$BUILT" "$OUT"

# Record what was built from, so `scripts/check-local-engine.mjs` can tell a
# stale artifact from a fresh one without needing Kotlin at all.
FINGERPRINT="$(node "$ROOT/scripts/local-engine-fingerprint.mjs")"
BYTES="$(wc -c < "$OUT" | tr -d ' ')"
SHA="$(sha256sum "$OUT" | cut -d' ' -f1)"
GZIP="$(gzip -9 -c "$OUT" | wc -c | tr -d ' ')"

python3 - "$ROOT/apps/client/src/engine/generated/ENGINE_BUILD.md" "$FINGERPRINT" "$BYTES" "$SHA" "$GZIP" <<'PYDOC'
import re, sys
path, fingerprint, size, sha, gzip_size = sys.argv[1:6]
text = open(path, encoding='utf-8').read()
text = re.sub(r'\| Size \|.*\|', f'| Size | {int(size):,} bytes as generated, {int(gzip_size)/1024:.0f} KB gzipped (Vite minifies it to ~42 KB in the lazy chunk) |', text)
text = re.sub(r'\| sha256 \|.*\|', f'| sha256 | `{sha}` |', text)
text = re.sub(r'\| Sources \|.*\|', f'| Sources | `{fingerprint}` |', text)
open(path, 'w', encoding='utf-8').write(text)
PYDOC

echo "wrote $OUT"
echo "  bytes:      $BYTES"
echo "  sha256:     $SHA"
echo "  gzip:       $GZIP bytes"
echo "  sources:    $FINGERPRINT"
