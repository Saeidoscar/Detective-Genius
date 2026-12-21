#!/usr/bin/env bash
# Fails the build if signing material or hardcoded credentials are tracked.
#
# SEC-01 is a KNOWN, OPEN finding (see docs/architecture/PHASE_0_AUDIT.md §8):
# the release keystore and its password are committed. Rotation needs Play App
# Signing and is an owner decision, so this check cannot be green today.
#
# Rather than either (a) disabling the check or (b) leaving CI permanently red,
# known findings are declared in scripts/known-secret-findings.allowlist with an
# EXPIRY DATE. While a finding is allowlisted and unexpired it is reported as a
# warning; the moment the date passes — or a finding is not on the list — this
# fails.
#
# The secrets themselves are never written into this script: detection is by
# shape (any literal password assignment), not by matching a known value.
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

ALLOWLIST="scripts/known-secret-findings.allowlist"
TODAY="${SECRET_SCAN_TODAY:-$(date -u +%Y-%m-%d)}"
FAILED=0
FINDINGS=0

declare -a SEEN_IDS=()

allowlist_entry() {  # id -> "expires|reason"
    [ -f "$ALLOWLIST" ] || return 1
    awk -F'|' -v id="$1" '
        /^[[:space:]]*#/ { next }
        NF >= 3 && $1 == id { print $2 "|" $3 }
    ' "$ALLOWLIST"
}

report() {  # id, location, description
    local id="$1" loc="$2" desc="$3"
    FINDINGS=$((FINDINGS + 1))
    SEEN_IDS+=("$id")

    local entry expires reason
    entry="$(allowlist_entry "$id")"
    if [ -z "$entry" ]; then
        echo "  FAIL  [$id] $desc"
        echo "        at $loc"
        echo "        → not in $ALLOWLIST"
        FAILED=1
        return
    fi

    expires="${entry%%|*}"
    reason="${entry#*|}"
    if [[ "$expires" < "$TODAY" ]]; then
        echo "  FAIL  [$id] $desc"
        echo "        at $loc"
        echo "        → allowlist EXPIRED on $expires ($reason)"
        echo "        → this exception was temporary by design; fix it or re-justify it in a reviewed commit"
        FAILED=1
    else
        echo "  warn  [$id] $desc"
        echo "        at $loc"
        echo "        → known finding, waived until $expires — $reason"
    fi
}

echo "=== secret scan ==="

# 1. Any tracked signing material.
#
# The SEC-01 waiver must not become a blanket permission for keystores in
# general: it covers exactly the two files that already existed. Anything else is
# reported under an ID that is not allowlisted, so it fails immediately — before
# M7 a second keystore could have been added and quietly waived until 2027-01-31.
LEGACY_KEYSTORES="keystore/detectivegenius-release.jks keystore/debug.keystore"
while IFS= read -r f; do
    [ -n "$f" ] || continue
    case "$f" in
        *.jks|*.keystore|*.p12|*.pfx)
            case " $LEGACY_KEYSTORES " in
                *" $f "*) report "SEC-01-KEYSTORE" "$f" "signing keystore is tracked in git (known, waived)" ;;
                *)        report "NEW-KEYSTORE" "$f" "a NEW keystore has been committed — signing material must never enter the repository" ;;
            esac
            ;;
    esac
done < <(git ls-files 2>/dev/null)

# 2. Literal password assignments in build scripts and Gradle files.
while IFS=: read -r file line content; do
    [ -n "$file" ] || continue
    # Redact the literal so the value is not re-published in CI logs.
    redacted="$(echo "$content" | sed -E 's/"[^"]*"/"***"/g' | sed 's/^[[:space:]]*//' | cut -c1-70)"
    report "SEC-01-PASSWORD" "$file:$line" "hardcoded credential assignment: $redacted"
done < <(git ls-files -z '*.sh' '*.kts' '*.gradle' '*.properties' 2>/dev/null \
         | xargs -0 -r grep -nE '(KEY_PASS|KEYSTORE_PASSWORD|STORE_PASSWORD|RELEASE_KEY_PASSWORD|RELEASE_STORE_PASSWORD)[[:space:]]*=[[:space:]]*"[^"$]{8,}"' 2>/dev/null)

# 3. Gradle signing blocks that fall back to a literal secret.
while IFS=: read -r file line content; do
    [ -n "$file" ] || continue
    report "SEC-01-FALLBACK" "$file:$line" "signing credential falls back to a literal value"
done < <(git ls-files -z '*.kts' '*.gradle' 2>/dev/null \
         | xargs -0 -r grep -nE '(storePassword|keyPassword)[[:space:]]*=.*\?:[[:space:]]*"[^"]{8,}"' 2>/dev/null)

# 4. Stale allowlist entries: a waiver for something no longer present is noise.
if [ -f "$ALLOWLIST" ]; then
    while IFS='|' read -r id expires reason; do
        case "$id" in ''|\#*) continue ;; esac
        local_found=0
        for seen in "${SEEN_IDS[@]:-}"; do [ "$seen" = "$id" ] && local_found=1; done
        if [ "$local_found" = 0 ]; then
            echo "  note  [$id] waiver is stale (nothing matched) — remove it once fixed"
            if [[ "$expires" < "$TODAY" ]]; then
                echo "  FAIL  [$id] expired waiver left behind"
                FAILED=1
            fi
        fi
    done < <(grep -vE '^[[:space:]]*(#|$)' "$ALLOWLIST")
fi

echo ""
if [ "$FINDINGS" = 0 ]; then
    echo "RESULT: no secrets found"
    exit 0
fi
if [ "$FAILED" = 1 ]; then
    echo "RESULT: FAILED — $FINDINGS finding(s), at least one unwaived"
    exit 1
fi
echo "RESULT: $FINDINGS known finding(s), all waived and unexpired"
