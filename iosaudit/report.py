"""Output formats."""

from __future__ import annotations

import json
from dataclasses import asdict

from .checks import Finding, Severity
from .parser import Config

Results = list[tuple[Config, list[Finding]]]
COLOURS = {Severity.HIGH: "\033[31m", Severity.MEDIUM: "\033[33m", Severity.LOW: "\033[36m"}
RESET = "\033[0m"


def summary(findings: list[Finding]) -> str:
    counts = [(s, sum(f.severity == s for f in findings)) for s in reversed(Severity)]
    return ", ".join(f"{count} {severity.name.lower()}" for severity, count in counts)


def text(results: Results, colour: bool = False) -> str:
    out = []
    for config, findings in results:
        out.append(f"{config.hostname} ({config.path})")
        if not findings:
            out.append("  No findings.")
        for f in findings:
            label = f"{f.severity.name:<6}"
            if colour:
                label = f"{COLOURS[f.severity]}{label}{RESET}"
            out.append(f"  {label} {f.rule:<6}  line {f.line:<4} {f.message}")
            out.append(f"         fix: {f.fix}")
        out.append("")
    everything = [f for _, findings in results for f in findings]
    out.append(f"{len(everything)} findings in {len(results)} file(s): {summary(everything)}")
    return "\n".join(out)


def as_json(results: Results) -> str:
    return json.dumps([
        {"hostname": config.hostname, "path": config.path,
         "findings": [{**asdict(f), "severity": f.severity.name.lower()} for f in findings]}
        for config, findings in results
    ], indent=2)


def markdown(results: Results) -> str:
    out = ["# IOS configuration audit", ""]
    for config, findings in results:
        out += [f"## {config.hostname}", "", f"`{config.path}`: {summary(findings)}", ""]
        if findings:
            out += ["| Severity | Rule | Line | Finding | Fix |", "|---|---|---|---|---|"]
            out += [
                "| " + " | ".join(cell.replace("|", "\\|") for cell in (
                    f.severity.name.title(), f.rule, str(f.line), f.message, f.fix)) + " |"
                for f in findings
            ]
            out.append("")
    return "\n".join(out)


def github(results: Results) -> str:
    """Workflow commands, which GitHub Actions shows as inline annotations."""
    level = {Severity.HIGH: "error", Severity.MEDIUM: "warning", Severity.LOW: "notice"}

    def escape(value: str) -> str:
        return value.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")

    return "\n".join(
        f"::{level[f.severity]} file={escape(f.path)},line={f.line},title={f.rule}::{escape(f.message)}"
        for _, findings in results for f in findings
    )


FORMATS = {"text": text, "json": as_json, "markdown": markdown, "github": github}
