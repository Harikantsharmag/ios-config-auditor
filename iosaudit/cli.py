"""Command line: `iosaudit audit`, `iosaudit trace` and `iosaudit rules`."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from . import __version__, report
from .acl import ICMP_TYPES, Packet, Unsupported, access_lists, parse_port, to_int
from .checks import CHECKS, Severity, audit
from .parser import parse

EXTENSIONS = (".cfg", ".conf", ".txt", ".ios")


def config_files(paths: list[str]) -> list[Path]:
    files: list[Path] = []
    for item in map(Path, paths):
        if item.is_dir():
            files += sorted(f for f in item.rglob("*") if f.suffix in EXTENSIONS)
        elif item.is_file():
            files.append(item)
        else:
            raise FileNotFoundError(f"no such file or folder: {item}")
    if not files:
        raise FileNotFoundError("no configuration files found")
    return files


def load(path: Path):
    return parse(path.read_text(encoding="utf-8-sig", errors="replace"), path.as_posix())


def run_audit(args: argparse.Namespace) -> int:
    minimum = Severity[args.min_severity.upper()]
    results = []
    for path in config_files(args.paths):
        config = load(path)
        findings = [f for f in audit(config, args.ignore) if f.severity >= minimum]
        results.append((config, findings))

    if args.format == "text":
        print(report.text(results, colour=sys.stdout.isatty()))
    else:
        print(report.FORMATS[args.format](results))

    if args.fail_on == "never":
        return 0
    threshold = Severity[args.fail_on.upper()]
    return int(any(f.severity >= threshold for _, findings in results for f in findings))


def run_trace(args: argparse.Namespace) -> int:
    acls = access_lists(load(config_files([args.config])[0]))
    if args.acl not in acls:
        known = ", ".join(acls) or "none"
        raise ValueError(f"ACL {args.acl} not found (defined: {known})")
    acl = acls[args.acl]
    qualifiers = set()
    if args.established:
        qualifiers.add("established")
    if args.protocol == "icmp":
        qualifiers.add(f"icmp:{args.icmp_type}")
    packet = Packet(
        args.protocol, to_int(args.source), to_int(args.destination),
        source_port=parse_port(args.sport), destination_port=parse_port(args.port),
        qualifiers=frozenset(qualifiers),
    )
    rule = acl.first_match(packet)
    if rule:
        print(f"{rule.action.upper()} by line {rule.line}: {rule.text}")
    else:
        print("DENY by the implicit deny at the end of the list")
    if acl.unsupported:
        lines = ", ".join(str(line.number) for line in acl.unsupported)
        print(f"warning: line(s) {lines} could not be analysed and were skipped", file=sys.stderr)
    return 0 if rule and rule.action == "permit" else 1


def run_rules(_: argparse.Namespace) -> int:
    for item in CHECKS:
        print(f"{item.rule:<6}  {item.severity.name:<6}  {item.title}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="iosaudit", description="Offline security audit for Cisco IOS configs.")
    parser.add_argument("--version", action="version", version=__version__)
    commands = parser.add_subparsers(dest="command", required=True)

    a = commands.add_parser("audit", help="check config files or folders")
    a.add_argument("paths", nargs="+")
    a.add_argument("--format", choices=report.FORMATS, default="text")
    a.add_argument("--min-severity", choices=("low", "medium", "high"), default="low")
    a.add_argument("--fail-on", choices=("low", "medium", "high", "never"), default="high",
                   help="exit with 1 at this severity or above (default: high)")
    a.add_argument("--ignore", action="append", default=[], metavar="RULE")
    a.set_defaults(run=run_audit)

    t = commands.add_parser("trace", help="show which ACL entry a packet hits")
    t.add_argument("config")
    t.add_argument("acl")
    t.add_argument("protocol", choices=("tcp", "udp", "icmp", "ip"))
    t.add_argument("source")
    t.add_argument("destination")
    t.add_argument("port", nargs="?", default="0", help="destination port")
    t.add_argument("--sport", default="0", help="source port")
    t.add_argument("--established", action="store_true", help="TCP packet with ACK or RST set")
    t.add_argument("--icmp-type", choices=sorted(ICMP_TYPES), default="echo",
                   help="for icmp (default: echo, which is a ping)")
    t.set_defaults(run=run_trace)

    r = commands.add_parser("rules", help="list every check")
    r.set_defaults(run=run_rules)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        return args.run(args)
    except (OSError, ValueError, Unsupported) as error:
        print(f"iosaudit: {error}", file=sys.stderr)
        return 2
