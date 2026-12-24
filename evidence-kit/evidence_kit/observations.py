"""Plain facts from a snapshot that deserve a second look. They are not a verdict."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Dict, List

from .runner import Result, Row

LOOPBACK = re.compile(r"^(127\.|::1$|::ffff:127\.|localhost$)")
# Places any program can write to. Installed software normally lives elsewhere.
WRITABLE_PLACES = re.compile(r"(?i)^(/private)?/tmp/|^(/private)?/var/tmp/|/downloads/|\\downloads\\|\\temp\\")
HOME = re.compile(r"(?i)^(/home/|/users/|~/|[a-z]:\\users\\)")
NEARLY_FULL = 0.9


@dataclass
class Observation:
    section: str
    text: str


def observe(results: Dict[str, Result]) -> List[Observation]:
    def rows(name: str) -> List[Row]:
        return results[name].rows if name in results else []

    found = []
    # One program often listens on both IPv4 and IPv6, which is still one thing to look at.
    open_ports = {
        (row.get("port"), row.get("process")): None
        for row in rows("ports") if not LOOPBACK.match(str(row.get("address")))
    }
    for port, process in open_ports:
        found.append(Observation("ports", f"{process or 'A program'} accepts connections from other devices on port {port}."))
    for path in sorted({str(row.get("path")) for row in rows("processes")}):
        if WRITABLE_PLACES.search(path):
            found.append(Observation("processes", f"A program is running from a temporary or downloads folder: {path}"))
    for row in rows("startup"):
        if HOME.search(str(row.get("program"))):
            found.append(Observation("startup", f"{row.get('name')} starts by itself from a home folder."))
    counted = set()
    for row in rows("disks"):
        size, free = row.get("size"), row.get("free")
        if isinstance(size, int) and isinstance(free, int) and size > 0 and 1 - free / size >= NEARLY_FULL:
            # Volumes on one macOS disk share their space and all report the same numbers.
            if (size, free) in counted:
                continue
            counted.add((size, free))
            found.append(Observation("disks", f"The disk at {row.get('mount')} is {(1 - free / size):.0%} full."))
    return found
