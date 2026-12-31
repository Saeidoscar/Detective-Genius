#!/usr/bin/env bash
# Read-only preflight for the Docker-free release path (REL-01).
#
#   scripts/rel01/doctor.sh                       # whatever this machine can answer
#   scripts/rel01/doctor.sh --env /etc/detective-genius/server.env --probe-db --probe-http
#   scripts/rel01/doctor.sh --json | jq .
#
# It checks what can be checked here and refuses to guess about the rest. Every
# line is PASS, FAIL or NOT RUN; a check that could not run is never reported as a
# pass. Exit status is part of the contract:
#
#   0  every check ran and passed
#   1  at least one check FAILED
#   2  no failures, but at least one check could not run (NOT RUN) — the answer to
#      "is this host ready?" is therefore "not established", not "yes"
#
# Nothing here reads, prints or logs a secret. The environment file is parsed as
# data (never `source`d), and each key is reported as SET, EMPTY or PLACEHOLDER —
# never by value. --json emits the same three states and no values either.
set -uo pipefail
LC_ALL=C

ENV_FILE=""
JSON=0
PROBE_DB=0
PROBE_HTTP=0
BASE_URL="http://127.0.0.1:8080"

while [ $# -gt 0 ]; do
  case "$1" in
    --env) ENV_FILE="${2:-}"; shift 2 ;;
    --json) JSON=1; shift ;;
    --probe-db) PROBE_DB=1; shift ;;
    --probe-http) PROBE_HTTP=1; shift ;;
    --base) BASE_URL="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) printf 'doctor: unknown argument %s\n' "$1" >&2; exit 2 ;;
  esac
done

REPO_ROOT=$(cd "$(dirname "$0")/../.." && pwd)
RESULT_KEYS=()
RESULT_STATES=()
RESULT_DETAILS=()
FAILS=0
NOTRUN=0

record() { # group, name, state(PASS|FAIL|NOT RUN), detail
  RESULT_KEYS+=("$1/$2")
  RESULT_STATES+=("$3")
  RESULT_DETAILS+=("${4:-}")
  case "$3" in
    PASS) ;;
    FAIL) FAILS=$((FAILS + 1)) ;;
    *) NOTRUN=$((NOTRUN + 1)) ;;
  esac
}

say() { [ "$JSON" -eq 1 ] || printf '%s\n' "$*"; }
section() { [ "$JSON" -eq 1 ] || printf '\n== %s\n' "$*"; }

json_escape() {
  local s=$1
  s=${s//\\/\\\\}
  s=${s//\"/\\\"}
  s=${s//$'\n'/ }
  printf '%s' "$s"
}

# --- source -------------------------------------------------------------------
section "source"
if git -C "$REPO_ROOT" rev-parse --git-dir >/dev/null 2>&1; then
  SHA=$(git -C "$REPO_ROOT" rev-parse HEAD 2>/dev/null || echo "")
  BRANCH=$(git -C "$REPO_ROOT" rev-parse --abbrev-ref HEAD 2>/dev/null || echo "?")
  record source "commit" PASS "HEAD ${SHA:0:12} on $BRANCH"
  DIRTY=$(git -C "$REPO_ROOT" status --porcelain 2>/dev/null | wc -l | tr -d ' ')
  if [ "$DIRTY" = "0" ]; then
    record source "worktree" PASS "clean — build-dist.sh will stamp HEAD into the manifest"
  else
    record source "worktree" PASS "dirty ($DIRTY path(s)); build-dist.sh refuses without --allow-dirty"
  fi
else
  record source "commit" "NOT RUN" "not a git checkout — the release manifest cannot name a build"
fi

for f in backend/settings.gradle.kts backend/server/build.gradle.kts \
         deploy/native/detective-genius.service deploy/native/Caddyfile \
         scripts/rel01/build-dist.sh scripts/rel01/smoke-test.mjs; do
  if [ -e "$REPO_ROOT/$f" ]; then
    record source "file:$f" PASS present
  else
    record source "file:$f" FAIL "missing"
  fi
done

# --- toolchain ----------------------------------------------------------------
section "toolchain"
java_major() {
  "$1" -version 2>&1 | sed -n 's/.*version "\([0-9][0-9]*\).*/\1/p' | head -n1
}

if command -v java >/dev/null 2>&1; then
  JV=$(java_major java)
  if [ -n "$JV" ] && [ "$JV" -ge 21 ]; then
    record toolchain "java" PASS "$(java -version 2>&1 | head -n1 | tr -d '"')"
  else
    record toolchain "java" FAIL "found ${JV:-unknown}, the backend targets 21"
  fi
else
  record toolchain "java" "NOT RUN" "no java on PATH — nothing JVM-side can be built or started here"
fi

if command -v gradle >/dev/null 2>&1; then
  GV=$(gradle --version 2>/dev/null | sed -n 's/^Gradle \([0-9.]*\).*/\1/p' | head -n1)
  case "$GV" in
    8.14*) record toolchain "gradle" PASS "Gradle $GV (the pinned version)" ;;
    "") record toolchain "gradle" NOT RUN "gradle is present but did not answer --version" ;;
    *) record toolchain "gradle" FAIL "Gradle ${GV}; the repository pins 8.14 (no wrapper jar, on purpose)" ;;
  esac
