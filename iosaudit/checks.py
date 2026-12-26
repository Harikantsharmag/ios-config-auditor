"""The audit rules. Each check yields (line number, message) pairs."""

from __future__ import annotations

import re
from collections.abc import Callable, Iterable, Iterator
from dataclasses import dataclass
from enum import IntEnum

from .acl import ALL_BITS, Unsupported, access_lists, to_int
from .parser import Config, Line


class Severity(IntEnum):
    LOW = 1
    MEDIUM = 2
    HIGH = 3


@dataclass(frozen=True)
class Finding:
    rule: str
    severity: Severity
    title: str
    path: str
    line: int
    message: str
    fix: str


@dataclass(frozen=True)
class Check:
    rule: str
    severity: Severity
    title: str
    why: str
    fix: str
    run: Callable[[Config], Iterable[tuple[int, str]]]


CHECKS: list[Check] = []


def check(rule: str, severity: Severity, title: str, why: str, fix: str):
    def register(function):
        CHECKS.append(Check(rule, severity, title, why, fix, function))
        return function
    return register


def audit(config: Config, ignore: Iterable[str] = ()) -> list[Finding]:
    skipped = {rule.upper() for rule in ignore}
    findings = [
        Finding(item.rule, item.severity, item.title, config.path, line, message, item.fix)
        for item in CHECKS if item.rule not in skipped
        for line, message in item.run(config)
    ]
    return sorted(findings, key=lambda f: (-f.severity, f.line, f.rule))


# --- helpers ---------------------------------------------------------------

def interfaces(config: Config, active_only: bool = True) -> list[Line]:
    return [
        line for line in config.all("interface")
        if not (active_only and line.has("shutdown"))
    ]


def name_of(interface: Line) -> str:
    return interface.text.removeprefix("interface").strip()


def access_vlan(port: Line) -> int | None:
    """The port's VLAN, 1 when none is set, or None when it isn't a fixed number."""
    line = port.child("switchport access vlan")
    if line is None:
        return 1
    value = line.text.split()[-1]
    return int(value) if value.isdigit() else None


def access_ports(config: Config) -> list[Line]:
    return [i for i in interfaces(config) if i.has("switchport mode access")]


def trunk_ports(config: Config) -> list[Line]:
    return [i for i in interfaces(config) if i.has("switchport mode trunk")]


def expand_vlans(text: str) -> set[int]:
    vlans: set[int] = set()
    for part in text.split(","):
        low, _, high = part.strip().partition("-")
        if low.isdigit() and (not high or high.isdigit()):
            vlans.update(range(int(low), int(high or low) + 1))
    return vlans


# --- management plane ------------------------------------------------------

@check("MGT001", Severity.HIGH, "Telnet allowed on VTY lines",
       "Telnet sends usernames and passwords in clear text.",
       "line vty 0 15 / transport input ssh")
def telnet_enabled(config: Config):
    for line in config.all("line vty"):
        transport = line.child("transport input")
        if transport and {"telnet", "all"} & set(transport.text.split()[2:]):
            yield transport.number, f"'{line.text}' accepts Telnet"


@check("MGT002", Severity.MEDIUM, "VTY lines without an access-class",
       "Any host that can route to the device can reach the login prompt.",
       "line vty 0 15 / access-class <management ACL> in")
def vty_without_acl(config: Config):
    for line in config.all("line vty"):
        transport = line.child("transport input")
        if transport and transport.text.endswith(" none"):
            continue
        if not any(re.match(r"access-class \S+ in\b", c.text) for c in line.children):
            yield line.number, f"'{line.text}' has no inbound access-class"


@check("MGT003", Severity.HIGH, "Weak or missing enable secret",
       "'enable password' is stored in clear text or in a reversible format.",
       "enable algorithm-type scrypt secret <secret>, then no enable password")
def enable_secret(config: Config):
    password = config.first("enable password")
    if password:
        yield password.number, "'enable password' is set; use 'enable secret'"
    elif not (config.has("enable secret") or config.has("enable algorithm-type")):
        yield 1, "no enable secret is configured"


