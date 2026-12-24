"""What a snapshot contains. The consent text, the comparison and the report all read this list."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Column:
    key: str
    label: str
    kind: str = "text"  # text, path, bytes or time
    # Values such as process ids differ in every snapshot, so comparing them only makes noise.
    compared: bool = True


@dataclass(frozen=True)
class Section:
    name: str
    title: str
    collects: str
    identity: tuple[str, ...]
    columns: tuple[Column, ...]


SECTIONS = (
    Section(
        "system", "Computer", "Computer name, processor type, memory and start time",
        ("item",),
        (Column("item", "Detail"), Column("value", "Value")),
    ),
    Section(
        "os", "Operating system", "Operating system name, version and build",
        ("item",),
        (Column("item", "Detail"), Column("value", "Value")),
    ),
    Section(
        "accounts", "Local accounts", "Names of the local accounts, and nothing else about them",
        ("name",),
        (Column("name", "Account name"),),
    ),
    Section(
        "startup", "Startup items", "Programs set to start by themselves, without their arguments",
        ("name", "source"),
        (Column("name", "Name"), Column("program", "Program", "path"), Column("source", "Set in", "path")),
    ),
    Section(
        "ports", "Listening ports", "Network ports that programs are listening on",
        ("address", "port", "process"),
        (
            Column("port", "Port"), Column("address", "Address"), Column("process", "Program"),
            Column("pid", "Process id", compared=False),
        ),
    ),
    Section(
        "processes", "Running programs", "Running programs, their owner and start time, without their arguments",
        ("name", "user", "path"),
        (
            Column("name", "Program"), Column("user", "Account"), Column("path", "Location", "path"),
            Column("started", "Started", "time", compared=False),
            Column("pid", "Process id", compared=False), Column("parent", "Started by", compared=False),
        ),
    ),
    Section(
        "apps", "Installed apps", "Installed apps and their versions",
        ("name", "source"),
        (Column("name", "App"), Column("version", "Version"), Column("source", "Found in", "path")),
    ),
    Section(
        "disks", "Disks", "Mounted disks, their size and free space",
        ("mount",),
        (
            Column("mount", "Mounted at", "path"), Column("device", "Device", "path"), Column("type", "Type"),
            Column("size", "Size", "bytes"), Column("free", "Free", "bytes", compared=False),
        ),
    ),
    Section(
        "network", "Network interfaces", "Network interfaces and their addresses",
        ("name",),
        (
            Column("name", "Interface"), Column("state", "State"), Column("mac", "Hardware address"),
            Column("addresses", "Addresses"),
        ),
    ),
    Section(
        "usb", "USB devices", "Connected USB devices, without their serial numbers",
        ("name", "maker", "device_id"),
        (Column("name", "Device"), Column("maker", "Maker"), Column("device_id", "Product code")),
    ),
    Section(
        "files", "Recent files", "Names, sizes and dates of the newest files in a folder, only if you name one",
        ("path",),
        (Column("path", "File", "path"), Column("size", "Size", "bytes"), Column("modified", "Changed", "time")),
    ),
)

BY_NAME = {section.name: section for section in SECTIONS}

NEVER_COLLECTED = (
    "file contents", "passwords", "browser history", "keystrokes", "command-line arguments",
)