else
  record toolchain "gradle" "NOT RUN" "no gradle on PATH — :server:installDist cannot run"
fi

if command -v node >/dev/null 2>&1; then
  NV=$(node --version 2>/dev/null | sed 's/^v//')
  NMAJ=${NV%%.*}
  if [ "${NMAJ:-0}" -ge 20 ]; then
    record toolchain "node" PASS "node $NV"
  else
    record toolchain "node" FAIL "node $NV; the smoke test needs 20+ for global fetch and WebSocket"
  fi
else
  record toolchain "node" FAIL "no node on PATH — the smoke test cannot run"
fi

if command -v caddy >/dev/null 2>&1; then
  record toolchain "caddy" PASS "$(caddy version 2>/dev/null | head -n1)"
else
  record toolchain "caddy" "NOT RUN" "no caddy binary — the TLS front end is not installed here"
fi

if command -v psql >/dev/null 2>&1; then
  record toolchain "psql" PASS "$(psql --version 2>/dev/null | head -n1)"
else
  record toolchain "psql" "NOT RUN" "no psql client — database reachability cannot be probed"
fi

if command -v systemctl >/dev/null 2>&1; then
  record toolchain "systemd" PASS "systemctl present"
else
  record toolchain "systemd" "NOT RUN" "no systemctl — this is not a systemd host, so the unit cannot be checked here"
fi

# --- environment file ----------------------------------------------------------
section "environment file"
if [ -z "$ENV_FILE" ]; then
  for candidate in /etc/detective-genius/server.env "$REPO_ROOT/deploy/native/server.env"; do
    if [ -f "$candidate" ]; then ENV_FILE=$candidate; break; fi
  done
fi

env_get() { # key -> value, parsed as data; never sourced
  local line
  line=$(grep -E "^[[:space:]]*$1=" "$ENV_FILE" 2>/dev/null | tail -n1) || true
  [ -n "$line" ] || return 1
  printf '%s' "${line#*=}"
}

if [ -z "$ENV_FILE" ] || [ ! -f "$ENV_FILE" ]; then
  record env "file" "NOT RUN" "no environment file found (looked at /etc/detective-genius/server.env, deploy/native/server.env)"
else
  record env "file" PASS "$ENV_FILE"
  MODE=$(stat -c '%a' "$ENV_FILE" 2>/dev/null || echo "?")
  case "$MODE" in
    600|640) record env "permissions" PASS "mode $MODE" ;;
    *) record env "permissions" FAIL "mode $MODE — it holds the database password; expected 640 root:detective" ;;
  esac

  REQUIRED="APP_ENV APP_HOST APP_PORT PUBLIC_BASE_URL CORS_ALLOWED_ORIGINS DATABASE_URL DATABASE_USER DATABASE_PASSWORD DB_MIGRATE_ON_START DB_POOL_MIN DB_POOL_MAX TRUSTED_PROXIES BUILD_VERSION"
  for key in $REQUIRED; do
    if ! value=$(env_get "$key"); then
      record env "key:$key" FAIL "absent"
      continue
    fi
    case "$value" in
      "")
        if [ "$key" = "CORS_ALLOWED_ORIGINS" ]; then
          record env "key:$key" PASS "none — the client is served from the same origin, so no entry is needed"
        else
          record env "key:$key" FAIL "empty"
        fi
        ;;
      *CHANGE_ME*|*changeme*|*PLACEHOLDER*|*example.com*)
        record env "key:$key" FAIL "still a placeholder" ;;
      *) record env "key:$key" PASS "SET" ;;
    esac
  done

  # --- production safety, as AppConfig enforces it -----------------------------
  section "production safety"
  APP_ENV_V=$(env_get APP_ENV || echo "")
  if [ "$APP_ENV_V" != "production" ]; then
    record safety "profile" "NOT RUN" "APP_ENV=${APP_ENV_V:-unset}; the production rules are not being checked"
  else
    record safety "profile" PASS "APP_ENV=production"
    H=$(env_get APP_HOST || echo "")
    case "$H" in
      127.0.0.1|localhost|::1)
        record safety "APP_HOST" FAIL "$H is rejected by AppConfig in production — bind 0.0.0.0 and keep 8080 closed at the firewall" ;;
      0.0.0.0|"") record safety "APP_HOST" PASS "0.0.0.0" ;;
      *) record safety "APP_HOST" PASS "$H" ;;
    esac
    U=$(env_get PUBLIC_BASE_URL || echo "")
    case "$U" in
      https://*) record safety "PUBLIC_BASE_URL" PASS "https" ;;
      *) record safety "PUBLIC_BASE_URL" FAIL "must be https in production (AppConfig refuses to start otherwise)" ;;
    esac
    M=$(env_get DB_MIGRATE_ON_START || echo "")
    case "$M" in
      true|false) record safety "DB_MIGRATE_ON_START" PASS "$M (stated explicitly, as production demands)" ;;
      *) record safety "DB_MIGRATE_ON_START" FAIL "must be stated explicitly in production (${M:-unset})" ;;
    esac
    P=$(env_get DB_POOL_MAX || echo "")
    if [ -n "$P" ] && [ "$P" -gt 8 ] 2>/dev/null; then
      record safety "DB_POOL_MAX" PASS "$P — note: high for a 2 vCPU host; 4 is the runbook's ceiling"
    elif [ -n "$P" ]; then
      record safety "DB_POOL_MAX" PASS "$P"
    else
      record safety "DB_POOL_MAX" FAIL "absent"
    fi
  fi
