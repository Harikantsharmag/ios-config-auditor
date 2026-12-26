import random

import pytest

from iosaudit.acl import Packet, Unsupported, access_lists, parse_rule, to_int
from iosaudit.parser import parse


def rule(text, extended=True):
    return parse_rule(text, 1, extended)


def acl(text, name="T"):
    return access_lists(parse(text))[name]


@pytest.mark.parametrize("outer, inner, expected", [
    ("permit ip any any", "deny tcp any host 10.0.0.1 eq 22", True),
    ("permit tcp any any", "deny ip any any", False),
    ("permit tcp 10.0.10.0 0.0.0.255 any", "deny tcp 10.0.10.0 0.0.0.127 any", True),
    ("permit tcp 10.0.10.0 0.0.0.127 any", "deny tcp 10.0.10.0 0.0.0.255 any", False),
    ("permit tcp any any range 20 25", "deny tcp any any eq telnet", True),
    ("permit tcp any any eq 22", "deny tcp any any range 20 25", False),
    ("permit tcp any any eq 22 23", "deny tcp any any range 22 23", True),
    ("permit tcp any any established", "deny tcp any any", False),
    ("permit tcp any any", "deny tcp any any established", True),
    ("permit icmp any any echo", "deny icmp any any echo-reply", False),
    # Non-contiguous wildcard: all even hosts.
    ("permit ip 10.0.0.0 0.0.0.254 any", "deny ip host 10.0.0.4 any", True),
    ("permit ip 10.0.0.0 0.0.0.254 any", "deny ip host 10.0.0.5 any", False),
])
def test_covers(outer, inner, expected):
    assert rule(outer).covers(rule(inner)) is expected


def test_neq_leaves_a_gap():
    assert rule("permit tcp any any neq 80").destination_ports == ((0, 79), (81, 65535))


def test_unknown_syntax_is_reported_not_guessed():
    with pytest.raises(Unsupported):
        rule("permit tcp object-group USERS any")
    assert len(acl("ip access-list extended T\n permit tcp object-group A any").unsupported) == 1


def test_sequence_numbers_decide_the_order():
    parsed = acl("ip access-list extended T\n 20 permit ip any any\n 10 deny ip host 10.0.0.1 any")
    assert [r.action for r in parsed.rules] == ["deny", "permit"]


def test_standard_numbered_list():
    parsed = acl("access-list 10 permit 10.0.0.1\naccess-list 10 deny any", "10")
    assert parsed.first_match(Packet("ip", to_int("10.0.0.1"), 0)).action == "permit"
    assert parsed.first_match(Packet("ip", to_int("10.0.0.2"), 0)).action == "deny"


def test_no_match_means_implicit_deny():
    assert acl("access-list 10 permit 10.0.0.1", "10").first_match(Packet("ip", 1, 0)) is None


def random_rule(rng):
    def address():
        kind = rng.choice(("any", "host", "wildcard"))
        if kind == "any":
            return "any"
        if kind == "host":
            return f"host 10.0.0.{rng.randrange(8)}"
        return f"10.0.0.{rng.randrange(8)} 0.0.0.{rng.randrange(8)}"

    def ports():
        low = rng.randrange(6)
        return rng.choice(("", f"eq {low}", f"neq {low}", f"gt {low}",
                           f"range {low} {low + rng.randrange(3)}"))

    protocol = rng.choice(("ip", "tcp", "udp"))
    parts = [rng.choice(("permit", "deny")), protocol, address()]
    parts += [ports()] if protocol != "ip" else []
    parts += [address()]
    parts += [ports()] if protocol != "ip" else []
    if protocol == "tcp" and rng.random() < 0.3:
        parts.append("established")
    return " ".join(part for part in parts if part)


def test_dead_rules_never_match_any_packet():
    """Check coverage analysis against brute-force first-match evaluation."""
    rng = random.Random(42)
    base = to_int("10.0.0.0")
    dead_seen = 0
    for _ in range(400):
        text = "ip access-list extended T\n" + "".join(
            f" {random_rule(rng)}\n" for _ in range(6))
        parsed = acl(text)
        assert not parsed.unsupported
        dead = {r.line for r, _ in parsed.dead_rules()}
        dead_seen += len(dead)
        for _ in range(300):
            protocol = rng.choice(("tcp", "udp"))
            packet = Packet(
                protocol, base + rng.randrange(8), base + rng.randrange(8),
                rng.randrange(9), rng.randrange(9),
                frozenset({"established"} if protocol == "tcp" and rng.random() < 0.5 else ()))
            hit = parsed.first_match(packet)
            assert hit is None or hit.line not in dead
    assert dead_seen > 100  # the test is pointless if nothing was ever dead
