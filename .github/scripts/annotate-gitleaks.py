#!/usr/bin/env python3
"""Turns a gitleaks JSON report into GitHub check annotations.

Logs are not reliably retrievable from every environment; annotations are. The
report is also redacted, so nothing sensitive is republished by failing a build.
"""
import json
import sys

path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/gitleaks.json"
try:
    with open(path, encoding="utf-8") as handle:
        findings = json.load(handle)
except (OSError, json.JSONDecodeError):
    print("::error::gitleaks produced no readable report")
    sys.exit(1)

print(f"findings: {len(findings)}")
for finding in findings[:5]:
    print(
        "::error file={file},line={line}::{rule} — {desc}".format(
            file=finding.get("File", "?"),
            line=finding.get("StartLine", 0),
            rule=finding.get("RuleID", "?"),
            desc=finding.get("Description", ""),
        )
    )
if len(findings) > 5:
    print(f"::error::{len(findings) - 5} further finding(s) are in the report.")

if findings:
    print(
        "::error::gitleaks found secrets. Fix them, or record a dated waiver in "
        "docs/KNOWN_ISSUES.md — never widen .gitleaks.toml without one."
    )
    sys.exit(1)
print("gitleaks: clean.")
