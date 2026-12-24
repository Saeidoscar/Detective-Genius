#!/usr/bin/env python3
"""JUnit XML -> GitHub Actions annotations, and a count of what actually ran.

Why this exists: a failing Gradle test task prints a path to an HTML report that
lives on the runner. When the only way to read a failure is the checks API, the
assertion that broke has to be *in* that API, and an `::error::` line in a step's
log becomes an annotation. The same argument applies to a green run: "the task
passed" is not the same claim as "21 tests ran and none were skipped", so
`--summary` states the counts as a notice.

Usage:
    annotate-junit.py <results-dir> [limit]      one annotation per failure
    annotate-junit.py --summary <results-dir>    counts as a notice
"""

from __future__ import annotations

import glob
import html
import os
import re
import sys

CASE = re.compile(
    r'<testcase name="([^"]*)" classname="([^"]*)"[^>]*>\s*<(failure|error)[^>]*message="([^"]*)"',
)
TESTS = re.compile(r"<testcase ")
BAD = re.compile(r"<(failure|error)[ >]")
SKIPPED = re.compile(r"<skipped")


def load(directory: str) -> list[str]:
    return [
        open(path, encoding="utf8", errors="replace").read()
        for path in sorted(glob.glob(os.path.join(directory, "*.xml")))
    ]


def annotate(directory: str, limit: int) -> int:
    emitted = 0
    considered = 0
    for text in load(directory):
        for match in CASE.finditer(text):
            name, klass, _kind, message = match.groups()
            name, klass = html.unescape(name), html.unescape(klass)
            considered += 1
            if emitted >= limit:
                continue
            message = " ".join(html.unescape(message).split())[:380]
            print(f"::error title={klass.rsplit('.', 1)[-1]}.{name}::{message}")
            emitted += 1

    if considered == 0:
        print("::error::tests failed but no JUnit failure element was found")
    elif considered > emitted:
        print(f"::error::{considered - emitted} further failing test(s) not annotated")
    return 0


def summarise(directory: str) -> int:
    reports = load(directory)
    tests = sum(len(TESTS.findall(text)) for text in reports)
    bad = sum(len(BAD.findall(text)) for text in reports)
    skipped = sum(len(SKIPPED.findall(text)) for text in reports)
    if not reports:
        print("::error::no JUnit reports were written, so no test claim can be made")
        return 1
    print(
        f"::notice title=Tests:: {tests - bad - skipped} passed, {bad} failed, "
        f"{skipped} skipped, {tests} cases in {len(reports)} report file(s)",
    )
    return 0 if bad == 0 else 1


def main(argv: list[str]) -> int:
    if len(argv) >= 2 and argv[1] == "--summary":
        if len(argv) < 3:
            print("::error::--summary needs a results directory")
            return 2
        return summarise(argv[2])
    if len(argv) < 2:
        print("::error::annotate-junit.py needs a results directory")
        return 2
    return annotate(argv[1], int(argv[2]) if len(argv) > 2 else 10)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
