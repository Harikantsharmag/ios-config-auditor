"""Access list model: parsing, packet matching and rule-coverage analysis.

An address and wildcard pair is kept as two integers. A wildcard bit of 1
means "don't care", so rule A covers rule B on an address when

    1. every bit A cares about is also a bit B cares about, and
    2. A and B agree on all of those bits.

That test is exact, and it also works for non-contiguous wildcards such as
0.0.0.254 (all even or all odd hosts).
"""

from __future__ import annotations

import ipaddress
import re
from dataclasses import dataclass, field

from .parser import Config, Line

ALL_BITS = 0xFFFFFFFF
ANY = (0, ALL_BITS)
ALL_PORTS = ((0, 65535),)

PORTS = {
    "bgp": 179, "bootpc": 68, "bootps": 67, "domain": 53, "ftp": 21,
    "ftp-data": 20, "isakmp": 500, "netbios-dgm": 138, "netbios-ns": 137,
    "netbios-ss": 139, "ntp": 123, "pop3": 110, "smtp": 25, "snmp": 161,
    "snmptrap": 162, "syslog": 514, "tacacs": 49, "telnet": 23, "tftp": 69,
    "www": 80,
}
PROTOCOLS = {"ip", "tcp", "udp", "icmp", "ospf", "eigrp", "gre", "esp", "ahp", "igmp", "pim"}
ICMP_TYPES = {
    "administratively-prohibited", "echo", "echo-reply", "packet-too-big",
    "time-exceeded", "ttl-exceeded", "traceroute", "unreachable",
}

Address = tuple[int, int]
PortSet = tuple[tuple[int, int], ...]


class Unsupported(ValueError):
    """The entry uses syntax this tool does not model."""


@dataclass(frozen=True)
class Rule:
    line: int
    text: str
    action: str
    protocol: str = "ip"
    source: Address = ANY
    source_ports: PortSet = ALL_PORTS
    destination: Address = ANY
    destination_ports: PortSet = ALL_PORTS
    qualifiers: frozenset[str] = frozenset()

    def covers(self, other: Rule) -> bool:
        """True when every packet matching `other` also matches this rule."""
        return (
            self.protocol in ("ip", other.protocol)
            and _address_covers(self.source, other.source)
            and _address_covers(self.destination, other.destination)
            and _ports_cover(self.source_ports, other.source_ports)
            and _ports_cover(self.destination_ports, other.destination_ports)
            and self.qualifiers <= other.qualifiers
        )

    def matches(self, packet: Packet) -> bool:
        return (
            self.protocol in ("ip", packet.protocol)
            and _address_covers(self.source, (packet.source, 0))
            and _address_covers(self.destination, (packet.destination, 0))
            and _in_ports(self.source_ports, packet.source_port)
            and _in_ports(self.destination_ports, packet.destination_port)
            and self.qualifiers <= packet.qualifiers
        )

    @property
    def permits_everything(self) -> bool:
        return self.action == "permit" and self.covers(Rule(0, "", "permit"))


@dataclass(frozen=True)
class Packet:
    protocol: str
    source: int
    destination: int
    source_port: int = 0
    destination_port: int = 0
    qualifiers: frozenset[str] = frozenset()


@dataclass
class AccessList:
    name: str
    line: int
    rules: list[Rule] = field(default_factory=list)
    unsupported: list[Line] = field(default_factory=list)

    def first_match(self, packet: Packet) -> Rule | None:
        """Top-down, first match wins. None means the implicit deny."""
        return next((rule for rule in self.rules if rule.matches(packet)), None)

    def dead_rules(self) -> list[tuple[Rule, Rule]]:
        """(dead rule, earlier rule that covers it) pairs."""
        pairs = []
        for index, rule in enumerate(self.rules):
            for earlier in self.rules[:index]:
                if earlier.covers(rule):
                    pairs.append((rule, earlier))
                    break
        return pairs


def to_int(address: str) -> int:
    try:
        return int(ipaddress.IPv4Address(address))
    except ipaddress.AddressValueError as error:
        raise Unsupported(f"not an IPv4 address: {address}") from error


def _address_covers(outer: Address, inner: Address) -> bool:
    care = ~outer[1] & ALL_BITS
    return not (inner[1] & care) and not ((outer[0] ^ inner[0]) & care)


def _ports_cover(outer: PortSet, inner: PortSet) -> bool:
    return all(any(a <= lo and hi <= b for a, b in outer) for lo, hi in inner)


def _in_ports(ports: PortSet, value: int) -> bool:
    return any(lo <= value <= hi for lo, hi in ports)


def _merge(ports: list[int]) -> PortSet:
    ranges: list[list[int]] = []
    for port in sorted(set(ports)):
        if ranges and port == ranges[-1][1] + 1:
            ranges[-1][1] = port
        else:
            ranges.append([port, port])
    return tuple((lo, hi) for lo, hi in ranges)


