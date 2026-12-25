#!/usr/bin/env bash
#
# Take a logical backup of the online database.
#
#   PGHOST=db PGUSER=dg PGPASSWORD=… PGDATABASE=detective_genius \
#     scripts/backup-db.sh /backups
#
# What this is: `pg_dump` in the **custom** format — one file, compressed, restorable selectively
# with `pg_restore` — plus a SHA-256 next to it so a restore can tell a truncated file from a good
# one before it starts. What this is not: a backup *plan*. The schedule, the off-host copy and the
# retention window are deployment work, and docs/online/DEPLOY.md §5 says what it expects.
#
# Two deliberate choices:
#
#   * The dump carries no owner/privilege statements (`--no-owner --no-privileges`), so it restores
#     into a database whose role is *not* the one that produced it. A backup you can only restore as
#     the same user is a backup that fails on the day you need it.
#   * The generated filename is UTC and sortable (`dg-20261225T101500Z.dump`), because a backup
#     directory is read by a script more often than by a person.
#
# Exit codes: 0 good, 1 anything failed, 2 the environment is not usable. Nothing is left half
# written: the dump goes to a temporary name and is renamed when it is complete and hashed.
# `set -o pipefail`, `[[ ]]` and `${!name}` are bash; under `sh` this file would fail with a bare
# exit 2 and no message, which is how a backup gets believed for a year and then lost.
if [ -z "${BASH_VERSION:-}" ]; then
    echo "backup: run this with bash, not sh (bash scripts/backup-db.sh ...)" >&2
    exit 2
fi

set -euo pipefail

# 077, because a dump holds `match_snapshots` — the answer key — and the default umask would leave it
# world-readable on a host that also runs other people's things (SECURITY.md, "TLS, and what the
# proxy is trusted to say").
umask 077

DEST=${1:-}
if [[ -z "$DEST" ]]; then
    echo "usage: $0 <destination-directory>" >&2
    exit 2
fi

for name in PGHOST PGDATABASE PGUSER; do
    if [[ -z "${!name:-}" ]]; then
        echo "backup: $name is not set" >&2
        exit 2
    fi
done
if ! command -v pg_dump >/dev/null 2>&1; then
    echo "backup: pg_dump is not on PATH (the postgres image has it: see DEPLOY.md §5)" >&2
    exit 2
fi

mkdir -p "$DEST"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
BASE="dg-$STAMP"
TMP="$DEST/.$BASE.dump.partial"
FINAL="$DEST/$BASE.dump"

cleanup() {
    rm -f "$TMP"
}
trap cleanup EXIT

echo "backup: $PGDATABASE@$PGHOST -> $FINAL"
pg_dump \
    --format=custom \
    --no-owner \
    --no-privileges \
    --file "$TMP" \
    "$PGDATABASE"

mv "$TMP" "$FINAL"

# A separate tool, not `sha256sum` guessing: the checksum is how a restore knows the file is whole.
if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$FINAL" | awk '{print $1}' > "$FINAL.sha256"
elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$FINAL" | awk '{print $1}' > "$FINAL.sha256"
else
    echo "backup: no sha256sum or shasum; the dump is written but cannot be verified" >&2
    exit 1
fi

SIZE=$(wc -c < "$FINAL" | tr -d ' ')
echo "backup: wrote $FINAL ($SIZE bytes, sha256 $(cat "$FINAL.sha256"))"
