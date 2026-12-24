#!/usr/bin/env python3
"""Turn JUnit XML into GitHub Actions annotations.

Why this exists: a failing Gradle test task prints a path to an HTML report that
lives on the runner. When the only way to read a failure is the checks API, the
assertion that broke has to be *in* that API, and an `::error::` line in a step's
log becomes an annotation.

Usage: annotate-junit.py <results-dir> [limit]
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


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print("::error::annotate-junit.py needs a results directory")
        return 2
    directory = argv[1]
    limit = int(argv[2]) if len(argv) > 2 else 10

    emitted = 0
    considered = 0
    for path in sorted(glob.glob(os.path.join(directory, "*.xml"))):
        with open(path, encoding="utf8", errors="replace") as handle:
            text = handle.read()
        for match in CASE.finditer(text):
            name, klass, _kind, message = match.groups()
            considered += 1
            if emitted >= limit:
                continue
            message = " ".join(html.unescape(message).split())[:380]
            # `%0A` is how the runner escapes newlines in command parameters.
            print(f"::error title={klass.rsplit('.', 1)[-1]}.{name}::{message}")
            emitted += 1

    if considered == 0:
        print("::error::tests failed but no JUnit failure element was found")
    elif considered > emitted:
        print(f"::error::{considered - emitted} further failing test(s) not annotated")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
