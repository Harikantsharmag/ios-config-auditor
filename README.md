# IOS Config Auditor

[![Live preview](https://img.shields.io/badge/Live_preview-Try_it_in_your_browser-2ea44f?style=for-the-badge)](https://harikantsharmag.github.io/ios-config-auditor/)

[![CI](https://github.com/Harikantsharmag/ios-config-auditor/actions/workflows/ci.yml/badge.svg)](https://github.com/Harikantsharmag/ios-config-auditor/actions/workflows/ci.yml)

A network security engineering project by **Harikant Sharma**. This Python tool reads Cisco IOS router and switch configurations and reports security problems, with the line number and the command that fixes each one. It works offline on saved configs and never connects to a device.

![Terminal output listing six high-severity findings in a sample router config, then tracing a packet through an access list](docs/demo.svg)

## What it does

- **Audits** a config against 25 rules covering management access, switching, OSPF and access lists. See [docs/rules.md](docs/rules.md).
- **Finds dead ACL entries.** It works out when an earlier entry already matches everything a later one would, so a `deny` that can never fire is reported.
- **Traces a packet** through an ACL and shows which line permits or denies it.
- **Fits into CI.** It returns a failing exit code at the severity you choose, and can print JSON, Markdown or GitHub annotations.

It needs Python 3.10 or newer and has no other dependencies. The [live preview](https://harikantsharmag.github.io/ios-config-auditor/) runs the same Python code in your browser, and your config is never uploaded.

## Technologies

Python, Cisco IOS, access control lists (ACLs), OSPF, VLANs, SSH, SNMP, pytest, GitHub Actions, Pyodide

## Install and run

```bash
git clone https://github.com/Harikantsharmag/ios-config-auditor.git
cd ios-config-auditor
pip install .

iosaudit audit labs/before                      # 31 findings
iosaudit audit labs/after                       # the same network, hardened: 0 findings
iosaudit audit my-configs/ --format markdown    # a report you can paste into a ticket
iosaudit audit my-configs/ --fail-on medium --ignore MGT010
iosaudit rules                                  # list every check
```

## The ACL problem it solves

IOS reads an access list from the top and stops at the first match, so order matters. In this example someone meant to block Remote Desktop to a server:

```
ip access-list extended STAFF-IN
 permit tcp 10.0.10.0 0.0.0.255 any
 deny tcp 10.0.10.0 0.0.0.255 host 10.0.20.10 eq 3389
```

The `permit` matches first, so the `deny` does nothing. The config looks right and the port is open.

To find this, each entry is treated as a set of packets. Entry A makes entry B dead when A's protocol, addresses, ports and flags all include B's. For addresses, a wildcard bit of 1 means "don't care", which gives an exact test:

1. every bit A cares about is also a bit B cares about, and
2. A and B have the same value in all of those bits.

This also works for non-contiguous wildcards such as `0.0.0.254`. The code is in [`iosaudit/acl.py`](iosaudit/acl.py).

## How it is tested

- Each lab network has an insecure and a hardened version. The insecure one must trigger an exact list of rules, and the hardened one must trigger none.
- The dead-entry logic is checked against brute force: 400 random ACLs, 300 random packets each, and no packet may ever hit an entry reported as dead.
- Entries the parser doesn't understand are reported as `ACL006` instead of being skipped silently.

```bash
pip install -e ".[dev]"
pytest
```

## Limitations

- It has been tested on the lab configs in this repository, not on a production network.
- It supports IOS and IOS-XE style configs. NX-OS, IOS-XR and ASA are not supported.
- A dead entry is found when **one** earlier entry covers it, not when several earlier entries cover it together.
- IPv6 ACLs, object groups and time ranges are not analysed.
- Defaults differ between IOS versions, so settings that are absent from a config are reported only where the rule says so.

## Project layout

```
iosaudit/parser.py   config text to a tree of lines
iosaudit/acl.py      ACL parsing, packet matching, coverage analysis
iosaudit/checks.py   the audit rules
iosaudit/report.py   text, JSON, Markdown and GitHub output
index.html, docs/    the live preview and the rule list
labs/                sample configs, before and after hardening
tests/               unit, lab and randomised tests
```

All addresses, names and credentials in `labs/` are made up.

## Author

**Harikant Sharma**, Information Systems Engineering student at Humber Polytechnic, Toronto: [GitHub](https://github.com/Harikantsharmag), [LinkedIn](https://www.linkedin.com/in/harikant-sharma-a05b2a240/), [portfolio](https://harikant.net)

## License

[MIT](LICENSE)
