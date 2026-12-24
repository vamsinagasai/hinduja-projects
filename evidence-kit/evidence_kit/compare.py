"""Find what is new, gone and changed between two snapshots."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from .runner import Result, Row
from .sections import SECTIONS, Section


@dataclass
class SectionDifference:
    section: Section
    new: List[Row] = field(default_factory=list)
    gone: List[Row] = field(default_factory=list)
    changed: List[Tuple[Row, Row]] = field(default_factory=list)
    not_compared: str = ""

    @property
    def total(self) -> int:
        return len(self.new) + len(self.gone) + len(self.changed)


def compare_cases(before: Dict[str, Result], after: Dict[str, Result]) -> List[SectionDifference]:
    return [compare_section(section, before.get(section.name), after.get(section.name)) for section in SECTIONS]


def compare_section(section: Section, before: Optional[Result], after: Optional[Result]) -> SectionDifference:
    difference = SectionDifference(section)
    # An empty answer and no answer are different things. Without this check, a collector that timed out
    # in the second snapshot would look as if everything had been removed.
    missing = [
        label for label, result in (("first", before), ("second", after)) if result is None or result.status != "ok"
    ]
    if missing:
        difference.not_compared = f"Not collected in the {' or the '.join(missing)} snapshot."
        return difference
    old, new = _group(section, before.rows), _group(section, after.rows)
    for identity in sorted(old.keys() | new.keys()):
        # Rows that match exactly cancel out. What is left on both sides is a change.
        left = [row for values, row in old[identity].items() if values not in new[identity]]
        right = [row for values, row in new[identity].items() if values not in old[identity]]
        pairs = min(len(left), len(right))
        difference.changed += zip(left, right)
        difference.gone += left[pairs:]
        difference.new += right[pairs:]
    return difference


def changed_columns(section: Section, before: Row, after: Row) -> List[str]:
    return [
        column.key for column in section.columns
        if column.compared and before.get(column.key) != after.get(column.key)
    ]


def _group(section: Section, rows: List[Row]) -> Dict[tuple, Dict[tuple, Row]]:
    """Rows by identity, then by compared values. Ten copies of one program count as one."""
    groups: Dict[tuple, Dict[tuple, Row]] = defaultdict(dict)
    for row in rows:
        identity = tuple(str(row.get(key, "")) for key in section.identity)
        values = tuple(str(row.get(column.key, "")) for column in section.columns if column.compared)
        groups[identity].setdefault(values, row)
    return groups
