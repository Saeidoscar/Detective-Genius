#!/usr/bin/env bash
# Prove the REL-01 tooling fails when it should — without a JVM, a database or a
# container anywhere in sight.
#
#   scripts/rel01/selftest.sh          # ~30 s, no network beyond loopback
#
# A release probe that has never been seen to fail is a probe that may simply
# always pass. Everything in this file exists to show the opposite:
#
#   * the smoke test passes against a stub that speaks the API, and FAILS against
#     one whose readiness is 503, whose socket never answers, and whose room join
#     500s — so the checks are load-bearing, not decoration;
#   * the smoke test exits 2 (NOT ESTABLISHED) against a closed port, so
#     "nothing was listening" cannot be mistaken for success;
#   * doctor exits 2 when it cannot run its checks and 1 on a bad environment file;
#   * build-dist and verify-native exit 2 with nothing on PATH rather than
#     producing an empty artifact or a green run;
#   * the systemd unit passes `systemd-analyze verify`;
#   * the native Caddyfile has the three lines the socket depends on;
#   * no script needs a secret, and none prints one.
#
# The stub shares no code with the backend: this proves the harness, not the
# server. The server's own evidence is the T-matrix in docs/online/NATIVE_DEPLOY.md.
set -uo pipefail
LC_ALL=C

REPO_ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$REPO_ROOT"

PASSED=0
FAILED=0
TMP=$(mktemp -d)
STUB_PID=""
cleanup() {
  [ -n "$STUB_PID" ] && kill "$STUB_PID" 2>/dev/null
  rm -rf "$TMP"
}
trap cleanup EXIT

ok() { PASSED=$((PASSED + 1)); printf '  PASS  %s\n' "$*"; }
bad() { FAILED=$((FAILED + 1)); printf '  FAIL  %s\n' "$*"; }
check() { # description, then a command whose non-zero exit is a failure
  local desc=$1
  shift
  if "$@" >/dev/null 2>&1; then ok "$desc"; else bad "$desc"; fi
}

