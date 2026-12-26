# Audit rules

| Rule | Severity | Checks for | Why it matters | Fix |
|---|---|---|---|---|
| MGT001 | High | Telnet allowed on VTY lines | Telnet sends usernames and passwords in clear text. | line vty 0 15 / transport input ssh |
| MGT002 | Medium | VTY lines without an access-class | Any host that can route to the device can reach the login prompt. | line vty 0 15 / access-class <management ACL> in |
| MGT003 | High | Weak or missing enable secret | 'enable password' is stored in clear text or in a reversible format. | enable algorithm-type scrypt secret <secret>, then no enable password |
| MGT004 | High | Recoverable password stored in the config | Type 0 is clear text and type 7 can be decoded in seconds. | username <name> algorithm-type scrypt secret <secret> |
| MGT005 | Medium | Clear-text web management enabled | 'ip http server' exposes a management login over unencrypted HTTP. | no ip http server |
| MGT006 | High | Unsafe SNMP community | Default or writable v1/v2c communities let anyone read or change the device. | Move to SNMPv3 with authPriv, or use a unique RO community plus an ACL |
| MGT007 | Medium | Idle sessions never time out | An abandoned admin session stays open for whoever finds it. | exec-timeout 10 0 |
| MGT008 | High | VTY lines with login disabled | 'no login' opens a session without asking for credentials. | line vty 0 15 / login local |
| MGT009 | Medium | No remote logging | Without a syslog server, evidence is lost when the device reloads. | logging host <syslog server> |
| MGT010 | Low | No NTP server | Logs from different devices can't be lined up if their clocks disagree. | ntp server <address> |
| MGT011 | Low | SSH version 2 not enforced | SSH version 1 has known protocol weaknesses. | ip ssh version 2 |
| L2001 | Medium | Trunk uses native VLAN 1 | An untagged native VLAN shared with user ports allows double-tag VLAN hopping. | switchport trunk native vlan <unused VLAN> |
| L2002 | Low | Trunk carries every VLAN | Unpruned trunks spread broadcasts and widen the reach of an attack. | switchport trunk allowed vlan <list> |
| L2003 | Medium | PortFast without BPDU Guard | A switch plugged into the port could join spanning tree and become root. | spanning-tree bpduguard enable |
| L2004 | Medium | Port negotiates trunking (DTP) | A host that speaks DTP can turn the port into a trunk and reach every VLAN. | switchport mode access (or trunk), plus switchport nonegotiate |
| L2005 | Medium | Active user port in VLAN 1 | VLAN 1 also carries control traffic, so users should not share it. | switchport access vlan <user VLAN> |
| L2006 | Medium | DHCP snooping missing on a user VLAN | A rogue DHCP server can hand out itself as the gateway. | ip dhcp snooping, then ip dhcp snooping vlan <list> |
| L3001 | Medium | OSPF neighbours are not authenticated | Anyone on the segment could form an adjacency and inject routes. | ip ospf authentication message-digest and ip ospf message-digest-key ... |
| L3002 | Medium | OSPF hellos sent to a user network | An interface with a DHCP relay faces users, who should never see routing traffic. | router ospf <id> / passive-interface <interface> |
| ACL001 | High | ACL entry can never take effect | An earlier entry with the opposite action already matches all of its traffic. | Move the specific entry above the broader one, or delete it |
| ACL002 | Low | Redundant ACL entry | Dead entries make a list harder to review. | Delete the redundant entry |
| ACL003 | High | ACL permits all traffic | With no deny above it, 'permit ip any any' makes the list filter nothing. | Permit only the traffic that is needed |
| ACL004 | High | Reference to an ACL that does not exist | On an interface, IOS treats an undefined ACL as permit any. | Define the ACL or fix the name |
| ACL005 | Low | ACL is defined but not used | It may have been left behind, or someone forgot to apply it. | Apply the ACL or remove it |
| ACL006 | Low | ACL entry could not be analysed | The entry uses syntax this tool does not model, so check it by hand. | Review the entry manually |
