// Made by docs/tools/results.py from the real tool. tests/test_site.py checks that it is up to date.
export const RESULTS = {
 "before": {
  "lines": [
   "! Lab file. Deliberately insecure. Every address and credential is made up.",
   "hostname EDGE-R1",
   "!",
   "enable password LabOnly-1",
   "username admin privilege 15 password 0 LabOnly-2",
   "!",
   "ip http server",
   "!",
   "interface GigabitEthernet0/0",
   " description Uplink to ISP",
   " ip address 203.0.113.2 255.255.255.252",
   " ip access-group OUTSIDE-IN in",
   "!",
   "interface GigabitEthernet0/1",
   " description Link to core switch",
   " ip address 10.0.0.1 255.255.255.252",
   "!",
   "interface GigabitEthernet0/2",
   " description Staff LAN",
   " ip address 10.0.10.1 255.255.255.0",
   " ip helper-address 10.0.20.5",
   " ip access-group STAFF-IN in",
   "!",
   "interface GigabitEthernet0/3",
   " description Guest LAN",
   " ip address 10.0.30.1 255.255.255.0",
   " ip access-group GUEST-IN in",
   "!",
   "router ospf 1",
   " network 10.0.0.0 0.0.255.255 area 0",
   "!",
   "ip access-list extended OUTSIDE-IN",
   " permit tcp any any established",
   " permit tcp any host 203.0.113.2 eq 443",
   " permit udp any eq domain any",
   "!",
   "ip access-list extended STAFF-IN",
   " permit tcp 10.0.10.0 0.0.0.255 any",
   " deny tcp 10.0.10.0 0.0.0.255 host 10.0.20.10 eq 3389",
   " permit tcp 10.0.10.0 0.0.0.127 any eq 443",
   " permit udp 10.0.10.0 0.0.0.255 any eq domain",
   "!",
   "access-list 10 permit 10.0.99.0 0.0.0.255",
   "!",
   "snmp-server community public RO",
   "!",
   "banner motd ^C",
   "interface text inside a banner must not be parsed",
   "^C",
   "!",
   "line con 0",
   " exec-timeout 0 0",
   "line vty 0 4",
   " login local",
   " transport input telnet ssh",
   "!",
   "end"
  ],
  "found": [
   [
    1,
    "MGT009"
   ],
   [
    1,
    "MGT010"
   ],
   [
    1,
    "MGT011"
   ],
   [
    4,
    "MGT003"
   ],
   [
    5,
    "MGT004"
   ],
   [
    7,
    "MGT005"
   ],
   [
    14,
    "L3001"
   ],
   [
    18,
    "L3001"
   ],
   [
    18,
    "L3002"
   ],
   [
    24,
    "L3001"
   ],
   [
    27,
    "ACL004"
   ],
   [
    39,
    "ACL001"
   ],
   [
    40,
    "ACL002"
   ],
   [
    43,
    "ACL005"
   ],
   [
    45,
    "MGT006"
   ],
   [
    52,
    "MGT007"
   ],
   [
    53,
    "MGT002"
   ],
   [
    55,
    "MGT001"
   ]
  ]
 },
 "after": {
  "lines": [
   "! Lab file. Hardened version. Every address and credential is made up.",
   "hostname EDGE-R1",
   "!",
   "enable secret 9 $9$EXAMPLE-NOT-A-REAL-HASH",
   "username admin privilege 15 secret 9 $9$EXAMPLE-NOT-A-REAL-HASH",
   "!",
   "no ip http server",
   "ip ssh version 2",
   "!",
   "interface GigabitEthernet0/0",
   " description Uplink to ISP",
   " ip address 203.0.113.2 255.255.255.252",
   " ip access-group OUTSIDE-IN in",
   "!",
   "interface GigabitEthernet0/1",
   " description Link to core switch",
   " ip address 10.0.0.1 255.255.255.252",
   " ip ospf authentication message-digest",
   " ip ospf message-digest-key 1 md5 7 EXAMPLE",
   "!",
   "interface GigabitEthernet0/2",
   " description Staff LAN",
   " ip address 10.0.10.1 255.255.255.0",
   " ip helper-address 10.0.20.5",
   " ip access-group STAFF-IN in",
   "!",
   "interface GigabitEthernet0/3",
   " description Guest LAN",
   " ip address 10.0.30.1 255.255.255.0",
   " ip access-group GUEST-IN in",
   "!",
   "router ospf 1",
   " passive-interface default",
   " no passive-interface GigabitEthernet0/1",
   " network 10.0.0.0 0.0.255.255 area 0",
   "!",
   "ip access-list extended OUTSIDE-IN",
   " permit tcp any any established",
   " permit tcp any host 203.0.113.2 eq 443",
   " permit udp any eq domain any",
   "!",
   "ip access-list extended STAFF-IN",
   " deny tcp 10.0.10.0 0.0.0.255 host 10.0.20.10 eq 3389",
   " permit tcp 10.0.10.0 0.0.0.255 any",
   " permit udp 10.0.10.0 0.0.0.255 any eq domain",
   " permit udp any eq bootpc any eq bootps",
   "!",
   "ip access-list extended GUEST-IN",
   " deny ip any 10.0.0.0 0.255.255.255",
   " permit ip 10.0.30.0 0.0.0.255 any",
   "!",
   "access-list 10 permit 10.0.99.0 0.0.0.255",
   "!",
   "logging host 10.0.99.20",
   "ntp server 10.0.99.21",
   "!",
   "line con 0",
   " exec-timeout 10 0",
   " login local",
   "line vty 0 15",
   " access-class 10 in",
   " exec-timeout 10 0",
   " login local",
   " transport input ssh",
   "!",
   "end"
  ],
  "found": []
 }
};
