#!/usr/bin/env bash
# Runs every regression suite in the repository and exits non-zero on any failure.
#
# The Kotlin suites are `fun main()` programs; their assertions throw, so an
# uncaught AssertionError exits 1 (verified). The JavaScript suites set
# process.exitCode themselves. This wrapper adds what was missing: one command,
# one exit code, and a summary that CI can gate on.
#
# Usage:
#   scripts/verify-suites.sh            # Kotlin + JavaScript
#   scripts/verify-suites.sh --kotlin   # Kotlin only
#   scripts/verify-suites.sh --js       # JavaScript only
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

RUN_KOTLIN=1
RUN_JS=1
case "${1:-}" in
    --kotlin) RUN_JS=0 ;;
    --js)     RUN_KOTLIN=0 ;;
    "")       ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
esac

FAILED=0
declare -a RESULTS=()

record() {  # name, status
    RESULTS+=("$2  $1")
    [ "$2" = "FAIL" ] && FAILED=1
    return 0
}

# ---------------------------------------------------------------- toolchain ---
KOTLIN_LIB=""
JAVA_BIN="java"

prepare_kotlin() {
    . "$ROOT_DIR/scripts/toolchain.env"

    if ! command -v java >/dev/null 2>&1; then
        echo "==> installing jdk4py==$JDK4PY_VERSION"
        pip install --break-system-packages -q "jdk4py==$JDK4PY_VERSION" 2>/dev/null || true
        python3 -c "import jdk4py, os; os.system(f'sudo ln -sf {jdk4py.JAVA} /usr/local/bin/java'); os.system(f\"sudo ln -sf {jdk4py.JAVA.parent / 'keytool'} /usr/local/bin/keytool\")" || true
    fi

    KOTLINC_HOME="$(npm root -g 2>/dev/null || echo /usr/local/lib/node_modules)/kotlin-compiler"
    local installed
    installed="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['version'])" "$KOTLINC_HOME/package.json" 2>/dev/null || true)"
    if [ "$installed" != "$KOTLINC_NPM_VERSION" ]; then
        echo "==> installing kotlin-compiler@$KOTLINC_NPM_VERSION (found: ${installed:-none})"
        npm install -g "kotlin-compiler@$KOTLINC_NPM_VERSION" >/dev/null 2>&1 || true
    fi
    if [ -f "$KOTLINC_HOME/bin/kotlinc" ]; then
        sudo ln -sf "$KOTLINC_HOME/bin/kotlinc" /usr/local/bin/kotlinc 2>/dev/null || true
    fi

    KOTLIN_LIB="$KOTLINC_HOME/lib/kotlin-stdlib.jar"
    # kotlin.test ships with the compiler package; the common tests are annotated with it
    KOTLIN_TEST="$KOTLINC_HOME/lib/kotlin-test.jar"
    if [ ! -f "$KOTLIN_TEST" ]; then KOTLIN_TEST=""; fi
    if ! command -v kotlinc >/dev/null 2>&1; then
        echo "FATAL: kotlinc unavailable" >&2
        return 1
    fi
    if [ ! -f "$KOTLIN_LIB" ]; then
        echo "FATAL: kotlin-stdlib.jar not found under $KOTLINC_HOME/lib" >&2
        return 1
    fi
}

run_kotlin_suite() {  # name, main class, source roots...
    local name="$1" main_class="$2"; shift 2
    local out_dir="/tmp/dg-verify-$name"
    rm -rf "$out_dir" && mkdir -p "$out_dir"

    echo ""
    echo "=== $name ==="
    if ! kotlinc -classpath "${KOTLIN_TEST:-}" $(find "$@" -name '*.kt') -d "$out_dir" 2>/tmp/dg-$name-compile.log; then
        echo "COMPILE FAILED — see /tmp/dg-$name-compile.log"
        tail -20 /tmp/dg-$name-compile.log
        record "$name (compile)" FAIL
        return
    fi

    if java -cp "$out_dir:$KOTLIN_LIB${KOTLIN_TEST:+:$KOTLIN_TEST}" "$main_class" 2>&1 | tee "/tmp/dg-$name-run.log"; then
        record "$name" PASS
    else
        record "$name" FAIL
    fi
}

# ------------------------------------------------------------------ Kotlin ---
if [ "$RUN_KOTLIN" = 1 ]; then
    if prepare_kotlin; then
        run_kotlin_suite engine \
            com.detectivegenius.gameengine.tests.EngineTestSuiteKt \
            packages/engine-core/src/commonMain packages/engine-core/src/commonTest
        run_kotlin_suite network \
            com.detectivegenius.networking.tests.NetworkTestSuiteKt \
            packages/engine-core/src/commonMain networking/src/main/kotlin
        # The HTTP surface the LAN prototype found bugs in (ENG-2). It had no
        # tests until now; this starts the real server and speaks real HTTP.
        run_kotlin_suite http-server \
            com.detectivegenius.networking.tests.HttpServerTestSuiteKt \
            packages/engine-core/src/commonMain networking/src/main/kotlin
        # V2's host over the wire: join, ready, start, questions, answers,
        # investigation, guesses and private chat, driven over real sockets
        # against the real server (HostHttpGateway).
        run_kotlin_suite host-http \
            com.detectivegenius.networking.tests.HostHttpApiTestSuiteKt \
            packages/engine-core/src/commonMain networking/src/main/kotlin
    else
        record "kotlin toolchain" FAIL
    fi
fi

# -------------------------------------------------------------- JavaScript ---
if [ "$RUN_JS" = 1 ]; then
    echo ""
    echo "=== javascript (jsdom) ==="
    if [ ! -d "$ROOT_DIR/tests/local-multiplayer/node_modules" ]; then
        ( cd "$ROOT_DIR/tests/local-multiplayer" && npm ci --no-audit --no-fund >/dev/null 2>&1 ) || true
    fi
    if ( cd "$ROOT_DIR/tests/local-multiplayer" && npm test --silent 2>&1 | tee /tmp/dg-js-run.log | grep -E "^(PASS|FAIL)|passed|failed" ); then
        if grep -qE "^FAIL" /tmp/dg-js-run.log; then record "javascript (jsdom)" FAIL; else record "javascript (jsdom)" PASS; fi
    else
        record "javascript (jsdom)" FAIL
    fi
fi

# ----------------------------------------------------------------- summary ---
echo ""
echo "=============================================="
echo " SUITE SUMMARY"
echo "=============================================="
for line in "${RESULTS[@]}"; do echo "  $line"; done
echo "----------------------------------------------"
if [ "$FAILED" = 1 ]; then
    echo " RESULT: FAILED"
    exit 1
fi
echo " RESULT: ALL SUITES PASSED"
