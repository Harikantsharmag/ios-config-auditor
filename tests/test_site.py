"""Checks on the website."""
import json
import re
import runpy
from pathlib import Path

from iosaudit.checks import CHECKS

ROOT = Path(__file__).parent.parent
PAGE = (ROOT / "index.html").read_text(encoding="utf-8")
SCRIPT = (ROOT / "docs/page.js").read_text(encoding="utf-8")


def test_website_explains_every_rule_in_plain_words():
    table = SCRIPT.split("const PLAIN = {")[1].split("\n};")[0]
    assert sorted(re.findall(r"^  (\w+): \[", table, re.MULTILINE)) == sorted(c.rule for c in CHECKS)


def test_model_shows_what_the_tool_really_finds():
    results = runpy.run_path(str(ROOT / "docs/tools/results.py"))["build"]()
    assert results == (ROOT / "docs/model/results.js").read_text(encoding="utf-8")
    data = json.loads(results.split("RESULTS = ")[1].rstrip(";\n"))
    lines, found = data["before"]["lines"], data["before"]["found"]
    assert f"reads all {len(lines)} lines and finds {len(found)} problems" in PAGE
    assert [39, "ACL001"] in found
    assert lines[37].strip() == "permit tcp 10.0.10.0 0.0.0.255 any"
    assert data["after"]["found"] == []


def test_every_local_file_and_link_exists():
    css = (ROOT / "docs/site.css").read_text(encoding="utf-8")
    files = re.findall(r'(?:href|src|srcset)="(docs/[^"?]+)', PAGE)
    files += [f"docs/{path}" for path in re.findall(r"url\(([^)#]+)\)", css)]
    assert len(files) > 12
    assert [file for file in files if not (ROOT / file).exists()] == []
    ids = re.findall(r' id="([^"]+)"', PAGE)
    assert len(ids) == len(set(ids))
    assert set(re.findall(r'href="#([\w-]+)', PAGE)) <= set(ids)


def test_search_engines_can_read_the_page():
    description = re.search(r'name="description" content="(.*?)"', PAGE)[1]
    assert 120 <= len(description) <= 180
    assert "Humber Polytechnic" in description
    assert "Harikant Sharma" in re.search("<title>(.*?)</title>", PAGE)[1]
    assert PAGE.count("<h1>") == 1
    data = json.loads(re.search(r'ld\+json">(.*?)</script>', PAGE, re.DOTALL)[1])
    assert data["@graph"][0]["name"] == "Harikant Sharma"
