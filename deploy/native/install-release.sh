#!/usr/bin/env bash
# Install one release artifact and make it live — the native-path equivalent of
# `docker compose up -d` with a pinned tag, including the health gate that stops a
# broken build from being left in place.
#
#   sudo deploy/native/install-release.sh dist/rel01/server-<sha>.tar.gz
#
# What it does, in order:
#   1. verifies the artifact's SHA-256 (from <artifact>.sha256, or --sha256);
#   2. unpacks it into /opt/detective-genius/releases/<build-sha> (never overwriting
#      an existing release — two different builds must not share a directory);
#   3. points /opt/detective-genius/current at it with an atomic rename;
#   4. restarts the unit and waits for GET /health/live, then reports /health/ready;
#   5. on any failure, puts the previous release back and says so — a deploy that
#      half-succeeded is worse than one that did not start.
#
# It does not create the database, the user, the environment file or the TLS
# front end; those are one-time steps in docs/online/NATIVE_DEPLOY.md §3–§6.
set -euo pipefail
LC_ALL=C
umask 022

ROOT=/opt/detective-genius
UNIT=detective-genius
HEALTH_URL=http://127.0.0.1:8080/health/live

die() { printf 'install-release: %s\n' "$*" >&2; exit 1; }
say() { printf 'install-release: %s\n' "$*"; }

ARTIFACT=""
EXPECTED=""
CLIENT_DIST=""
FORCE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --sha256) EXPECTED="${2:-}"; shift 2 ;;
    --client-dist) CLIENT_DIST="${2:-}"; shift 2 ;;
    --force) FORCE=1; shift ;;
    -h|--help) sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) die "unknown option $1" ;;
    *) [ -z "$ARTIFACT" ] || die "one artifact at a time"; ARTIFACT="$1"; shift ;;
  esac
done

[ -n "$ARTIFACT" ] || die "usage: install-release.sh <artifact.tar.gz> [--sha256 <hex>] [--client-dist <dir>]"
[ "$(id -u)" -eq 0 ] || die "run as root (it writes /opt and restarts a unit)"
[ -f "$ARTIFACT" ] || die "no such artifact: $ARTIFACT"
command -v systemctl >/dev/null || die "systemctl not found — this script is for a systemd host"
command -v curl >/dev/null || die "curl is required for the health gate"

# --- 1. integrity -------------------------------------------------------------
if [ -z "$EXPECTED" ]; then
  if [ -f "$ARTIFACT.sha256" ]; then
    EXPECTED=$(cut -d' ' -f1 "$ARTIFACT.sha256")
  else
    die "no checksum: pass --sha256 or place <artifact>.sha256 beside it"
  fi
fi
case "$EXPECTED" in
  *[!0-9a-fA-F]*|"") die "checksum is not hexadecimal: refusing to install" ;;
esac
[ "${#EXPECTED}" -eq 64 ] || die "checksum is not a SHA-256 (64 hex characters)"
ACTUAL=$(sha256sum "$ARTIFACT" | cut -d' ' -f1)
[ "$ACTUAL" = "$(printf '%s' "$EXPECTED" | tr 'A-F' 'a-f')" ] \
  || die "checksum mismatch: artifact is $ACTUAL, expected $EXPECTED"

# --- 2. layout ----------------------------------------------------------------
install -d -m 0755 "$ROOT" "$ROOT/releases"
install -d -m 0755 "$ROOT/client"
install -d -m 0750 -o root -g detective /etc/detective-genius 2>/dev/null || true

MANIFEST=$(tar -xzOf "$ARTIFACT" ./manifest.txt 2>/dev/null || tar -xzOf "$ARTIFACT" manifest.txt 2>/dev/null || true)
[ -n "$MANIFEST" ] || die "artifact has no manifest.txt — was it built by scripts/rel01/build-dist.sh?"
BUILD_SHA=$(printf '%s\n' "$MANIFEST" | sed -n 's/^git\.sha=//p' | head -n1)
case "$BUILD_SHA" in
  ""|*[!0-9a-fA-F]*) die "manifest has no usable git.sha" ;;
esac
[ "${#BUILD_SHA}" -ge 7 ] || die "manifest git.sha is too short to identify a build"

TARGET="$ROOT/releases/$BUILD_SHA"
if [ -e "$TARGET" ] && [ "$FORCE" -eq 0 ]; then
  die "release $BUILD_SHA already exists; pass --force only to replace that same build"
fi

STAGE=$(mktemp -d "$ROOT/.incoming.XXXXXX")
trap 'rm -rf "$STAGE"' EXIT
tar -xzf "$ARTIFACT" -C "$STAGE"
[ -x "$STAGE/bin/server" ] || die "artifact does not contain bin/server"
[ -d "$STAGE/lib" ] || die "artifact does not contain lib/"

# --- 3. switch ----------------------------------------------------------------
PREVIOUS=$(readlink -f "$ROOT/current" 2>/dev/null || true)
rm -rf "$TARGET"
mv "$STAGE" "$TARGET"
chown -R root:root "$TARGET"
chmod -R u=rwX,go=rX "$TARGET"

if [ -n "$CLIENT_DIST" ]; then
  [ -f "$CLIENT_DIST/index.html" ] || die "--client-dist has no index.html"
  rm -rf "$ROOT/client.new"
  cp -a "$CLIENT_DIST" "$ROOT/client.new"
  rm -rf "$ROOT/client.old"
  [ -d "$ROOT/client" ] && mv "$ROOT/client" "$ROOT/client.old"
  mv "$ROOT/client.new" "$ROOT/client"
  rm -rf "$ROOT/client.old"
  say "web client installed from $CLIENT_DIST"
fi

ln -sfn "$TARGET" "$ROOT/current.new"
mv -Tf "$ROOT/current.new" "$ROOT/current"
say "current -> $TARGET (was ${PREVIOUS:-nothing})"

# --- 4. restart + health gate --------------------------------------------------
systemctl restart "$UNIT" || true
ok=0
for _ in $(seq 1 30); do
  if curl -fsS --max-time 2 "$HEALTH_URL" >/dev/null 2>&1; then ok=1; break; fi
  sleep 2
done

if [ "$ok" -eq 1 ]; then
  say "live: $HEALTH_URL answered"
  if curl -fsS --max-time 5 http://127.0.0.1:8080/health/ready >/dev/null 2>&1; then
    say "ready: database and schema are current"
  else
    say "NOT ready yet — the process is up but /health/ready is not 200."
    say "  almost always: database down, or DB_MIGRATE_ON_START=false with the schema behind."
    say "  journalctl -u $UNIT -n 50   (readiness names the check, not the password)"
  fi
  say "smoke test next:  node scripts/rel01/smoke-test.mjs --base http://127.0.0.1:8080"
  exit 0
fi

# --- 5. roll back ---------------------------------------------------------------
say "FAILED health gate: $HEALTH_URL did not answer within 60 s"
if [ -n "$PREVIOUS" ] && [ -d "$PREVIOUS" ]; then
  ln -sfn "$PREVIOUS" "$ROOT/current.new"
  mv -Tf "$ROOT/current.new" "$ROOT/current"
  systemctl restart "$UNIT" || true
  say "rolled back to $PREVIOUS"
else
  say "no previous release to roll back to"
fi
say "the release directory $TARGET was left in place for inspection"
journalctl -u "$UNIT" -n 20 --no-pager 2>/dev/null || true
exit 1
