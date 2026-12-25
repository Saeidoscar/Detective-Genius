#!/usr/bin/env bash
#
# The restore drill: dump a real database, restore it somewhere else, and compare.
#
#   DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/dg_ci DATABASE_USER=dg_ci \
#     DATABASE_PASSWORD=dg_ci_only scripts/ci/restore-drill.sh
#
# This is the test `docs/online/DATABASE.md` promised in Phase 9 and refused to claim earlier:
# "Not implemented. A restore test is Phase 9 work, and until it exists this document does not claim
# durability for anything beyond the container's volume."
#
# What it proves, in order:
#
#   1. `scripts/backup-db.sh` produces a dump and a checksum from a live, migrated database.
#   2. `scripts/restore-db.sh` restores that dump into an **empty** second database, verifying the
#      checksum and the expected schema version on the way.
#   3. The two databases agree — schema version, every table's existence, and the row count of every
#      table. A restore that silently dropped a table or a row is a backup that would have failed
#      on the day it was needed, and this is the only way to know before that day.
#   4. The restored database still answers the question the API asks: the newest migration is
#      present and successful.
#
# The tools come from the `postgres:17.2-alpine` image rather than the runner: a `pg_dump` older
# than its server refuses to run, and matching the client to the server version is the difference
# between a drill that tests the backup and one that tests nothing.
set -euo pipefail

REPO_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
cd "$REPO_ROOT"

# The Debian flavour, not Alpine: the backup and restore scripts are bash (arrays, `[[ ]]`,
# `pipefail`) and busybox `sh` cannot run them — it exits 2 without a word, which is exactly how the
# first version of this drill failed. Same PostgreSQL 17 client, plus the shell the scripts are
# written for.
PG_IMAGE=${PG_IMAGE:-postgres:17.2-bookworm}
DUMP_DIR=${DUMP_DIR:-$(mktemp -d)}
RESTORE_DB=${RESTORE_DB:-dg_ci_restored}

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${DATABASE_USER:?DATABASE_USER is required}"
: "${DATABASE_PASSWORD:?DATABASE_PASSWORD is required}"

