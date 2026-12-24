"""Small helpers for times and for showing untrusted text safely."""

from __future__ import annotations

import time
import unicodedata
from datetime import datetime, timezone

# These can reorder the text around them, which is how "gpj.exe" is made to look like "exe.jpg".
BIDI_CONTROLS = frozenset("\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069")


def visible(value: object) -> str:
    """Spell out characters that could hide something in a terminal or a web page."""
    return "".join(
        f"[U+{ord(char):04X}]" if char in BIDI_CONTROLS or unicodedata.category(char) in ("Cc", "Cs") else char
        for char in str(value)
    )


def utc(seconds: float) -> str:
    return datetime.fromtimestamp(int(seconds), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def now() -> str:
    return utc(time.time())


def readable_time(value: str) -> str:
    try:
        moment = datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ")
    except (TypeError, ValueError):
        return str(value)
    return f"{moment.day} {moment:%b %Y, %H:%M} UTC"


def readable_bytes(value: object) -> str:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return str(value)
    size = float(value)
    for unit in ("bytes", "KB", "MB", "GB"):
        if abs(size) < 1000:
            return f"{size:.0f} {unit}" if unit == "bytes" or size >= 100 else f"{size:.1f} {unit}"
        size /= 1000
    return f"{size:.1f} TB"
