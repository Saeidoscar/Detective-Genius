#!/usr/bin/env bash
# Put a previous release back in front. The native path has no image tags to retag,
# so a rollback is a symlink and a restart — and the schema is why that is safe:
# migrations only ever move forward, so an older binary runs against a database
# whose schema is at least as new. A rollback is therefore for a bad *build*, not
# for an undone migration (docs/online/NATIVE_DEPLOY.md §8).
#
#   sudo deploy/native/rollback.sh                 # previous release
#   sudo deploy/native/rollback.sh --to <sha>      # a named one
#   sudo deploy/native/rollback.sh --list
set -euo pipefail
LC_ALL=C

ROOT=/opt/detective-genius
UNIT=detective-genius
HEALTH_URL=http://127.0.0.1:8080/health/live

die() { printf 'rollback: %s\n' "$*" >&2; exit 1; }
say() { printf 'rollback: %s\n' "$*"; }

TO=""
LIST=0
while [ $# -gt 0 ]; do
  case "$1" in
    --to) TO="${2:-}"; shift 2 ;;
    --list) LIST=1; shift ;;
    -h|--help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "unknown argument $1" ;;
  esac
done

[ "$(id -u)" -eq 0 ] || die "run as root (it writes /opt and restarts a unit)"
[ -d "$ROOT/releases" ] || die "no $ROOT/releases — nothing has been installed on this host"

CURRENT=$(readlink -f "$ROOT/current" 2>/dev/null || true)
# Newest first by mtime; releases are directories named by build SHA.
mapfile -t RELEASES < <(find "$ROOT/releases" -maxdepth 1 -mindepth 1 -type d -printf '%T@ %p\n' \
  | sort -rn | cut -d' ' -f2-)

if [ "$LIST" -eq 1 ]; then
  say "current: ${CURRENT:-none}"
  say "releases (newest first):"
  for r in "${RELEASES[@]}"; do
    marker=""
    [ "$r" = "$CURRENT" ] && marker="  <- current"
    printf '  %s%s\n' "$(basename "$r")" "$marker"
  done
  exit 0
fi

if [ -z "$TO" ]; then
  for r in "${RELEASES[@]}"; do
    if [ "$r" != "$CURRENT" ]; then TO=$(basename "$r"); break; fi
  done
  [ -n "$TO" ] || die "only one release is installed — nothing to roll back to"
fi

TARGET="$ROOT/releases/$TO"
[ -d "$TARGET" ] || die "no such release: $TO"
[ -x "$TARGET/bin/server" ] || die "$TARGET has no bin/server"

ln -sfn "$TARGET" "$ROOT/current.new"
mv -Tf "$ROOT/current.new" "$ROOT/current"
say "current -> $TARGET"

systemctl restart "$UNIT"
ok=0
for _ in $(seq 1 30); do
  if curl -fsS --max-time 2 "$HEALTH_URL" >/dev/null 2>&1; then ok=1; break; fi
  sleep 2
done
if [ "$ok" -eq 1 ]; then
  say "live: $HEALTH_URL answered"
  curl -fsS --max-time 5 http://127.0.0.1:8080/api/v1/meta 2>/dev/null | tr -d '\n' | cut -c1-200 || true
  echo
  exit 0
fi

say "the rolled-back release did not come up either — this is the host, not the build"
say "  journalctl -u $UNIT -n 50"
exit 1
