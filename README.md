# IOS Config Auditor

[![CI](https://github.com/Harikantsharmag/ios-config-auditor/actions/workflows/ci.yml/badge.svg)](https://github.com/Harikantsharmag/ios-config-auditor/actions/workflows/ci.yml)

Every office network has a device that decides what gets in and what stays out. This Python tool reads its settings and finds the security rules that aren't working. It is a network security project by **Harikant Sharma**, Information Systems Engineering student at Humber Polytechnic in Toronto.

### [Open the live website](https://harikantsharmag.github.io/ios-config-auditor/)

You put two security rules in the right order, see them as real router settings, then run the real tool in your browser.

[![A white office router with two rules on its front. Line 1 lets staff open everything, so line 2, which protects the main server, is never read](docs/preview.png)](https://harikantsharmag.github.io/ios-config-auditor/)

IOS here means the software inside Cisco network equipment, not iPhones.

## The problem

A router reads its list of rules from the top and stops at the first one that fits. If a broad rule comes first, a stricter rule below it is never read:

```
ip access-list extended STAFF-IN
 permit tcp 10.0.10.0 0.0.0.255 any
 deny tcp 10.0.10.0 0.0.0.255 host 10.0.20.10 eq 3389
```

The second line should stop staff from opening a remote desktop on the server. The first line already lets them through, so the server is open, and the settings still look correct.

## What the tool does

- **Checks** Cisco IOS settings against [25 rules](docs/rules.md) covering remote login, passwords, VLANs, OSPF and access control lists (ACLs)
- **Finds rules that can never work**, like the one above
- **Traces** a packet through an access list and shows which line lets it through or blocks it
- **Explains** each problem with its line number, the reason and a way to fix it

It works on saved settings files. It never connects to a device or changes one.

## Run it

You need Python 3.10 or newer and Git. The tool has no other dependencies.

```bash
git clone https://github.com/Harikantsharmag/ios-config-auditor.git
cd ios-config-auditor
pip install .

iosaudit audit labs/before                      # practice network with mistakes: 31 findings
iosaudit audit labs/after                       # the same network, repaired: 0 findings
iosaudit trace labs/before/edge-router.cfg STAFF-IN tcp 10.0.10.5 10.0.20.10 3389
iosaudit audit my-configs/ --format markdown    # a report you can paste into a ticket
iosaudit audit my-configs/ --fail-on medium --ignore MGT010
iosaudit rules                                  # list every rule
```

![Terminal output listing six high-severity findings in a sample router config, then tracing a packet through an access list](docs/demo.svg)

## How it works

1. `parser.py` turns the settings file into a tree of lines, and skips banner text.
2. `acl.py` treats each access list entry as a set of packets. Entry A makes entry B dead when A's protocol, addresses, ports and flags include all of B's.
3. `checks.py` runs the 25 rules.
4. `report.py` prints the result as text, JSON, Markdown or GitHub annotations.

For addresses, a wildcard bit of 1 means "don't care". That gives an exact test: every bit A cares about is also one B cares about, and both have the same value in those bits. It also works for non-contiguous wildcards such as `0.0.0.254`.

The website runs these same Python files in the browser with Pyodide. Settings you paste there stay on your computer. The page is [index.html](index.html), with the 3D scene in [docs/model](docs/model). Build the scene with `npm install` and `npm run build` in the `docs` folder.

## How it is tested

```bash
pip install -e ".[dev]"
pytest
```

There are 65 automatic tests, and GitHub runs them on every change.

- Two practice networks each have a faulty and a repaired version. The faulty one must trigger an exact list of rules, and the repaired one none.
- The dead rule logic is compared with brute force: 400 random access lists with 300 random packets each. No packet may ever match an entry reported as dead.
- One test feeds the tool 2,000 damaged files to make sure it never crashes.

## Limits

- It has been tested on the practice files in this repository, not on a production network.
- It supports IOS and IOS-XE style settings. NX-OS, IOS-XR and ASA are not supported.
- It finds an entry covered by **one** earlier entry, not by several together.
- IPv6 access lists, object groups and time ranges are not analysed.
- Defaults differ between IOS versions, so missing settings are reported only where the rule says so.

All addresses, names and passwords in `labs/` are made up.

## What I learned

- The order of access list rules matters as much as the rules themselves.
- A tool that passes tidy examples can still crash on real-world mess. Feeding it damaged files found bugs the first tests missed.
- A false alarm is a bug too. If a tool complains about correct settings, people stop reading it.

## My part

This is my own project. I set the goal and made the decisions.

**Harikant Sharma**, Bachelor of Engineering (Honours) in Information Systems Engineering, Humber Polytechnic, Toronto. [GitHub](https://github.com/Harikantsharmag) | [LinkedIn](https://www.linkedin.com/in/harikant-sharma-a05b2a240/)

## History

First released on 26 December 2026. The project moved to a new repository on 29 December 2026, so the repository looks newer than the work in it. Every change keeps its original date.

## License

[MIT](LICENSE). The website font, Mona Sans, uses the [SIL Open Font License](docs/fonts/LICENSES.txt), and the 3D scene uses [three.js](docs/LIBRARIES.txt) (MIT).
