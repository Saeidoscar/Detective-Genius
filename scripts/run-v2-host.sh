#!/usr/bin/env bash
# Host a Detective Genius match from this computer.
#
# The authoritative host is Kotlin: `DetectiveHostServer` owns the rules,
# `HostHttpGateway` projects a view per player and `EmbeddedHttpServer` is the
# socket. Nothing here re-implements any of that — this script compiles those
# sources with the same `kotlinc` pipeline `scripts/verify-suites.sh` uses and
# runs `HostMain`.
#
#   ./scripts/run-v2-host.sh                    # random pin, port 8099
#   ./scripts/run-v2-host.sh --pin DG-1234      # pin your guests will type
#   ./scripts/run-v2-host.sh --port 0           # let the OS pick a free port
#
# Then, on each phone: install the V2 test APK, enter this computer's address
# and the pin. The READY line below prints both.
#
# Rebuild after changing engine or networking sources: the compile step is
# skipped when `build/v2-host` is newer than every source file.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

OUT_DIR="$REPO_ROOT/build/v2-host"
MAIN_CLASS="com.detectivegenius.networking.server.HostMain"

need_toolchain() {
  # shellcheck disable=SC1091
  . "$REPO_ROOT/scripts/toolchain.env"

  if ! command -v java >/dev/null 2>&1; then
    # jar/lib:jdk4py on macOS/Linux, or a JDK already on PATH.
    python3 -m pip install --break-system-packages -q "jdk4py==$JDK4PY_VERSION" >/dev/null 2>&1 ||
      python3 -m pip install -q "jdk4py==$JDK4PY_VERSION" >/dev/null 2>&1 || true
    JAVA_HOME="$(python3 -c 'import jdk4py; print(jdk4py.JAVA_HOME)' 2>/dev/null || true)"
    export JAVA_HOME
    PATH="$JAVA_HOME/bin:$PATH"
    export PATH
  fi

  KOTLINC_HOME="$(npm root -g 2>/dev/null || echo /usr/local/lib/node_modules)/kotlin-compiler"
  if [ ! -x "$KOTLINC_HOME/bin/kotlinc" ]; then
    echo "==> installing kotlin-compiler@$KOTLINC_NPM_VERSION"
    npm install -g "kotlin-compiler@$KOTLINC_NPM_VERSION" >/dev/null 2>&1
  fi
  KOTLIN_LIB="$KOTLINC_HOME/lib/kotlin-stdlib.jar"

  command -v java >/dev/null 2>&1 || { echo "FATAL: no java" >&2; exit 1; }
  [ -x "$KOTLINC_HOME/bin/kotlinc" ] || { echo "FATAL: no kotlinc" >&2; exit 1; }
  [ -f "$KOTLIN_LIB" ] || { echo "FATAL: kotlin-stdlib.jar missing" >&2; exit 1; }
}

need_toolchain

if [ ! -f "$OUT_DIR/.stamp" ] || [ -n "$(find packages/engine-core/src/commonMain networking/src/main/kotlin -name '*.kt' -newer "$OUT_DIR/.stamp" -print -quit)" ]; then
  echo "==> compiling the host (first run takes ~30 s)"
  rm -rf "$OUT_DIR"
  mkdir -p "$OUT_DIR"
  # shellcheck disable=SC2046
  if ! "$KOTLINC_HOME/bin/kotlinc" \
      $(find packages/engine-core/src/commonMain networking/src/main/kotlin -name '*.kt') \
      -d "$OUT_DIR" >"$OUT_DIR/compile.log" 2>&1; then
    echo "FATAL: the host did not compile — last lines:" >&2
    grep -v '^warning:' "$OUT_DIR/compile.log" | tail -15 >&2
    exit 1
  fi
  if [ ! -f "$OUT_DIR/com/detectivegenius/networking/server/HostMain.class" ]; then
    echo "FATAL: compile produced no HostMain" >&2
    exit 1
  fi
  touch "$OUT_DIR/.stamp"
fi

exec java -cp "$OUT_DIR:$KOTLIN_LIB" "$MAIN_CLASS" "$@"
