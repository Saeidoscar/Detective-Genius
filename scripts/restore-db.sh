#!/usr/bin/env bash
#
# Restore a logical backup into a database, and say what came back.
#
#   PGHOST=db PGUSER=dg PGPASSWORD=… PGDATABASE=detective_genius_restored \
#     scripts/restore-db.sh /backups/dg-20261225T101500Z.dump --expect-version 10
#
# The checks are the point, in this order:
#
#   1. **The checksum** — a truncated dump restores "successfully" into a schema with fewer tables,
#      which is worse than a refusal, because it looks like a restore.
#   2. **The target is empty** — restoring over a live database is not a restore, it is a merge with
#      surprises. `--force` exists for the drill, which uses a scratch database on purpose.
#   3. **One transaction** — `pg_restore --single-transaction` means a failure leaves nothing behind,
#      so a half-restored database cannot be mistaken for a working one.
#   4. **The schema version** — the restored `flyway_schema_history` must reach the version the
#      caller expects. A dump from a newer schema restored by an older binary is how migrations get
#      skipped.
#   5. **The tables** — the ones the API needs, by name, and their row counts, printed so the
#      operator can compare them with what they remember.
#
# Exit codes: 0 restored and verified, 1 a check failed, 2 the environment is not usable.
# `set -o pipefail`, `[[ ]]` and `${!name}` are bash; under `sh` this file would fail with a bare
# exit 2 and no message, which is how a backup gets believed for a year and then lost.
if [ -z "${BASH_VERSION:-}" ]; then
    echo "restore: run this with bash, not sh (bash scripts/restore-db.sh ...)" >&2
    exit 2
fi

set -euo pipefail

DUMP=${1:-}
shift || true
EXPECT_VERSION=""
FORCE=0
while [[ $# -gt 0 ]]; do
    case "$1" in
        --expect-version) EXPECT_VERSION=${2:-}; shift 2 ;;
        --force) FORCE=1; shift ;;
        *) echo "restore: unknown argument '$1'" >&2; exit 2 ;;
    esac
done

if [[ -z "$DUMP" || ! -f "$DUMP" ]]; then
    echo "usage: $0 <dump-file> [--expect-version N] [--force]" >&2
    exit 2
fi
for name in PGHOST PGDATABASE PGUSER; do
    if [[ -z "${!name:-}" ]]; then
        echo "restore: $name is not set" >&2
        exit 2
    fi
done
for tool in pg_restore psql; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        echo "restore: $tool is not on PATH (use the postgres image: see DEPLOY.md §5)" >&2
        exit 2
    fi
done

# 1. The file is what the backup said it was.
if [[ -f "$DUMP.sha256" ]]; then
    expected=$(cat "$DUMP.sha256")
    if command -v sha256sum >/dev/null 2>&1; then
        actual=$(sha256sum "$DUMP" | awk '{print $1}')
    else
        actual=$(shasum -a 256 "$DUMP" | awk '{print $1}')
    fi
    if [[ "$expected" != "$actual" ]]; then
        echo "restore: checksum mismatch — the dump is not the file that was written" >&2
        echo "  expected $expected" >&2
        echo "  actual   $actual" >&2
        exit 1
    fi
    echo "restore: checksum ok"
else
    echo "restore: no .sha256 next to the dump; continuing without a whole-file check" >&2
fi

# 2. Do not write over somebody's data by accident.
TABLES=$(psql --no-psqlrc --tuples-only --no-align \
    --command "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';")
if [[ "$TABLES" != "0" && "$FORCE" != "1" ]]; then
    echo "restore: $PGDATABASE already has $TABLES table(s) in schema public; refusing." >&2
    echo "restore: restore into an empty database, or pass --force." >&2
    exit 1
fi

# 3. One transaction: all of it, or none of it.
echo "restore: restoring into $PGDATABASE"
pg_restore \
    --no-owner \
    --no-privileges \
    --single-transaction \
    --exit-on-error \
    --dbname "$PGDATABASE" \
    "$DUMP"

# 4. The schema version the caller expects.
VERSION=$(psql --no-psqlrc --tuples-only --no-align \
    --command "SELECT coalesce(max(version), '0') FROM flyway_schema_history WHERE success;")
echo "restore: schema version $VERSION"
if [[ -n "$EXPECT_VERSION" && "$VERSION" != "$EXPECT_VERSION" ]]; then
    echo "restore: expected schema version $EXPECT_VERSION, got $VERSION" >&2
    exit 1
fi

# 5. The tables the API cannot work without, and how much is in them.
REQUIRED=(accounts player_profiles auth_sessions audit_events rooms room_members room_bans matches match_snapshots)
for table in "${REQUIRED[@]}"; do
    exists=$(psql --no-psqlrc --tuples-only --no-align \
        --command "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = '$table';")
    if [[ "$exists" != "1" ]]; then
        echo "restore: table '$table' is missing after the restore" >&2
        exit 1
    fi
done

echo "restore: row counts"
for table in "${REQUIRED[@]}"; do
    count=$(psql --no-psqlrc --tuples-only --no-align --command "SELECT count(*) FROM $table;")
    printf '  %-18s %s\n' "$table" "$count"
done

echo "restore: done"
