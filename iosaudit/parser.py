"""Turn IOS running-config text into a small tree of lines.

IOS configs are indentation based: a line with leading whitespace belongs to
the closest line above it that is indented less. Banners are the exception,
because their body is free text, so they are skipped as one unit.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from dataclasses import dataclass, field


@dataclass
class Line:
    number: int
    text: str
    children: list[Line] = field(default_factory=list)

    def child(self, prefix: str) -> Line | None:
        """Last child that starts with prefix. The last one wins in IOS."""
        found = None
        for item in self.children:
            if item.text == prefix or item.text.startswith(prefix + " "):
                found = item
        return found

    def has(self, prefix: str) -> bool:
        return self.child(prefix) is not None


@dataclass
class Config:
    path: str
    lines: list[Line]

    @property
    def hostname(self) -> str:
        line = self.first("hostname")
        return line.text.split()[-1] if line and " " in line.text else self.path

    def all(self, prefix: str) -> list[Line]:
        return [
            line for line in self.lines
            if line.text == prefix or line.text.startswith(prefix + " ")
        ]

    def first(self, prefix: str) -> Line | None:
        matches = self.all(prefix)
        return matches[0] if matches else None

    def has(self, prefix: str) -> bool:
        return bool(self.all(prefix))

    def walk(self) -> Iterator[Line]:
        stack = list(reversed(self.lines))
        while stack:
            line = stack.pop()
            yield line
            stack.extend(reversed(line.children))


_BANNER = re.compile(r"^banner\s+(?:\S+\s+)?(\^C|\S)(.*)$")


def parse(text: str, path: str = "<config>") -> Config:
    top: list[Line] = []
    stack: list[tuple[int, Line]] = []
    banner_end: str | None = None

    for number, raw in enumerate(text.splitlines(), start=1):
        if banner_end is not None:
            if banner_end in raw:
                banner_end = None
            continue

        body = raw.strip()
        if not body or body.startswith("!"):
            continue

        banner = _BANNER.match(body)
        if banner:
            top.append(Line(number, "banner"))
            stack = []
            if banner.group(1) not in banner.group(2):
                banner_end = banner.group(1)
            continue

        indent = len(raw) - len(raw.lstrip())
        line = Line(number, " ".join(body.split()))
        while stack and stack[-1][0] >= indent:
            stack.pop()
        (stack[-1][1].children if stack else top).append(line)
        stack.append((indent, line))

    return Config(path, top)
