#!/usr/bin/env bash
# Build the portable, Docker-free backend distribution for REL-01.
#
#   scripts/rel01/build-dist.sh                     # artifact under dist/rel01/
#   scripts/rel01/build-dist.sh --allow-dirty       # local experiment, stamped as such
#   scripts/rel01/build-dist.sh --out /tmp/rel01
#
# Produces a tar.gz of Gradle's `:server:installDist` output — the same bytes the
# Dockerfile would put in an image, without an image:
#
#   server-<sha>.tar.gz      bin/server + lib/*.jar
#   server-<sha>.tar.gz.sha256
#
# The archive carries manifest.txt: the git commit, the Java and Gradle versions,
# the migration head, and a sha256 of every file inside. install-release.sh names
# the release directory after that commit and refuses an archive without it, so a
# host can always answer "which build is this?" — `/api/v1/meta` reports the same
# BUILD_VERSION.
#
# Exit status: 0 built, 1 build failed, 2 prerequisites missing (nothing built).
set -euo pipefail
LC_ALL=C

REPO_ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT_DIR="$REPO_ROOT/dist/rel01"
ALLOW_DIRTY=0
SKIP_TESTS=1

while [ $# -gt 0 ]; do
  case "$1" in
    --out) OUT_DIR="${2:-}"; shift 2 ;;
    --allow-dirty) ALLOW_DIRTY=1; shift ;;
    --with-tests) SKIP_TESTS=0; shift ;;
    -h|--help) sed -n '2,23p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) printf 'build-dist: unknown argument %s\n' "$1" >&2; exit 2 ;;
  esac
done

missing() {
  printf 'build-dist: NOT RUN — %s\n' "$*" >&2
  printf 'build-dist: the artifact was not produced. Install the toolchain (docs/online/NATIVE_DEPLOY.md §2) or run this in CI.\n' >&2
  exit 2
}

# --- prerequisites -------------------------------------------------------------
command -v java >/dev/null 2>&1 || missing "java is not on PATH (JDK 21 is required)"
JV=$(java -version 2>&1 | sed -n 's/.*version "\([0-9][0-9]*\).*/\1/p' | head -n1)
[ -n "$JV" ] && [ "$JV" -ge 21 ] || missing "java is $(java -version 2>&1 | head -n1); JDK 21+ is required"
command -v gradle >/dev/null 2>&1 || missing "gradle is not on PATH (the repository has no wrapper jar, on purpose)"
GV=$(gradle --version 2>/dev/null | sed -n 's/^Gradle \([0-9.]*\).*/\1/p' | head -n1)
case "$GV" in
  8.14*) : ;;
  "") missing "gradle did not answer --version" ;;
  *) printf 'build-dist: gradle is %s; the repository pins 8.14\n' "$GV" >&2; exit 2 ;;
esac

cd "$REPO_ROOT"

if git rev-parse --git-dir >/dev/null 2>&1; then
  SHA=$(git rev-parse HEAD)
  DIRTY=$(git status --porcelain | wc -l | tr -d ' ')
else
  SHA="unknown"
  DIRTY=0
fi
if [ "$DIRTY" != "0" ] && [ "$ALLOW_DIRTY" -eq 0 ]; then
  printf 'build-dist: the worktree has %s uncommitted path(s).\n' "$DIRTY" >&2
  printf 'build-dist: a release artifact must name a commit that exists. Commit, or pass --allow-dirty for a local test build.\n' >&2
  exit 1
fi
SHORT=$(printf '%s' "$SHA" | cut -c1-12)

# --- build ---------------------------------------------------------------------
command -v timeout >/dev/null 2>&1 && TO=(timeout 1800) || TO=()
printf 'build-dist: building %s with Java %s / Gradle %s\n' "$SHORT" "$JV" "$GV"

BUILD_ARGS=(--no-daemon --console=plain -p backend)
if [ "$SKIP_TESTS" -eq 1 ]; then
  # installDist does not depend on `test`; the suites are their own step
  # (verify-native.sh), because a release build must not silently decide that a
  # skipped database suite is a passing one.
  BUILD_ARGS+=(-x :server:test)
fi
if ! "${TO[@]}" gradle "${BUILD_ARGS[@]}" :server:installDist; then
  printf 'build-dist: FAILED — gradle did not produce :server:installDist\n' >&2
  exit 1
fi

INSTALL_DIR="$REPO_ROOT/backend/server/build/install/server"
[ -x "$INSTALL_DIR/bin/server" ] || { printf 'build-dist: FAILED — %s/bin/server is missing\n' "$INSTALL_DIR" >&2; exit 1; }

# --- package -------------------------------------------------------------------
mkdir -p "$OUT_DIR"
OUT_DIR=$(cd "$OUT_DIR" && pwd)
NAME="server-$SHORT"
ARCHIVE="$OUT_DIR/$NAME.tar.gz"
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

cp -a "$INSTALL_DIR/." "$STAGE/"
rm -rf "$STAGE/bin/server.bat"   # Windows launcher: the native path is Linux only
MIGRATION_HEAD=$(ls backend/server/src/main/resources/db/migration 2>/dev/null | sed -n 's/^V\([0-9]*\)__.*/\1/p' | sort -n | tail -n1)

{
  printf 'build.schema=1\n'
  printf 'git.sha=%s\n' "$SHA"
  printf 'git.dirty=%s\n' "$([ "$DIRTY" = "0" ] && echo no || echo yes)"
  printf 'built.at=%s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  printf 'java.version=%s\n' "$(java -version 2>&1 | head -n1 | tr -d '"')"
  printf 'gradle.version=%s\n' "$GV"
  printf 'migration.head=V%s\n' "${MIGRATION_HEAD:-unknown}"
  printf 'package=installDist\n'
} > "$STAGE/manifest.txt"

( cd "$STAGE" && find . -type f ! -name MANIFEST.sha256 -print0 | sort -z | xargs -0 sha256sum > MANIFEST.sha256 )

tar -czf "$ARCHIVE" -C "$STAGE" .
( cd "$OUT_DIR" && sha256sum "$(basename "$ARCHIVE")" > "$(basename "$ARCHIVE").sha256" )

printf '\nbuild-dist: %s\n' "$ARCHIVE"
printf 'build-dist: %s\n' "$(cat "$ARCHIVE.sha256")"
printf 'build-dist: %s files, %s\n' "$(find "$STAGE" -type f | wc -l | tr -d ' ')" "$(du -h "$ARCHIVE" | cut -f1)"
printf 'build-dist: next — deploy/native/install-release.sh %s\n' "$ARCHIVE"