@check("MGT004", Severity.HIGH, "Recoverable password stored in the config",
       "Type 0 is clear text and type 7 can be decoded in seconds.",
       "username <name> algorithm-type scrypt secret <secret>")
def recoverable_passwords(config: Config):
    # The password itself is never put in the message, so reports are safe to share.
    for line in config.walk():
        if re.match(r"username \S+ (?:(?!secret ).)*\bpassword ", line.text):
            yield line.number, f"user '{line.text.split()[1]}' uses 'password', not 'secret'"
        elif re.match(r"password \S+", line.text):
            yield line.number, "a line password is stored in a recoverable format"


@check("MGT005", Severity.MEDIUM, "Clear-text web management enabled",
       "'ip http server' exposes a management login over unencrypted HTTP.",
       "no ip http server")
def http_server(config: Config):
    for line in config.all("ip http server"):
        yield line.number, "the HTTP server is enabled"


@check("MGT006", Severity.HIGH, "Unsafe SNMP community",
       "Default or writable v1/v2c communities let anyone read or change the device.",
       "Move to SNMPv3 with authPriv, or use a unique RO community plus an ACL")
def snmp_community(config: Config):
    for line in config.all("snmp-server community"):
        words = line.text.split()
        if len(words) > 2 and words[2].lower() in ("public", "private"):
            yield line.number, "a default SNMP community name is in use"
        elif "rw" in (word.lower() for word in words[3:]):
            yield line.number, "a community string grants write access"


@check("MGT007", Severity.MEDIUM, "Idle sessions never time out",
       "An abandoned admin session stays open for whoever finds it.",
       "exec-timeout 10 0")
def exec_timeout(config: Config):
    for line in config.all("line"):
        timeout = line.child("exec-timeout")
        if timeout and re.match(r"exec-timeout 0( 0)?$", timeout.text):
            yield timeout.number, f"'{line.text}' disables the idle timeout"


@check("MGT008", Severity.HIGH, "VTY lines with login disabled",
       "'no login' opens a session without asking for credentials.",
       "line vty 0 15 / login local")
def vty_no_login(config: Config):
    for line in config.all("line vty"):
        no_login = line.child("no login")
        if no_login:
            yield no_login.number, f"'{line.text}' does not ask for credentials"


@check("MGT009", Severity.MEDIUM, "No remote logging",
       "Without a syslog server, evidence is lost when the device reloads.",
       "logging host <syslog server>")
def remote_logging(config: Config):
    if not any(re.match(r"logging (host \S+|\d+\.\d+\.\d+\.\d+)", l.text) for l in config.lines):
        yield 1, "no syslog server is configured"


@check("MGT010", Severity.LOW, "No NTP server",
       "Logs from different devices can't be lined up if their clocks disagree.",
       "ntp server <address>")
def ntp(config: Config):
    if not config.has("ntp server"):
        yield 1, "no NTP server is configured"


@check("MGT011", Severity.LOW, "SSH version 2 not enforced",
       "SSH version 1 has known protocol weaknesses.",
       "ip ssh version 2")
def ssh_version(config: Config):
    if config.all("line vty") and not config.has("ip ssh version 2"):
        yield 1, "'ip ssh version 2' is not set"


# --- layer 2 ---------------------------------------------------------------

@check("L2001", Severity.MEDIUM, "Trunk uses native VLAN 1",
       "An untagged native VLAN shared with user ports allows double-tag VLAN hopping.",
       "switchport trunk native vlan <unused VLAN>")
def native_vlan(config: Config):
    for port in trunk_ports(config):
        native = port.child("switchport trunk native vlan")
        if not native or native.text.split()[-1] == "1":
            yield (native or port).number, f"{name_of(port)} has native VLAN 1"


@check("L2002", Severity.LOW, "Trunk carries every VLAN",
       "Unpruned trunks spread broadcasts and widen the reach of an attack.",
       "switchport trunk allowed vlan <list>")
def unpruned_trunk(config: Config):
    for port in trunk_ports(config):
        allowed = port.child("switchport trunk allowed vlan")
        if not allowed or allowed.text.endswith(" all"):
            yield (allowed or port).number, f"{name_of(port)} allows all VLANs"


