"""Build a case from made-up data, so the report can be tried without collecting anything."""

from __future__ import annotations

import json
from pathlib import Path
from typing import List

from .runner import Result, Row
from .seal import write_case
from .sections import BY_NAME

DATA = Path(__file__).parent / "demo_data"


def write_demo(folder: Path, later: bool = False) -> str:
    """The times are fixed, so the same demo always ends in the same seal."""
    sections = json.loads((DATA / "monday.json").read_text("utf-8"))
    if later:
        changes = json.loads((DATA / "thursday_changes.json").read_text("utf-8"))
        for name, change in changes.items():
            apply_change(name, sections[name], change)
        # The computer was restarted, so every program started again at the same time on the later day.
        for row in sections["processes"]["rows"]:
            row["started"] = row["started"].replace("2026-12-21", "2026-12-24")
    day = "2026-12-24" if later else "2026-12-21"
    snapshot = {
        "label": "asha-laptop", "demo": True, "platform": "linux", "folder": "/home/asha/Documents",
        "started": f"{day}T09:00:00Z", "finished": f"{day}T09:00:21Z",
    }
    return write_case(folder, snapshot, [Result(name, **section) for name, section in sections.items()])


def apply_change(name: str, section: dict, change: dict) -> None:
    identity = BY_NAME[name].identity

    def same(row: Row, other: Row) -> bool:
        return all(row[key] == other[key] for key in identity)

    rows: List[Row] = section["rows"]
    for gone in change.get("remove", []):
        rows = [row for row in rows if not gone.items() <= row.items()]
    for new in change.get("replace", []):
        rows = [new if same(row, new) else row for row in rows]
    section["rows"] = change.get("add", []) + rows
    section.update({key: change[key] for key in ("status", "note") if key in change})
