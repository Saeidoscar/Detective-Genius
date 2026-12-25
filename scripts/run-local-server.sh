#!/usr/bin/env bash
#
# Run the online backend on this machine.
#
# Phase 7 made the client real, so "how do I see it on my laptop" stopped being a paragraph of
# environment variables and became this script. It is deliberately small: it reads `deploy/.env`
# (untracked), fills in the loopback defaults a local run needs, and starts the server from source.
# Everything it sets is a *development* default, and anything already exported wins.
#
#   deploy/.env          POSTGRES_* for docker compose, optionally DATABASE_*
#   backend/             its own Gradle build; `gradle` must be on PATH (no wrapper jar is tracked)
#
# Exit codes are the process's own (docs/online/ONLINE_ARCHITECTURE.md): 2 means the environment is
# invalid and no retry can fix it, 3 means the schema could not be brought up to date.

set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="$root/deploy/.env"

if [ ! -f "$env_file" ]; then
  cat >&2 <<EOF
No $env_file.

  cp deploy/.env.example deploy/.env
  # then set POSTGRES_PASSWORD (and the DATABASE_* values if you run PostgreSQL elsewhere)

The database itself comes from docker compose:

  docker compose --env-file deploy/.env -f deploy/compose.yaml up -d postgres
EOF
  exit 2
fi

# Read POSTGRES_*/DATABASE_* without clobbering anything the caller exported.
set -a
# shellcheck disable=SC1090
. "$env_file"
set +a

if [ -z "${POSTGRES_PASSWORD:-}" ] && [ -z "${DATABASE_PASSWORD:-}" ]; then
  echo "deploy/.env sets neither POSTGRES_PASSWORD nor DATABASE_PASSWORD" >&2
  exit 2
fi

database_name="${POSTGRES_DB:-detective_genius}"
database_user="${POSTGRES_USER:-dg_dev}"

# The JDBC values are derived from the compose ones so there is one place to change the database.
export DATABASE_URL="${DATABASE_URL:-jdbc:postgresql://127.0.0.1:5432/$database_name}"
export DATABASE_USER="${DATABASE_USER:-$database_user}"
export DATABASE_PASSWORD="${DATABASE_PASSWORD:-$POSTGRES_PASSWORD}"

export APP_ENV="${APP_ENV:-development}"
export APP_HOST="${APP_HOST:-127.0.0.1}"
export APP_PORT="${APP_PORT:-8080}"
export PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-http://localhost:$APP_PORT}"

# The Vite dev server's origin, and the loopback alias. A browser refuses a cross-origin POST
# without it, and the failure looks like "the server is down" — which is why it is a default here
# rather than a step somebody has to remember.
export CORS_ALLOWED_ORIGINS="${CORS_ALLOWED_ORIGINS:-http://localhost:5173,http://127.0.0.1:5173}"

export DB_MIGRATE_ON_START="${DB_MIGRATE_ON_START:-true}"

if ! command -v gradle >/dev/null 2>&1; then
  echo "gradle is not on PATH. This repository tracks no wrapper jar; install Gradle 8.14 or put it on PATH." >&2
  exit 2
fi

cat <<EOF
detective-genius backend
  env          $APP_ENV
  listening    http://$APP_HOST:$APP_PORT
  database     $DATABASE_URL (user $DATABASE_USER)
  cors         $CORS_ALLOWED_ORIGINS

  health       curl -sS http://localhost:$APP_PORT/health/ready
  meta         curl -sS http://localhost:$APP_PORT/api/v1/meta

  the web client is a second terminal:
    cd apps/client && npm run dev        # http://localhost:5173
    (point the online door at http://localhost:$APP_PORT, or set VITE_ONLINE_API)

Ctrl-C stops it. The database keeps running until
  docker compose --env-file deploy/.env -f deploy/compose.yaml down
EOF

cd "$root/backend"
exec gradle --no-daemon :server:run