# jdbc:postgresql://host:port/db -> host port db, with the defaults PostgreSQL itself uses.
jdbc_host=$(printf '%s' "$DATABASE_URL" | sed -E 's#^jdbc:postgresql://##; s#/.*$##')
DB_HOST=${jdbc_host%%:*}
DB_PORT=${jdbc_host##*:}
if [[ "$DB_PORT" == "$DB_HOST" ]]; then DB_PORT=5432; fi
DB_NAME=${DATABASE_URL##*/}

# The tool container shares the host's network namespace, so `127.0.0.1:5432` inside it is the CI
# service container. `--env-file` carries the password without putting it on a command line that
# `ps` would show, and the dump directory is a volume so the file survives the container.
PG_ENV=$(mktemp)
chmod 600 "$PG_ENV"
cleanup() {
    rm -f "$PG_ENV"
}
trap cleanup EXIT
{
    echo "PGHOST=$DB_HOST"
    echo "PGPORT=$DB_PORT"
    echo "PGUSER=$DATABASE_USER"
    echo "PGPASSWORD=$DATABASE_PASSWORD"
    echo "PGSSLMODE=${PGSSLMODE:-prefer}"
} > "$PG_ENV"

# `--user 0:0` and absolute paths are deliberate: the dump directory is a `mktemp -d` (mode 700,
# owned by the runner user) and the scripts are named in full, so the container cannot fail on
# either "permission denied" or "no such file" — two failures that look like a broken backup.
pg_tool() {
    docker run --rm --network host --user 0:0 \
        --env-file "$PG_ENV" \
        -e PGDATABASE="$1" \
        -v "$REPO_ROOT:$REPO_ROOT" \
        -v "$DUMP_DIR:$DUMP_DIR" \
        --entrypoint bash \
        "$PG_IMAGE" \
        -c "$2"
}

step() {
    printf '\n== %s\n' "$1"
}

# `set -x` while this file runs in CI: the annotated tail on failure then shows the exact command
# that failed and what it printed, which is why the drill exists (a restore either happens or it
# does not, and "exit 2" alone says nothing).
if [[ "${DRILL_TRACE:-1}" == "1" ]]; then set -x; fi

step "source: $DB_NAME on $DB_HOST:$DB_PORT"
pg_tool "$DB_NAME" "psql --no-psqlrc --tuples-only --no-align -c \"SELECT 'schema version ' || coalesce(max(version),'0') FROM flyway_schema_history WHERE success;\""

step "1/4 dump"
pg_tool "$DB_NAME" "bash $REPO_ROOT/scripts/backup-db.sh $DUMP_DIR"

DUMP_FILE=$(find "$DUMP_DIR" -maxdepth 1 -name 'dg-*.dump' -print -quit)
if [[ -z "$DUMP_FILE" ]]; then
    echo "drill: the backup script wrote no dump" >&2
    exit 1
fi
echo "drill: dump is $DUMP_FILE"

step "2/4 an empty database to restore into"
# Two calls, one statement each, through the wrappers that exist for exactly this: `psql` with more
# than one `-c` is one more thing to reason about (the first version of the drill failed here with no
# message at all), and `DROP DATABASE` cannot run inside a transaction block.
pg_tool postgres "dropdb --if-exists $RESTORE_DB"
pg_tool postgres "createdb --owner $DATABASE_USER $RESTORE_DB"

step "3/4 restore (checksum, empty target, one transaction, schema version)"
# `version` is text in `flyway_schema_history`, so an integer default is a type error, not a
# fallback. No `coalesce` and no nested quoting: an empty result becomes `0` here, in bash.
SOURCE_VERSION=$(pg_tool "$DB_NAME" "psql --no-psqlrc --tuples-only --no-align -c 'SELECT max(version) FROM flyway_schema_history WHERE success;'" | tr -d '[:space:]')
SOURCE_VERSION=${SOURCE_VERSION:-0}
pg_tool "$RESTORE_DB" "bash $REPO_ROOT/scripts/restore-db.sh $DUMP_FILE --expect-version $SOURCE_VERSION"

step "4/4 compare the two databases"
# Every base table, and how many rows each holds, in one query per side. `information_schema` is the
# schema's own description of itself, so a table that one side has and the other does not cannot be
# missed by a list that was written by hand.
COMPARE_SQL="
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;"

pg_tool "$DB_NAME" "psql --no-psqlrc --tuples-only --no-align -c \"$COMPARE_SQL\"" > "$DUMP_DIR/source-tables.txt"
pg_tool "$RESTORE_DB" "psql --no-psqlrc --tuples-only --no-align -c \"$COMPARE_SQL\"" > "$DUMP_DIR/restored-tables.txt"

if ! diff -u "$DUMP_DIR/source-tables.txt" "$DUMP_DIR/restored-tables.txt"; then
    echo "drill: the restored schema has a different set of tables" >&2
    exit 1
fi
echo "drill: $(wc -l < "$DUMP_DIR/source-tables.txt" | tr -d ' ') tables on both sides"

FAILED=0
while read -r table; do
    [[ -z "$table" ]] && continue
    source_rows=$(pg_tool "$DB_NAME" "psql --no-psqlrc --tuples-only --no-align -c 'SELECT count(*) FROM \"$table\";'" | tr -d '[:space:]')
    restored_rows=$(pg_tool "$RESTORE_DB" "psql --no-psqlrc --tuples-only --no-align -c 'SELECT count(*) FROM \"$table\";'" | tr -d '[:space:]')
    if [[ "$source_rows" != "$restored_rows" ]]; then
        printf '  %-18s %s vs %s  MISMATCH\n' "$table" "$source_rows" "$restored_rows"
        FAILED=1
    else
        printf '  %-20s %-6s ok\n' "$table" "$source_rows"
    fi
done < "$DUMP_DIR/source-tables.txt"

if [[ "$FAILED" != "0" ]]; then
    echo "drill: the restore does not match the source" >&2
    exit 1
fi

echo ""
echo "drill: PASS — a dump of $DB_NAME restored into $RESTORE_DB with the same schema and the same row counts"
