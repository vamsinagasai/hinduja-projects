"""Collectors and parsers that more than one operating system uses."""

from __future__ import annotations

import calendar
import heapq
import os
import re
import stat
import time
from pathlib import Path
from typing import Callable, Iterator, List

from ..runner import CollectorFailed, Context, Row, Skipped
from ..text import utc

NEWEST_FILES = 200


def details(**values: object) -> List[Row]:
    """Turn computer_name="x" into a two-column row, leaving out what is not known."""
    return [
        {"item": name.replace("_", " ").capitalize(), "value": str(value)}
        for name, value in values.items() if value not in (None, "")
    ]


def first_word(command: str) -> str:
    """The program in a command line. The arguments are dropped because they can hold secrets."""
    command = command.strip()
    quoted = re.match(r'"([^"]+)"', command)
    if quoted:
        return quoted.group(1)
    windows_path = re.match(r"(?i)[a-z]:\\.+?\.(?:exe|cmd|bat|com|lnk)(?=\s|$)", command)
    if windows_path:
        return windows_path.group(0)
    return command.split(None, 1)[0] if command else ""


def split_address(value: str) -> tuple[str, int]:
    address, _, port = value.rpartition(":")
    return address.strip("[]") or "*", int(port)


def parse_ps(output: str, path_of: Callable[[int], str]) -> List[Row]:
    """Read `ps -o pid=,ppid=,user=,lstart=,<short name>=`.

    Times are in UTC because the command runs with TZ=UTC0. The short name comes from the kernel.
    The longer `args` column is never asked for.
    """
    rows = []
    for line in output.splitlines():
        parts = line.split(None, 8)
        if len(parts) < 9:
            continue
        pid, parent, user = int(parts[0]), int(parts[1]), parts[2]
        path = path_of(pid)
        rows.append({
            "pid": pid, "parent": parent, "user": user, "started": _started(" ".join(parts[3:8])),
            # The kernel cuts long names short, so prefer the file name when the path is known.
            "name": os.path.basename(path) or parts[8].strip(), "path": path,
        })
    return rows


def _started(value: str) -> str:
    return utc(calendar.timegm(time.strptime(value, "%a %b %d %H:%M:%S %Y")))


DF_LINE = re.compile(r"^(?P<device>.+?)\s+(?P<size>\d+)\s+-?\d+\s+(?P<free>-?\d+)\s+(?:-|\d+%)\s+(?P<mount>/.*)$")


def parse_df(output: str) -> List[Row]:
    """Read `df -kP`. Both the device and the mount point may contain spaces."""
    rows = []
    for line in output.splitlines()[1:]:
        match = DF_LINE.match(line)
        if match and int(match["size"]):
            rows.append({
                "device": match["device"], "mount": match["mount"],
                "size": int(match["size"]) * 1024, "free": max(int(match["free"]), 0) * 1024,
            })
    return rows


def recent_files(context: Context) -> List[Row]:
    if context.folder is None:
        raise Skipped("No folder was named, so no file names were read.")
    if not context.folder.is_dir():
        raise CollectorFailed("The folder you named could not be opened.")
    closed_folders: List[str] = []
    newest = heapq.nlargest(NEWEST_FILES, _walk(context, context.folder, closed_folders))
    notes = [f"The newest {NEWEST_FILES} files are listed."] if len(newest) == NEWEST_FILES else []
    if closed_folders:
        notes.append(f"{len(closed_folders)} folders could not be opened.")
    context.note = " ".join(notes)
    return [{"path": path, "size": size, "modified": utc(changed)} for changed, path, size in newest]


def _walk(context: Context, top: Path, closed_folders: List[str]) -> Iterator[tuple]:
    """Yield (changed, relative path, size). Files are looked at, never opened, and links are not followed."""
    waiting = [str(top)]
    while waiting:
        folder = waiting.pop()
        try:
            with os.scandir(folder) as entries:
                for entry in entries:
                    if context.time_left() <= 0:
                        raise CollectorFailed("The folder is too big to read in the time allowed.")
                    try:
                        info = entry.stat(follow_symlinks=False)
                    except OSError:
                        continue
                    if stat.S_ISDIR(info.st_mode):
                        waiting.append(entry.path)
                    elif stat.S_ISREG(info.st_mode):
                        yield info.st_mtime, os.path.relpath(entry.path, top), info.st_size
        except OSError:
            closed_folders.append(folder)