def parse_port(token: str) -> int:
    if token in PORTS:
        return PORTS[token]
    if token.isdigit() and int(token) <= 65535:
        return int(token)
    raise Unsupported(f"unknown port: {token}")


def _is_port(token: str) -> bool:
    return token in PORTS or token.isdigit()


class _Tokens:
    def __init__(self, text: str):
        self.items = text.split()

    def peek(self) -> str:
        return self.items[0] if self.items else ""

    def next(self) -> str:
        if not self.items:
            raise Unsupported("entry ends too early")
        return self.items.pop(0)

    def address(self, standard: bool = False) -> Address:
        token = self.next()
        if token == "any":
            return ANY
        if token == "host":
            return (to_int(self.next()), 0)
        address = to_int(token)
        if standard and not re.match(r"^\d+\.\d+\.\d+\.\d+$", self.peek()):
            return (address, 0)
        wildcard = to_int(self.next())
        return (address & ~wildcard & ALL_BITS, wildcard)

    def ports(self) -> PortSet:
        operator = self.peek()
        if operator not in ("eq", "neq", "gt", "lt", "range"):
            return ALL_PORTS
        self.next()
        if operator == "range":
            low, high = parse_port(self.next()), parse_port(self.next())
            return ((min(low, high), max(low, high)),)
        values = [parse_port(self.next())]
        while operator in ("eq", "neq") and _is_port(self.peek()):
            values.append(parse_port(self.next()))
        if operator == "eq":
            return _merge(values)
        if operator == "gt":
            return ((values[0] + 1, 65535),) if values[0] < 65535 else ()
        if operator == "lt":
            return ((0, values[0] - 1),) if values[0] > 0 else ()
        gaps, start = [], 0
        for value in sorted(set(values)):
            if start < value:
                gaps.append((start, value - 1))
            start = value + 1
        if start <= 65535:
            gaps.append((start, 65535))
        return tuple(gaps)


def parse_rule(text: str, line: int, extended: bool) -> Rule:
    tokens = _Tokens(text)
    action = tokens.next()
    if action not in ("permit", "deny"):
        raise Unsupported(f"unknown action: {action}")

    if not extended:
        source = tokens.address(standard=True)
        if tokens.items and tokens.items != ["log"]:
            raise Unsupported(f"unknown option: {tokens.peek()}")
        return Rule(line, text, action, source=source)

    protocol = tokens.next()
    if protocol not in PROTOCOLS:
        raise Unsupported(f"unknown protocol: {protocol}")
    has_ports = protocol in ("tcp", "udp")
    source = tokens.address()
    source_ports = tokens.ports() if has_ports else ALL_PORTS
    destination = tokens.address()
    destination_ports = tokens.ports() if has_ports else ALL_PORTS

    qualifiers = set()
    while tokens.items:
        option = tokens.next()
        if option in ("log", "log-input"):
            continue  # changes logging, not what is matched
        if option == "established" and protocol == "tcp":
            qualifiers.add("established")
        elif option in ICMP_TYPES and protocol == "icmp":
            qualifiers.add(f"icmp:{option}")
        else:
            raise Unsupported(f"unknown option: {option}")
    return Rule(line, text, action, protocol, source, source_ports,
                destination, destination_ports, frozenset(qualifiers))


def _is_extended_number(name: str) -> bool:
    return name.isdigit() and (100 <= int(name) <= 199 or 2000 <= int(name) <= 2699)


def access_lists(config: Config) -> dict[str, AccessList]:
    """Read numbered and named IPv4 access lists, in evaluation order."""
    entries: dict[str, list[tuple[int, Line, str, bool]]] = {}
    first_line: dict[str, int] = {}

    def add(name: str, line: Line, body: str, extended: bool) -> None:
        rows = entries.setdefault(name, [])
        match = re.match(r"^(\d+)\s+(.*)$", body)
        if match:
            sequence, body = int(match.group(1)), match.group(2)
        else:
            sequence = max((row[0] for row in rows), default=0) + 10
        if not body.startswith("remark"):
            rows.append((sequence, line, body, extended))

    for line in config.lines:
        words = line.text.split()
        if words[0] == "access-list" and len(words) > 2 and words[1].isdigit():
            name = words[1]
            first_line.setdefault(name, line.number)
            add(name, line, " ".join(words[2:]), _is_extended_number(name))
        elif words[:2] == ["ip", "access-list"] and len(words) == 4:
            kind, name = words[2], words[3]
            if kind not in ("standard", "extended"):
                continue
            first_line.setdefault(name, line.number)
            entries.setdefault(name, [])
            for child in line.children:
                add(name, child, child.text, kind == "extended")

    result = {}
    for name, rows in entries.items():
        acl = AccessList(name, first_line[name])
        for _, line, body, extended in sorted(rows, key=lambda row: row[0]):
            try:
                acl.rules.append(parse_rule(body, line.number, extended))
            except Unsupported:
                acl.unsupported.append(line)
        result[name] = acl
    return result
