"""Saves what the tool finds in the two practice routers, for the model on the website.

    python docs/tools/results.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).parents[2]
sys.path.insert(0, str(ROOT))

from iosaudit.checks import audit
from iosaudit.parser import parse


def build():
    results = {}
    for version in ("before", "after"):
        text = (ROOT / f"labs/{version}/edge-router.cfg").read_text(encoding="utf-8")
        found = sorted([f.line, f.rule] for f in audit(parse(text)))
        results[version] = {"lines": text.splitlines(), "found": found}
    return ("// Made by docs/tools/results.py from the real tool. tests/test_site.py checks that it is up to date.\n"
            f"export const RESULTS = {json.dumps(results, indent=1, ensure_ascii=False)};\n")


if __name__ == "__main__":
    (ROOT / "docs/model/results.js").write_text(build(), encoding="utf-8")
