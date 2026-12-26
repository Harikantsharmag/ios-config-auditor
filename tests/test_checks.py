import random
from pathlib import Path

import pytest

from iosaudit.checks import CHECKS, audit
from iosaudit.parser import parse

LABS = Path(__file__).parent.parent / "labs"


def rules(text):
    return {finding.rule for finding in audit(parse(text))}


def lab(name):
    return audit(parse((LABS / name).read_text(), name))


def test_hardened_labs_are_clean():
    assert lab("after/edge-router.cfg") == []
    assert lab("after/access-switch.cfg") == []


def test_insecure_labs_trigger_expected_rules():
    assert {f.rule for f in lab("before/edge-router.cfg")} == {
        "MGT001", "MGT002", "MGT003", "MGT004", "MGT005", "MGT006", "MGT007", "MGT009",
        "MGT010", "MGT011", "L3001", "L3002", "ACL001", "ACL002", "ACL004", "ACL005"}
    assert {f.rule for f in lab("before/access-switch.cfg")} == {
        "MGT001", "MGT002", "MGT008", "MGT009", "MGT010", "MGT011",
        "L2001", "L2002", "L2003", "L2004", "L2005", "L2006"}


def test_reports_never_contain_passwords():
    findings = lab("before/edge-router.cfg")
    assert not any("LabOnly" in finding.message for finding in findings)


def test_shadowed_rule_points_at_the_right_lines():
    finding = next(f for f in lab("before/edge-router.cfg") if f.rule == "ACL001")
    source = (LABS / "before/edge-router.cfg").read_text().splitlines()
    assert source[finding.line - 1].strip() == (
        "deny tcp 10.0.10.0 0.0.0.255 host 10.0.20.10 eq 3389")


@pytest.mark.parametrize("text, rule, expected", [
    ("line vty 0 4\n transport input ssh", "MGT001", False),
    ("line vty 0 4\n transport input none", "MGT002", False),
    ("snmp-server community s3cr3t RW", "MGT006", True),
    ("snmp-server community s3cr3t RO", "MGT006", False),
    ("interface Gi0/1\n switchport mode access\n shutdown", "L2005", False),
    ("ip access-list extended A\n permit ip any any", "ACL003", True),
    ("ip access-list extended A\n deny tcp any any eq 23\n permit ip any any", "ACL003", False),
    ("ip access-list standard 10\n permit any\nip nat inside source list 10 interface Gi0/0 overload",
     "ACL005", False),
    # 'vlan 10' must not count as a use of ACL 10.
    ("access-list 10 permit any\ninterface Gi0/1\n switchport access vlan 10", "ACL005", True),
    ("ip access-list extended A\n permit tcp object-group G any", "ACL006", True),
    ("route-map R permit 10\n match ip address prefix-list NETS", "ACL004", False),
    ("line vty 0 4\n ipv6 access-class V6-MGMT in", "ACL004", False),
    ("route-map R permit 10\n match ip address MISSING", "ACL004", True),
])
def test_single_rule(text, rule, expected):
    assert (rule in rules(text)) is expected


OSPF = "interface Gi0/0\n ip address 10.0.0.1 255.255.255.0\n{extra}router ospf 1\n{ospf}"


@pytest.mark.parametrize("extra, ospf, expected", [
    ("", " network 10.0.0.0 0.0.0.255 area 0\n", True),
    ("", " network 10.9.0.0 0.0.0.255 area 0\n", False),
    ("", " network 10.0.0.0 0.0.0.255 area 0\n area 0 authentication message-digest\n", False),
    ("", " network 10.0.0.0 0.0.0.255 area 0\n passive-interface Gi0/0\n", False),
    ("", " network 10.0.0.0 0.0.0.255 area 0\n passive-interface default\n", False),
    ("", (" network 10.0.0.0 0.0.0.255 area 0\n passive-interface default\n"
         " no passive-interface Gi0/0\n"), True),
    (" ip ospf authentication message-digest\n", " network 10.0.0.0 0.0.0.255 area 0\n", False),
])
def test_ospf_authentication(extra, ospf, expected):
    assert ("L3001" in rules(OSPF.format(extra=extra, ospf=ospf))) is expected


def test_banner_text_is_not_parsed():
    config = parse("banner motd ^C\nip http server\n^C\nhostname R1")
    assert config.hostname == "R1"
    assert not config.has("ip http server")


def test_rule_ids_are_unique():
    assert len({item.rule for item in CHECKS}) == len(CHECKS)


@pytest.mark.parametrize("text, rule, expected", [
    ("class-map X\n match access-group name WEB\nip access-list extended WEB\n permit tcp any any",
     "ACL004", False),
    ("class-map X\n match access-group name WEB\nip access-list extended WEB\n permit tcp any any",
     "ACL005", False),
    ("crypto map M 10 ipsec-isakmp\n match address VPN\nip access-list extended VPN\n permit ip any any",
     "ACL005", False),
    ("access-list 10 permit 10.0.0.1\nip http access-class ipv4 10", "ACL004", False),
    ("username bob secret 9 $9$ab password xyz", "MGT004", False),
    ("username bob privilege 15 password 7 0822", "MGT004", True),
    ("interface Gi0/1\n switchport mode access\n switchport access vlan dynamic", "L2005", False),
])
def test_valid_configs_do_not_raise_false_alarms(text, rule, expected):
    assert (rule in rules(text)) is expected


def test_ospf_check_sees_the_primary_address_when_a_secondary_exists():
    assert "L3001" in rules(
        "interface Gi0/0\n ip address 10.0.0.1 255.255.255.0\n"
        " ip address 172.16.0.1 255.255.255.0 secondary\n"
        "router ospf 1\n network 10.0.0.0 0.0.0.255 area 0")


def test_damaged_configs_never_crash_the_audit():
    """Shuffle, cut and corrupt real lines, as a bad copy and paste would."""
    rng = random.Random(7)
    lines = [line for path in LABS.rglob("*.cfg") for line in path.read_text().splitlines()]
    for _ in range(2000):
        damaged = []
        for line in rng.sample(lines, 12):
            words = line.split(" ")
            if rng.random() < 0.5:
                position = rng.randrange(len(words))
                words[position] = rng.choice(["", "x", "999", "10.0.0", "any", "^C", "-1"])
                words = words[:rng.randint(position, len(words))]
            damaged.append(" ".join(words))
        audit(parse("\n".join(damaged)))