echo "== syntax"
for f in scripts/rel01/*.sh deploy/native/*.sh; do
  if bash -n "$f" 2>/dev/null; then ok "bash -n $f"; else bad "bash -n $f"; fi
done
for f in scripts/rel01/*.mjs scripts/rel01/fixtures/*.mjs; do
  if node --check "$f" 2>/dev/null; then ok "node --check $f"; else bad "node --check $f"; fi
done

echo
echo "== systemd unit"
if command -v systemd-analyze >/dev/null 2>&1; then
  STUB_BIN="$TMP/bin/server"
  mkdir -p "$TMP/bin"
  printf '#!/bin/sh\nexit 0\n' > "$STUB_BIN"
  chmod 755 "$STUB_BIN"
  # Only the paths and the user are rewritten, so a unit that verifies here would
  # verify as installed; every directive under test is untouched.
  sed -e "s|/opt/detective-genius/current/bin/server|$STUB_BIN|" \
      -e "s|^User=detective|User=$(id -un)|" \
      -e "s|^Group=detective|Group=$(id -gn)|" \
      -e "s|^EnvironmentFile=.*|; EnvironmentFile removed for the check|" \
      -e "s|^Documentation=.*|; Documentation removed for the check|" \
      deploy/native/detective-genius.service > "$TMP/check.service"
  if out=$(systemd-analyze verify "$TMP/check.service" 2>&1); then
    [ -z "$out" ] && ok "systemd-analyze verify: no warnings" || bad "systemd-analyze verify: $out"
  else
    bad "systemd-analyze verify: $out"
  fi
  grep -q '^MemoryDenyWriteExecute' deploy/native/detective-genius.service \
    && bad "MemoryDenyWriteExecute must stay off: the JVM's JIT needs writable-executable pages" \
    || ok "MemoryDenyWriteExecute absent (the JVM would die with SIGSEGV otherwise)"
  grep -q '^NoNewPrivileges=yes' deploy/native/detective-genius.service \
    && ok "NoNewPrivileges=yes" || bad "NoNewPrivileges missing"
  grep -q '^ProtectSystem=strict' deploy/native/detective-genius.service \
    && ok "ProtectSystem=strict" || bad "ProtectSystem missing"
else
  bad "systemd-analyze not available — the unit was not verified (NOT RUN is not a pass)"
fi

echo
echo "== Caddyfile (native)"
CADDY=deploy/native/Caddyfile
for needle in 'reverse_proxy 127.0.0.1:8080' '@ws path /api/v1/ws' 'flush_interval -1' 'root \* /opt/detective-genius/client' '{$DOMAIN}'; do
  grep -q -- "$needle" "$CADDY" && ok "contains: $needle" || bad "missing: $needle"
done
# Comments may name the compose service (the file explains the difference); a
# directive must not use it.
if grep -v '^[[:space:]]*#' "$CADDY" | grep -q 'api:8080'; then
  bad "still points at the compose service name api:8080"
else
  ok "no compose-only address (api:8080) in the native Caddyfile"
fi
grep -q 'admin off' "$CADDY" && ok "admin off" || bad "admin off missing"
if command -v caddy >/dev/null 2>&1; then
  DOMAIN=example.test ACME_EMAIL=a@example.test caddy validate --adapter caddyfile --config "$CADDY" >/dev/null 2>&1 \
    && ok "caddy validate" || bad "caddy validate rejected the file"
else
  printf '  SKIP  caddy validate — no caddy binary here (structural checks above only)\n'
fi

echo
echo "== environment example"
ENVX=deploy/native/server.env.example
for needle in 'APP_ENV=production' 'APP_HOST=0.0.0.0' 'DB_POOL_MAX=4' 'TRUSTED_PROXIES=127.0.0.1' '-Xmx512m' 'DB_MIGRATE_ON_START=true'; do
  grep -q -- "$needle" "$ENVX" && ok "contains: $needle" || bad "missing: $needle"
done
if grep -Eq '^[A-Z_]+=[A-Za-z0-9+/]{32,}={0,2}$' "$ENVX"; then
  bad "the example contains something that looks like a real secret"
else
  ok "no value in the example looks like a credential"
fi

echo
echo "== doctor (fail-closed)"
if grep -q 'CHANGE_ME' "$ENVX"; then
  scripts/rel01/doctor.sh --env "$ENVX" >/dev/null 2>&1
  rc=$?
  [ "$rc" -eq 1 ] && ok "doctor exits 1 on the example file (placeholders are failures)" \
                  || bad "doctor exited $rc on the example file; expected 1"
else
  bad "the example no longer carries placeholders — that check proves nothing"
fi

cat > "$TMP/complete.env" <<'EOF'
APP_ENV=production
APP_HOST=0.0.0.0
APP_PORT=8080
PUBLIC_BASE_URL=https://dg.test
CORS_ALLOWED_ORIGINS=
DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/dg
DATABASE_USER=dg
DATABASE_PASSWORD=not-a-real-password
DB_MIGRATE_ON_START=true
DB_POOL_MIN=1
DB_POOL_MAX=4
TRUSTED_PROXIES=127.0.0.1
BUILD_VERSION=selftest
EOF
chmod 600 "$TMP/complete.env"
scripts/rel01/doctor.sh --env "$TMP/complete.env" > "$TMP/doctor.out" 2>&1
rc=$?
[ "$rc" -eq 2 ] && ok "doctor exits 2 when checks could not run (no JVM, no caddy, no unit)" \
                || bad "doctor exited $rc with an incomplete host; expected 2"
if grep -q 'not-a-real-password' "$TMP/doctor.out"; then
  bad "doctor printed a value from the environment file"
else
  ok "doctor printed no values"
fi
# The same file, world-readable: one FAIL now outranks the unrun checks.
chmod 644 "$TMP/complete.env"
scripts/rel01/doctor.sh --env "$TMP/complete.env" > "$TMP/doctor-mode.out" 2>&1
rc=$?
[ "$rc" -eq 1 ] && ok "doctor exits 1 when a check fails" || bad "doctor exited $rc on a 0644 env file; expected 1"
grep -q 'permissions.*FAIL' "$TMP/doctor-mode.out" && ok "doctor flags a world-readable environment file" \
                                                 || bad "doctor did not flag mode 0644"
chmod 600 "$TMP/complete.env"
scripts/rel01/doctor.sh --env "$TMP/complete.env" --json > "$TMP/doctor.json" 2>&1
if node -e 'const j=require(process.argv[1]); if(!Array.isArray(j.checks)) process.exit(1)' "$TMP/doctor.json" 2>/dev/null; then
  ok "doctor --json is valid JSON"
else
  bad "doctor --json is not parseable"
fi
scripts/rel01/doctor.sh --env "$TMP/complete.env" > "$TMP/doctor2.out" 2>&1
grep -q 'NOT RUN' "$TMP/doctor2.out" && ok "doctor reports NOT RUN explicitly" || bad "doctor reported no NOT RUN rows"
grep -q 'VERDICT: NOT ESTABLISHED' "$TMP/doctor2.out" && ok "verdict says NOT ESTABLISHED, not PASS" \
                                                    || bad "verdict wording hides the unrun checks"

echo
echo "== build and verify refuse to pretend"
NOPATH="$TMP/nopath"
mkdir -p "$NOPATH"
for t in bash sh git sed awk grep cut tr uname df cat rm mkdir mktemp stat id printf find sort xargs wc du tail head date chmod cp ln mv readlink tar sha256sum systemctl curl tee seq env node dirname basename kill sleep; do
  src=$(command -v "$t" 2>/dev/null) || continue
  ln -sf "$src" "$NOPATH/$t"
done
OUT="$TMP/artifacts"
env -i PATH="$NOPATH" HOME="$TMP" bash scripts/rel01/build-dist.sh --out "$OUT" > "$TMP/build.out" 2>&1
rc=$?
[ "$rc" -eq 2 ] && ok "build-dist exits 2 with no JDK" || bad "build-dist exited $rc without a JDK; expected 2"
grep -q 'NOT RUN' "$TMP/build.out" && ok "build-dist says NOT RUN rather than failing silently" || bad "build-dist gave no reason"
[ -e "$OUT" ] && bad "build-dist produced an artifact directory without building anything" \
             || ok "no artifact was produced"

env -i PATH="$NOPATH" HOME="$TMP" bash scripts/rel01/verify-native.sh --no-env > "$TMP/verify.out" 2>&1
rc=$?
[ "$rc" -eq 2 ] && ok "verify-native exits 2 with no JDK/database" || bad "verify-native exited $rc; expected 2"

echo
echo "== install / rollback prerequisites"
if [ "$(id -u)" -ne 0 ]; then
  bash deploy/native/install-release.sh "$TMP/nothing.tar.gz" > "$TMP/install.out" 2>&1
  rc=$?
  [ "$rc" -eq 1 ] && grep -q 'run as root' "$TMP/install.out" && ok "install-release refuses to run unprivileged" \
                 || bad "install-release did not refuse (exit $rc)"
  bash deploy/native/rollback.sh > "$TMP/rollback.out" 2>&1
  rc=$?
  [ "$rc" -eq 1 ] && ok "rollback refuses to run unprivileged" || bad "rollback did not refuse (exit $rc)"
else
  printf '  SKIP  running as root: the unprivileged refusal cannot be exercised\n'
fi

echo
echo "== smoke test"
node scripts/rel01/smoke-test.mjs --base http://127.0.0.1:1 > "$TMP/smoke-dead.out" 2>&1
rc=$?
[ "$rc" -eq 2 ] && ok "smoke test exits 2 against a closed port" || bad "smoke test exited $rc against a closed port; expected 2"

PORT=$((18000 + (RANDOM % 500)))
node scripts/rel01/fixtures/stub-server.mjs --port "$PORT" --mode good > "$TMP/stub-good.log" 2>&1 &
STUB_PID=$!
for _ in $(seq 1 50); do
  curl -fsS --max-time 1 "http://127.0.0.1:$PORT/health/live" >/dev/null 2>&1 && break
  sleep 0.1
done
node scripts/rel01/smoke-test.mjs --base "http://127.0.0.1:$PORT" > "$TMP/smoke-good.out" 2>&1
rc=$?
[ "$rc" -eq 0 ] && ok "smoke test passes against a well-behaved stub" || bad "smoke test exited $rc against a good stub"
if grep -Eq 'dga_[A-Za-z0-9_-]{16,}' "$TMP/smoke-good.out"; then
  bad "the smoke test printed an access token"
else
  ok "the smoke test printed no token"
fi
kill "$STUB_PID" 2>/dev/null
wait "$STUB_PID" 2>/dev/null
STUB_PID=""

PORT2=$((PORT + 1))
node scripts/rel01/fixtures/stub-server.mjs --port "$PORT2" --mode bad > "$TMP/stub-bad.log" 2>&1 &
STUB_PID=$!
for _ in $(seq 1 50); do
  curl -fsS --max-time 1 "http://127.0.0.1:$PORT2/health/live" >/dev/null 2>&1 && break
  sleep 0.1
done
node scripts/rel01/smoke-test.mjs --base "http://127.0.0.1:$PORT2" > "$TMP/smoke-bad.out" 2>&1
rc=$?
[ "$rc" -eq 1 ] && ok "smoke test FAILS against a broken stub (readiness, socket, room join)" \
              || bad "smoke test exited $rc against a broken stub; expected 1"
for probe in 'health-ready' 'ws-upgrade'; do
  grep -Eq "^$probe +FAIL" "$TMP/smoke-bad.out" && ok "the broken stub fails: $probe" \
                                              || bad "the broken stub did not fail: $probe"
done
kill "$STUB_PID" 2>/dev/null
wait "$STUB_PID" 2>/dev/null
STUB_PID=""

echo
printf '%d passed, %d failed\n' "$PASSED" "$FAILED"
[ "$FAILED" -eq 0 ] || exit 1
echo "SELFTEST: PASS — the harness reports failures as failures, and nothing it did not run as a pass"