@check("L2003", Severity.MEDIUM, "PortFast without BPDU Guard",
       "A switch plugged into the port could join spanning tree and become root.",
       "spanning-tree bpduguard enable")
def bpdu_guard(config: Config):
    global_guard = any(
        re.match(r"spanning-tree portfast (edge )?bpduguard default", line.text)
        for line in config.lines
    )
    global_fast = any(
        re.match(r"spanning-tree portfast (edge )?default", line.text) for line in config.lines
    )
    for port in access_ports(config):
        fast = port.child("spanning-tree portfast")
        if (fast or global_fast) and not (
            global_guard or port.has("spanning-tree bpduguard enable")
        ):
            yield (fast or port).number, f"{name_of(port)} has no BPDU Guard"


@check("L2004", Severity.MEDIUM, "Port negotiates trunking (DTP)",
       "A host that speaks DTP can turn the port into a trunk and reach every VLAN.",
       "switchport mode access (or trunk), plus switchport nonegotiate")
def dynamic_port(config: Config):
    for port in interfaces(config):
        mode = port.child("switchport mode dynamic")
        if mode:
            yield mode.number, f"{name_of(port)} is in dynamic mode"


@check("L2005", Severity.MEDIUM, "Active user port in VLAN 1",
       "VLAN 1 also carries control traffic, so users should not share it.",
       "switchport access vlan <user VLAN>")
def vlan_one(config: Config):
    for port in access_ports(config):
        if access_vlan(port) == 1:
            line = port.child("switchport access vlan") or port
            yield line.number, f"{name_of(port)} is in VLAN 1"


@check("L2006", Severity.MEDIUM, "DHCP snooping missing on a user VLAN",
       "A rogue DHCP server can hand out itself as the gateway.",
       "ip dhcp snooping, then ip dhcp snooping vlan <list>")
def dhcp_snooping(config: Config):
    enabled = any(line.text == "ip dhcp snooping" for line in config.lines)
    covered: set[int] = set()
    for line in config.all("ip dhcp snooping vlan"):
        covered |= expand_vlans(line.text.removeprefix("ip dhcp snooping vlan"))
    seen: set[int] = set()
    for port in access_ports(config):
        vlan = access_vlan(port)
        if vlan is None or vlan in seen:
            continue
        if not (enabled and vlan in covered):
            seen.add(vlan)
            yield port.number, f"VLAN {vlan} is not protected by DHCP snooping"


# --- layer 3 ---------------------------------------------------------------

def addresses(interface: Line) -> list[int]:
    """Primary and secondary IPv4 addresses."""
    found = []
    for line in interface.children:
        match = re.match(r"ip address (\d+\.\d+\.\d+\.\d+) ", line.text)
        if match:
            try:
                found.append(to_int(match.group(1)))
            except Unsupported:
                continue
    return found


def ospf_interfaces(config: Config) -> Iterator[tuple[Line, Line, str]]:
    """Active, non-passive (interface, router process, area) triples."""
    for process in config.all("router ospf"):
        passive_default = process.has("passive-interface default")
        passive = {c.text.split(maxsplit=1)[1] for c in process.children
                   if c.text.startswith("passive-interface ")}
        active = {c.text.split(maxsplit=2)[2] for c in process.children
                  if c.text.startswith("no passive-interface ")}
        networks = []
        for item in process.children:
            words = item.text.split()
            if words[0] == "network" and len(words) == 5:
                try:
                    networks.append((to_int(words[1]), to_int(words[2]), words[4]))
                except Unsupported:
                    continue  # not a valid network statement
        # IOS uses the most specific network statement, so try those first.
        networks.sort(key=lambda network: network[1])
        for interface in interfaces(config):
            name = name_of(interface)
            if name.lower().startswith("loopback"):
                continue
            if (name not in active) if passive_default else (name in passive):
                continue
            area = next((area for network, wildcard, area in networks
                         for ip in addresses(interface)
                         if not (ip ^ network) & ~wildcard & ALL_BITS), None)
            if area is not None:
                yield interface, process, area


