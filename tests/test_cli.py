import json
from pathlib import Path

import pytest

from iosaudit.cli import main

LABS = Path(__file__).parent.parent / "labs"
ROUTER = str(LABS / "before/edge-router.cfg")


def test_exit_codes(capsys):
    assert main(["audit", str(LABS / "after")]) == 0
    assert main(["audit", str(LABS / "before")]) == 1
    assert main(["audit", str(LABS / "before"), "--fail-on", "never"]) == 0
    assert main(["audit", "missing.cfg"]) == 2


def test_json_output(capsys):
    main(["audit", ROUTER, "--format", "json", "--min-severity", "high", "--ignore", "mgt001"])
    findings = json.loads(capsys.readouterr().out)[0]["findings"]
    assert findings
    assert {f["severity"] for f in findings} == {"high"}
    assert "MGT001" not in {f["rule"] for f in findings}


@pytest.mark.parametrize("style", ["text", "markdown", "github"])
def test_other_formats_mention_the_rule(style, capsys):
    main(["audit", ROUTER, "--format", style])
    assert "ACL001" in capsys.readouterr().out


def test_trace(capsys):
    before = ["trace", ROUTER, "STAFF-IN", "tcp", "10.0.10.5", "10.0.20.10", "3389"]
    after = [before[0], str(LABS / "after/edge-router.cfg"), *before[2:]]
    assert main(before) == 0
    assert "PERMIT" in capsys.readouterr().out
    assert main(after) == 1
    assert "DENY" in capsys.readouterr().out


def test_trace_errors(capsys):
    assert main(["trace", ROUTER, "NOPE", "tcp", "10.0.0.1", "10.0.0.2", "80"]) == 2
    assert main(["trace", ROUTER, "STAFF-IN", "tcp", "bad", "10.0.0.2", "80"]) == 2


def test_trace_treats_icmp_as_a_ping(tmp_path, capsys):
    config = tmp_path / "r.cfg"
    config.write_text("ip access-list extended A\n permit icmp any any echo\n")
    trace = ["trace", str(config), "A", "icmp", "10.0.0.1", "10.0.0.2"]
    assert main(trace) == 0
    assert main([*trace, "--icmp-type", "echo-reply"]) == 1
