"""One module per operating system. Each offers COLLECTORS, a function for every section it can answer.

To add a collector: describe it in sections.py, then add a function with the same name here.
"""

from __future__ import annotations

import sys
from typing import Dict

from ..runner import Collector, Context, NotSupported, Skipped
from ..sections import SECTIONS


def for_this_computer(platform: str = sys.platform, skip: tuple = ()) -> Dict[str, Collector]:
    available = _module_for(platform)
    chosen: Dict[str, Collector] = {}
    for section in SECTIONS:
        if section.name in skip:
            chosen[section.name] = _skipped
        else:
            chosen[section.name] = available.get(section.name, _not_supported)
    return chosen


def _module_for(platform: str) -> Dict[str, Collector]:
    if platform == "darwin":
        from . import macos
        return macos.COLLECTORS
    if platform.startswith("linux"):
        from . import linux
        return linux.COLLECTORS
    if platform == "win32":
        from . import windows
        return windows.COLLECTORS
    return {}


def _skipped(context: Context) -> list:
    raise Skipped("Left out because you asked.")


def _not_supported(context: Context) -> list:
    raise NotSupported("There is no collector for this on your operating system yet.")
