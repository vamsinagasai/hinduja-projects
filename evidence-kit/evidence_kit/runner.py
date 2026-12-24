"""Run collectors side by side. A slow or broken collector is recorded and never stops the others."""

from __future__ import annotations

import os
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Dict, List, Optional, Sequence

Row = Dict[str, object]


class CollectorFailed(Exception):
    """The collector ran but could not get an answer."""


class NotSupported(Exception):
    """This computer has no way to answer the question."""


class Skipped(Exception):
    """The collector was left out on purpose."""


@dataclass
class Context:
    """What a collector may use. `note` is shown next to its results."""

    deadline: float
    folder: Optional[Path] = None
    note: str = ""

    def time_left(self) -> float:
        return self.deadline - time.monotonic()

    def run(self, *command: str, accept: Sequence[int] = (0,)) -> str:
        try:
            done = subprocess.run(
                command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                timeout=max(self.time_left(), 0.01), env=command_environment(), check=False,
            )
        except FileNotFoundError:
            raise NotSupported(f"The command {command[0]} is not on this computer.") from None
        if done.returncode not in accept:
            raise CollectorFailed(f"The command {command[0]} stopped with code {done.returncode}.")
        return done.stdout.decode("utf-8", "replace")


@dataclass
class Result:
    name: str
    status: str  # ok, failed, timeout, unsupported or skipped
    rows: List[Row] = field(default_factory=list)
    note: str = ""
    milliseconds: Optional[int] = None


Collector = Callable[[Context], List[Row]]


def command_environment() -> Dict[str, str]:
    if os.name == "nt":
        return dict(os.environ)
    # Only the system folders, so a fake `ps` earlier in the user's PATH is never run,
    # and plain English text and UTC times, so the parsers see the same output everywhere.
    return {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LC_ALL": "C", "TZ": "UTC0", "HOME": str(Path.home())}


def run_one(name: str, collector: Collector, timeout: float, folder: Optional[Path] = None) -> Result:
    """Run one collector in its own daemon thread.

    Python cannot stop a thread, so a stuck one is left behind. Being a daemon it cannot keep the
    program open, and its late answer is thrown away. Commands it started are killed at the deadline.
    """
    started = time.monotonic()
    context = Context(deadline=started + timeout, folder=folder)
    finished: List[Result] = []

    def work() -> None:
        try:
            rows = collector(context)
            finished.append(Result(name, "ok", rows, context.note))
        except subprocess.TimeoutExpired:
            pass
        except Skipped as reason:
            finished.append(Result(name, "skipped", note=str(reason)))
        except NotSupported as reason:
            finished.append(Result(name, "unsupported", note=str(reason)))
        except CollectorFailed as reason:
            finished.append(Result(name, "failed", note=str(reason)))
        except Exception as error:  # a bug in one collector must not cost the user the other ten
            finished.append(Result(name, "failed", note=f"{type(error).__name__}: {error}"))

    thread = threading.Thread(target=work, name=f"collect-{name}", daemon=True)
    thread.start()
    thread.join(timeout)
    result = finished[0] if finished else Result(
        name, "timeout", note=f"Stopped after {timeout:g} seconds without an answer."
    )
    result.milliseconds = round((time.monotonic() - started) * 1000)
    return result


def run_all(
    collectors: Dict[str, Collector], timeout: float = 20, workers: int = 6, folder: Optional[Path] = None,
) -> List[Result]:
    """Results come back in the order the collectors were given, whichever finishes first."""
    with ThreadPoolExecutor(max_workers=workers) as pool:
        jobs = [pool.submit(run_one, name, collector, timeout, folder) for name, collector in collectors.items()]
        return [job.result() for job in jobs]
