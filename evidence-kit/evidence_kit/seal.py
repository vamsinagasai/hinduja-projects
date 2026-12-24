"""Write a case folder and prove later that nothing in it moved.

    CASE/
      artefacts/system.json ...   one canonical JSON file per section
      artefacts/snapshot.json     when, where and how the snapshot was taken
      manifest.json               every file with its SHA-256, linked in a hash chain
      report.html                 made from the files above, so it is not sealed itself

The chain starts from the manifest header. Each link hashes the link before it together with its own
entry, so the last link depends on every byte of the case. That last link is the seal.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional

from . import __version__
from .runner import Result

FORMAT = "evidence-kit-case/1"
MANIFEST = "manifest.json"
REPORT = "report.html"
NOT_SEALED = {MANIFEST, REPORT}
ARTEFACT_PATH = re.compile(r"artefacts/[a-z0-9_-]+\.json")


class CaseError(Exception):
    """The folder cannot be used as a case."""


@dataclass
class Problem:
    kind: str  # changed, removed, added, manifest or seal
    path: str
    detail: str


@dataclass
class Check:
    seal: str = ""
    problems: List[Problem] = field(default_factory=list)
    files: List[dict] = field(default_factory=list)
    compared_with_note: bool = False

    @property
    def intact(self) -> bool:
        return not self.problems


def canonical(value: object) -> bytes:
    """The same data always gives the same bytes. ASCII only, so odd file names survive too."""
    text = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)
    return text.encode("ascii") + b"\n"


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def next_link(previous: str, entry: dict) -> str:
    return sha256(previous.encode("ascii") + b"\n" + canonical(entry))


def write_case(folder: Path, snapshot: dict, results: List[Result]) -> str:
    """Write and seal a new case. Returns the seal value."""
    prepare_folder(folder)
    (folder / "artefacts").mkdir(mode=0o700)
    contents = {"snapshot": snapshot, **{result.name: vars(result) for result in results}}
    header = {"format": FORMAT, "tool": f"evidence-kit {__version__}", "created": snapshot["finished"]}
    link = sha256(canonical(header))
    files = []
    for name in sorted(contents):
        data = canonical(contents[name])
        entry = {"path": f"artefacts/{name}.json", "bytes": len(data), "sha256": sha256(data)}
        write_private(folder / entry["path"], data)
        link = next_link(link, entry)
        files.append({**entry, "link": link})
    # Written last: a case without a manifest is a case that was never finished.
    write_private(folder / MANIFEST, json.dumps({**header, "files": files, "seal": link}, indent=2).encode() + b"\n")
    return link


def prepare_folder(folder: Path) -> None:
    if folder.exists() and (not folder.is_dir() or any(folder.iterdir())):
        raise CaseError(f"{folder} already exists and is not empty. Choose a new folder.")
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)


def write_private(path: Path, data: bytes) -> None:
    """Create a file only its owner can read. Never overwrites."""
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0), 0o600), "wb") as file:
        file.write(data)


def verify_case(folder: Path, noted_seal: Optional[str] = None) -> Check:
    """Check every file. With the seal the user wrote down, also catch a case that was sealed again."""
    if not folder.is_dir():
        raise CaseError(f"{folder} is not a folder.")
    check = Check()
    manifest = _read_manifest(folder, check)
    if manifest is not None:
        _check_chain(manifest, check)
        for entry in check.files:
            _check_file(folder, entry, check)
        _find_added_files(folder, {entry["path"] for entry in check.files}, check)
    if noted_seal is not None:
        check.compared_with_note = True
        if not hmac.compare_digest(_plain(noted_seal), _plain(check.seal)):
            check.problems.append(Problem("seal", MANIFEST, "The seal is not the one you wrote down."))
    return check


def _plain(seal: str) -> bytes:
    return "".join(seal.split()).lower().encode("utf-8", "replace")


def _read_manifest(folder: Path, check: Check) -> Optional[dict]:
    path = folder / MANIFEST
    if not path.is_file():
        check.problems.append(Problem("removed", MANIFEST, "The manifest is missing, so nothing can be checked."))
        return None
    try:
        manifest = json.loads(path.read_bytes())
        header_is_text = all(isinstance(manifest[key], str) for key in ("format", "tool", "created", "seal"))
        entries = manifest["files"]
        entries_fit = isinstance(entries, list) and all(_is_entry(entry) for entry in entries)
        if not header_is_text or not entries_fit or manifest["format"] != FORMAT:
            raise ValueError
    except (OSError, ValueError, KeyError, TypeError, RecursionError):
        check.problems.append(Problem("manifest", MANIFEST, "The manifest is damaged, so nothing can be checked."))
        return None
    return manifest


def _is_entry(entry: object) -> bool:
    # The manifest may have been edited, so a path in it must never lead out of the case folder.
    return (
        isinstance(entry, dict)
        and all(isinstance(entry.get(key), str) for key in ("path", "sha256", "link"))
        and isinstance(entry.get("bytes"), int)
        and ARTEFACT_PATH.fullmatch(entry["path"]) is not None
    )


def _check_chain(manifest: dict, check: Check) -> None:
    check.seal, check.files = manifest["seal"], manifest["files"]
    link = sha256(canonical({key: manifest[key] for key in ("format", "tool", "created")}))
    for entry in check.files:
        link = next_link(link, {key: entry[key] for key in ("path", "bytes", "sha256")})
        if link != entry["link"]:
            detail = f"The chain breaks at {entry['path']}. That entry, or something before it, was edited."
            check.problems.append(Problem("manifest", MANIFEST, detail))
            return
    if link != check.seal:
        check.problems.append(Problem("manifest", MANIFEST, "The seal does not match the list of files."))


def _check_file(folder: Path, entry: dict, check: Check) -> None:
    path = folder / entry["path"]
    if path.is_symlink():
        check.problems.append(Problem("changed", entry["path"], "It was replaced by a link."))
    elif not path.is_file():
        check.problems.append(Problem("removed", entry["path"], "It is in the manifest but not in the folder."))
    else:
        data = path.read_bytes()
        if sha256(data) != entry["sha256"]:
            size = f" It was {entry['bytes']} bytes and is now {len(data)}." if len(data) != entry["bytes"] else ""
            check.problems.append(Problem("changed", entry["path"], f"Its contents are not what was sealed.{size}"))


def _find_added_files(folder: Path, known: set, check: Check) -> None:
    for parent, folders, names in os.walk(folder):
        folders.sort()  # Disks list folders in any order. The report should not change with it.
        links = [name for name in folders if os.path.islink(os.path.join(parent, name))]
        for name in sorted(names + links):
            path = Path(parent, name).relative_to(folder).as_posix()
            if path not in known and path not in NOT_SEALED:
                check.problems.append(Problem("added", path, "It was not there when the case was sealed."))


def read_case(folder: Path, check: Check) -> tuple[dict, Dict[str, Result]]:
    """Load what can be loaded. Files may have been tampered with, so every shape is checked."""
    snapshot, results = {}, {}
    for entry in check.files:
        path = folder / entry["path"]
        name = path.stem
        try:
            content = json.loads(path.read_bytes()) if not path.is_symlink() else None
        except (OSError, ValueError, RecursionError):
            content = None
        if name == "snapshot":
            snapshot = content if isinstance(content, dict) else {}
        else:
            results[name] = _as_result(name, content)
    return snapshot, results


def _as_result(name: str, content: object) -> Result:
    if not isinstance(content, dict) or not isinstance(content.get("rows"), list):
        return Result(name, "unreadable", note="This file is missing or damaged, so its contents cannot be shown.")
    return Result(
        name, str(content.get("status")), [row for row in content["rows"] if isinstance(row, dict)],
        str(content.get("note") or ""), content.get("milliseconds"),
    )
