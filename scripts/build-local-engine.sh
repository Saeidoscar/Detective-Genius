#!/usr/bin/env bash
#
# Builds the pass-the-phone engine: `packages/engine-core` compiled to JavaScript
# for the web client, written to `apps/client/src/engine/generated/engine.js`.
#
#   ./scripts/build-local-engine.sh           # regenerate the committed artifact
#   ./scripts/build-local-engine.sh --check   # fail if the committed file is stale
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
MODE="${1:-}"

if [ "$MODE" != "" ] && [ "$MODE" != "--check" ]; then
  echo "usage: $0 [--check]" >&2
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
find_kotlinc() {
  if [ -n "${KOTLINC_JS:-}" ] && [ -x "${KOTLINC_JS}" ]; then echo "$KOTLINC_JS"; return; fi
  if command -v kotlinc-js >/dev/null 2>&1; then command -v kotlinc-js; return; fi
  if [ -n "${KOTLIN_HOME:-}" ] && [ -x "$KOTLIN_HOME/bin/kotlinc-js" ]; then echo "$KOTLIN_HOME/bin/kotlinc-js"; return; fi
  echo ""
}

KOTLINC="$(find_kotlinc)"
if [ -z "$KOTLINC" ]; then
  if [ ! -x "$TOOLCHAIN/package/bin/kotlinc-js" ]; then
    echo "kotlinc-js not found; fetching kotlin-compiler@$ENGINE_VERSION from npm once…"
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
if [ "$MODE" = "--check" ]; then
  if [ ! -f "$OUT" ]; then
    echo "error: $OUT is missing. Run ./scripts/build-local-engine.sh" >&2
    exit 1
  fi
  if cmp -s "$BUILT" "$OUT"; then
    echo "PASS: the committed local engine matches the engine sources."
    echo "      sha256 $(sha256sum "$OUT" | cut -d' ' -f1)"
    exit 0
  fi
  echo "FAIL: the committed local engine is stale." >&2
  echo "      committed: $(sha256sum "$OUT" | cut -d' ' -f1)" >&2
  echo "      rebuilt:   $(sha256sum "$BUILT" | cut -d' ' -f1)" >&2
  echo "      Run ./scripts/build-local-engine.sh and commit the result." >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"
cp "$BUILT" "$OUT"
echo "wrote $OUT"
echo "  bytes:  $(wc -c < "$OUT")"
echo "  sha256: $(sha256sum "$OUT" | cut -d' ' -f1)"
echo "  gzip:   $(gzip -9 -c "$OUT" | wc -c) bytes"