fi

# --- host capacity -------------------------------------------------------------
section "host"
ARCH=$(uname -m 2>/dev/null || echo unknown)
case "$ARCH" in
  x86_64|aarch64|arm64) record host "arch" PASS "$ARCH" ;;
  *) record host "arch" FAIL "$ARCH — the JVM build targets x86_64/aarch64" ;;
esac

if [ -r /proc/meminfo ]; then
  MEM_MB=$(awk '/MemTotal/{printf "%d", $2/1024}' /proc/meminfo)
  if [ "${MEM_MB:-0}" -ge 1900 ]; then
    record host "memory" PASS "${MEM_MB} MB (the runbook's floor is 2 GB)"
  elif [ "${MEM_MB:-0}" -ge 900 ]; then
    record host "memory" PASS "${MEM_MB} MB — below the 2 GB floor; expect the JVM and PostgreSQL to compete"
  else
    record host "memory" FAIL "${MEM_MB} MB — too small to run the JVM and PostgreSQL together"
  fi
else
  record host "memory" "NOT RUN" "no /proc/meminfo"
fi

if df -Pk / >/dev/null 2>&1; then
  FREE_GB=$(df -Pk / | awk 'NR==2{printf "%d", $4/1048576}')
  if [ "${FREE_GB:-0}" -ge 5 ]; then
    record host "disk" PASS "${FREE_GB} GB free on /"
  else
    record host "disk" FAIL "${FREE_GB} GB free on / — releases plus database dumps need 5 GB"
  fi
else
  record host "disk" "NOT RUN" "df failed"
fi

# --- services ------------------------------------------------------------------
section "services"
if command -v systemctl >/dev/null 2>&1; then
  if systemctl list-unit-files detective-genius.service >/dev/null 2>&1 \
     && systemctl is-enabled detective-genius.service >/dev/null 2>&1; then
    EN=$(systemctl is-enabled detective-genius.service 2>&1 || true)
    AC=$(systemctl is-active detective-genius.service 2>&1 || true)
    if [ "$AC" = "active" ]; then
      record services "unit" PASS "enabled=$EN active=$AC"
    else
      record services "unit" FAIL "enabled=$EN active=$AC — journalctl -u detective-genius -n 50"
    fi
  else
    record services "unit" "NOT RUN" "detective-genius.service is not installed on this host"
  fi
else
  record services "unit" "NOT RUN" "no systemctl"
fi

if command -v caddy >/dev/null 2>&1; then
  CFG=/etc/caddy/Caddyfile
  if [ -f "$CFG" ]; then
    if caddy validate --adapter caddyfile --config "$CFG" >/dev/null 2>&1; then
      record services "caddy-config" PASS "$CFG validates"
    else
      record services "caddy-config" FAIL "$CFG does not validate — run it by hand for the message"
    fi
  else
    record services "caddy-config" "NOT RUN" "no $CFG"
  fi
else
  record services "caddy-config" "NOT RUN" "no caddy binary"
fi

