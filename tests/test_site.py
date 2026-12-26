import re
from pathlib import Path

from iosaudit.checks import CHECKS

SITE = Path(__file__).parent.parent / "docs" / "site.js"


def test_website_explains_every_rule_in_plain_words():
    table = SITE.read_text(encoding="utf-8").split("const PLAIN = {")[1].split("\n};")[0]
    assert sorted(re.findall(r"^  (\w+): \[", table, re.MULTILINE)) == sorted(c.rule for c in CHECKS)
