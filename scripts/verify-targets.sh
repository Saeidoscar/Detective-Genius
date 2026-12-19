#!/usr/bin/env bash
# Proves `packages/engine-core` is genuinely platform-neutral.
#
# This is the gate for decision D-1 (rules compiled to Wasm for the browser):
# before any React code exists we must know the canonical rules can leave the
# JVM. Two compilations answer that:
#
#   jvm — commonMain + commonTest compile with the plain JVM compiler
#   js  — commonMain compiles with the JavaScript compiler
#
# The JS step is the one that matters: it fails on any `java.*`, any JVM-only
# stdlib call (`synchronized`, `System.*`, `Math.*`) or any `kotlinx` import
# that reaches common code. Those leaks are exactly what blocked the migration.
#
# Scope: this proves the sources are portable. It does not execute the suite on
# JS — the bundled CLI cannot emit a runnable JS bundle (the K2 backend crashes
# on -Xir-produce-js), and Gradle needs Maven. Running the suite on JS/Wasm is
# an M3 gate; see docs/migration/V2_IMPLEMENTATION_PLAN.md.
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

. scripts/toolchain.env

KOTLINC_HOME="$(npm root -g 2>/dev/null || echo /usr/local/lib/node_modules)/kotlin-compiler"
JS_STDLIB="$KOTLINC_HOME/lib/kotlin-stdlib-js.klib"

if [ ! -f "$JS_STDLIB" ]; then
    echo "==> installing kotlin-compiler@$KOTLINC_NPM_VERSION"
    npm install -g "kotlin-compiler@$KOTLINC_NPM_VERSION" >/dev/null 2>&1 || true
fi

SOURCES=$(find packages/engine-core/src/commonMain -name '*.kt')
FAILED=0

echo "=== target: jvm (commonMain + commonTest) ==="
rm -rf /tmp/dg-jvm-target && mkdir -p /tmp/dg-jvm-target
if kotlinc $(find packages/engine-core/src/commonMain packages/engine-core/src/commonTest -name '*.kt') \
        -d /tmp/dg-jvm-target 2>/tmp/dg-jvm-target.log; then
    echo "  PASS  compiles to JVM bytecode"
else
    echo "  FAIL  JVM compilation"
    grep -E "error:" /tmp/dg-jvm-target.log | head -10
    FAILED=1
fi

echo ""
echo "=== target: js (commonMain) ==="
rm -rf /tmp/dg-js-target && mkdir -p /tmp/dg-js-target
if kotlinc-js $SOURCES -libraries "$JS_STDLIB" \
        -ir-output-dir /tmp/dg-js-target -ir-output-name engine-core -module-kind commonjs \
        2>/tmp/dg-js-target.log; then
    if ls /tmp/dg-js-target/*.klib >/dev/null 2>&1; then
        echo "  PASS  compiles to a JavaScript klib"
    else
        echo "  FAIL  no klib produced"
        FAILED=1
    fi
else
    echo "  FAIL  JavaScript compilation"
    grep -E "error:" /tmp/dg-js-target.log | head -10
    echo "  (a JVM-only API in commonMain is the usual cause)"
    FAILED=1
fi

echo ""
echo "=== guard: no JVM-only APIs in commonMain ==="
# Strip comments first: prose that *mentions* `synchronized` is not a leak.
CODE=$(find packages/engine-core/src/commonMain -name '*.kt' -exec sed -E 's://.*::; s:/\*.*\*/::; s:^[[:space:]]*\*.*::' {} +)
LEAKS=$(echo "$CODE" | grep -nP '(?<!Clock\.)\bSystem\.|\bMath\.|\bjava\.|\bkotlinx\.|\bsynchronized\(' || true)
if [ -n "$LEAKS" ]; then
    echo "  FAIL  platform leak in commonMain:"
    echo "$LEAKS" | head -10
    FAILED=1
else
    echo "  PASS  commonMain is free of platform-specific APIs"
fi

echo ""
if [ "$FAILED" = 1 ]; then
    echo "RESULT: FAILED"
    exit 1
fi
echo "RESULT: engine-core is platform-neutral (JVM + JS)"