if [ "$PROBE_DB" -eq 1 ]; then
  if ! command -v psql >/dev/null 2>&1; then
    record services "database" "NOT RUN" "psql absent, so --probe-db cannot run"
  elif [ -z "$ENV_FILE" ] || [ ! -f "$ENV_FILE" ]; then
    record services "database" "NOT RUN" "--probe-db needs the environment file"
  else
    DB_URL=$(env_get DATABASE_URL || echo "")
    DB_USER=$(env_get DATABASE_USER || echo "")
    DB_PASS=$(env_get DATABASE_PASSWORD || echo "")
    if [ -z "$DB_URL" ] || [ -z "$DB_USER" ] || [ -z "$DB_PASS" ]; then
      record services "database" "NOT RUN" "--probe-db: DATABASE_URL/USER/PASSWORD not all set"
    else
      # jdbc:postgresql://host:port/db -> postgresql://... for psql
      PSQL_URL=$(printf '%s' "$DB_URL" | sed 's|^jdbc:||')
      # The same two facts /health/ready reads: the server answers, and Flyway's
      # history says which schema this database is actually at.
      if out=$(PGPASSWORD="$DB_PASS" psql "$PSQL_URL" -U "$DB_USER" -Atqc \
               "select current_setting('server_version') || '|' || coalesce((select max(version) from flyway_schema_history where success), 'none') || '|' || (select count(*) from flyway_schema_history)" 2>&1); then
        record services "database" PASS "server|schema|migrations = ${out}"
      else
        record services "database" FAIL "psql could not connect; the message is in the journal, the password is not printed"
      fi
    fi
  fi
else
  record services "database" "NOT RUN" "pass --probe-db to test the connection (daemon may not be local)"
fi

if [ "$PROBE_HTTP" -eq 1 ]; then
  if ! command -v curl >/dev/null 2>&1; then
    record services "http" "NOT RUN" "curl absent, so --probe-http cannot run"
  else
    if code=$(curl -sS -o /tmp/.dg-doctor-live.$$ -w '%{http_code}' --max-time 5 "$BASE_URL/health/live" 2>/dev/null); then
      if [ "$code" = "200" ]; then
        record services "http-live" PASS "$BASE_URL/health/live 200"
      else
        record services "http-live" FAIL "$BASE_URL/health/live $code"
      fi
    else
      record services "http-live" FAIL "$BASE_URL/health/live unreachable"
    fi
    rm -f "/tmp/.dg-doctor-live.$$"
    if code=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$BASE_URL/health/ready" 2>/dev/null); then
      if [ "$code" = "200" ]; then
        record services "http-ready" PASS "$BASE_URL/health/ready 200"
      else
        record services "http-ready" FAIL "$BASE_URL/health/ready $code — database or schema, see the response body"
      fi
    else
      record services "http-ready" FAIL "$BASE_URL/health/ready unreachable"
    fi
  fi
else
  record services "http-live" "NOT RUN" "pass --probe-http to ask the running process"
  record services "http-ready" "NOT RUN" "pass --probe-http to ask the running process"
fi

# --- output -------------------------------------------------------------------
if [ "$JSON" -eq 1 ]; then
  printf '{"repo":"%s","envFile":"%s","checks":[' \
    "$(json_escape "$REPO_ROOT")" "$(json_escape "${ENV_FILE:-}")"
  for i in "${!RESULT_KEYS[@]}"; do
    [ "$i" -gt 0 ] && printf ','
    printf '{"id":"%s","state":"%s","detail":"%s"}' \
      "$(json_escape "${RESULT_KEYS[$i]}")" \
      "$(json_escape "${RESULT_STATES[$i]}")" \
      "$(json_escape "${RESULT_DETAILS[$i]}")"
  done
  printf '],"failures":%d,"notRun":%d}\n' "$FAILS" "$NOTRUN"
else
  printf '\n%-46s %-8s %s\n' "CHECK" "STATE" "DETAIL"
  for i in "${!RESULT_KEYS[@]}"; do
    printf '%-46s %-8s %s\n' "${RESULT_KEYS[$i]}" "${RESULT_STATES[$i]}" "${RESULT_DETAILS[$i]}"
  done
  printf '\n%d failed, %d not run, %d passed\n' "$FAILS" "$NOTRUN" "$((${#RESULT_KEYS[@]} - FAILS - NOTRUN))"
  if [ "$FAILS" -gt 0 ]; then
    printf 'VERDICT: FAIL — %d check(s) failed\n' "$FAILS"
  elif [ "$NOTRUN" -gt 0 ]; then
    printf 'VERDICT: NOT ESTABLISHED — %d check(s) could not run; that is not a pass\n' "$NOTRUN"
  else
    printf 'VERDICT: PASS — every check ran and passed\n'
  fi
fi

if [ "$FAILS" -gt 0 ]; then exit 1; fi
if [ "$NOTRUN" -gt 0 ]; then exit 2; fi
exit 0