@check("L3001", Severity.MEDIUM, "OSPF neighbours are not authenticated",
       "Anyone on the segment could form an adjacency and inject routes.",
       "ip ospf authentication message-digest and ip ospf message-digest-key ...")
def ospf_authentication(config: Config):
    for interface, process, area in ospf_interfaces(config):
        if not (interface.has("ip ospf authentication")
                or process.has(f"area {area} authentication")):
            yield interface.number, f"{name_of(interface)} runs OSPF without authentication"


@check("L3002", Severity.MEDIUM, "OSPF hellos sent to a user network",
       "An interface with a DHCP relay faces users, who should never see routing traffic.",
       "router ospf <id> / passive-interface <interface>")
def ospf_on_user_network(config: Config):
    for interface, _, _ in ospf_interfaces(config):
        if interface.has("ip helper-address"):
            yield interface.number, f"{name_of(interface)} faces users but is not passive"


# --- access lists ----------------------------------------------------------

_ACL_USES = re.compile(
    r"\b(?:access-group(?: name)?|access-class(?: ipv4)?|distribute-list|source list"
    r"|match ip address|match address"
    r"|snmp-server community \S+(?: view \S+)? (?:ro|rw)"
    r"|ntp access-group (?:peer|serve|serve-only|query-only))"
    r" (?!prefix|route-map|gateway|name |ipv4 |ipv6 )(\S+)", re.IGNORECASE)


def acl_uses(config: Config) -> list[tuple[str, Line]]:
    """IPv4 ACL references. Prefix lists and IPv6 ACLs live in other namespaces."""
    return [
        (name, line) for line in config.walk() if not line.text.startswith("ipv6 ")
        for name in _ACL_USES.findall(line.text)
    ]


@check("ACL001", Severity.HIGH, "ACL entry can never take effect",
       "An earlier entry with the opposite action already matches all of its traffic.",
       "Move the specific entry above the broader one, or delete it")
def shadowed(config: Config):
    for acl in access_lists(config).values():
        for rule, earlier in acl.dead_rules():
            if rule.action != earlier.action:
                yield rule.line, (f"ACL {acl.name}: '{rule.text}' is hidden by "
                                  f"line {earlier.line} '{earlier.text}'")


@check("ACL002", Severity.LOW, "Redundant ACL entry",
       "Dead entries make a list harder to review.",
       "Delete the redundant entry")
def redundant(config: Config):
    for acl in access_lists(config).values():
        for rule, earlier in acl.dead_rules():
            if rule.action == earlier.action:
                yield rule.line, (f"ACL {acl.name}: '{rule.text}' repeats "
                                  f"line {earlier.line} '{earlier.text}'")


@check("ACL003", Severity.HIGH, "ACL permits all traffic",
       "With no deny above it, 'permit ip any any' makes the list filter nothing.",
       "Permit only the traffic that is needed")
def permits_all(config: Config):
    for acl in access_lists(config).values():
        for rule in acl.rules:
            if rule.action == "deny":
                break
            if rule.permits_everything:
                yield rule.line, f"ACL {acl.name} permits everything"
                break


@check("ACL004", Severity.HIGH, "Reference to an ACL that does not exist",
       "On an interface, IOS treats an undefined ACL as permit any.",
       "Define the ACL or fix the name")
def undefined_acl(config: Config):
    defined = access_lists(config)
    for name, line in acl_uses(config):
        if name not in defined:
            yield line.number, f"ACL {name} is used but not defined"


@check("ACL005", Severity.LOW, "ACL is defined but not used",
       "It may have been left behind, or someone forgot to apply it.",
       "Apply the ACL or remove it")
def unused_acl(config: Config):
    used = {name for name, _ in acl_uses(config)}
    for name, acl in access_lists(config).items():
        if name not in used:
            yield acl.line, f"ACL {name} is never referenced"


@check("ACL006", Severity.LOW, "ACL entry could not be analysed",
       "The entry uses syntax this tool does not model, so check it by hand.",
       "Review the entry manually")
def unsupported(config: Config):
    for acl in access_lists(config).values():
        for line in acl.unsupported:
            yield line.number, f"ACL {acl.name}: '{line.text}' was skipped"
