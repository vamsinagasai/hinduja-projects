"""The command line."""

from __future__ import annotations

import argparse
import platform
import sys
from pathlib import Path
from typing import List, Optional

from . import __version__
from .collectors import for_this_computer
from .compare import SectionDifference, compare_cases
from .demo import write_demo
from .report import comparison_page, snapshot_page
from .runner import Result, run_all
from .seal import REPORT, CaseError, Check, prepare_folder, read_case, verify_case, write_case
from .sections import BY_NAME, NEVER_COLLECTED, SECTIONS
from .text import now, visible

OK, CHANGED, UNUSABLE = 0, 1, 2


def main(arguments: Optional[List[str]] = None) -> int:
    # Windows may otherwise fail to print a file name its console has no letters for.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="backslashreplace")
    options = build_parser().parse_args(arguments)
    try:
        return options.action(options)
    except (CaseError, OSError) as error:
        print(f"evidence-kit: {visible(error)}", file=sys.stderr)
        return UNUSABLE
    except KeyboardInterrupt:
        print("\nStopped.", file=sys.stderr)
        return UNUSABLE


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python3 -m evidence_kit",
        description="Take a read-only snapshot of a computer you own, seal it and read it as a web page.",
    )
    parser.add_argument("--version", action="version", version=__version__)
    commands = parser.add_subparsers(title="commands", required=True, metavar="COMMAND")

    collect = commands.add_parser("collect", help="take a snapshot of this computer")
    collect.add_argument("--out", type=Path, required=True, metavar="CASE", help="a new folder for the case")
    collect.add_argument("--folder", type=Path, help="also list the newest files in this folder, by name only")
    collect.add_argument("--skip", nargs="+", default=[], choices=list(BY_NAME), metavar="SECTION",
                         help=f"leave out sections: {', '.join(BY_NAME)}")
    collect.add_argument("--label", help="a name for the snapshot (default: the computer name)")
    collect.add_argument("--timeout", type=positive(float), default=20, help="seconds for each section (default: 20)")
    collect.add_argument("--workers", type=positive(int), default=6, help="sections read at once (default: 6)")
    collect.add_argument("--yes", action="store_true", help="do not ask before starting")
    collect.set_defaults(action=run_collect)

    verify = commands.add_parser("verify", help="check that nothing in a case was changed")
    verify.add_argument("case", type=Path, metavar="CASE")
    verify.add_argument("--seal", help="the seal value you wrote down when the case was made")
    verify.set_defaults(action=run_verify)

    report = commands.add_parser("report", help="make a web page from a case")
    report.add_argument("case", type=Path, metavar="CASE")
    report.add_argument("--seal", help="the seal value you wrote down when the case was made")
    report.add_argument("--out", type=Path, metavar="FILE", help=f"where to write it (default: CASE/{REPORT})")
    report.set_defaults(action=run_report)

    compare = commands.add_parser("compare", help="show what changed between two cases")
    compare.add_argument("before", type=Path, metavar="CASE_A")
    compare.add_argument("after", type=Path, metavar="CASE_B")
    compare.add_argument("--html", type=Path, metavar="FILE", help="also write the comparison as a web page")
    compare.set_defaults(action=run_compare)

    demo = commands.add_parser("demo", help="make a case from made-up data")
    demo.add_argument("--out", type=Path, required=True, metavar="CASE", help="a new folder for the case")
    demo.add_argument("--later", action="store_true", help="the same computer three days later, to try compare")
    demo.set_defaults(action=run_demo)
    return parser


def positive(kind: type):
    def convert(value: str):
        number = kind(value)
        if not 0 < number < 100_000:
            raise ValueError
        return number
    convert.__name__ = "positive number"
    return convert


def run_collect(options: argparse.Namespace) -> int:
    print(what_happens(options))
    if not options.yes and not confirmed():
        print("Nothing was collected.")
        return UNUSABLE
    prepare_folder(options.out)
    started = now()
    folder = options.folder.expanduser().resolve() if options.folder else None
    results = run_all(
        for_this_computer(skip=tuple(options.skip)), options.timeout, options.workers, folder,
    )
    # Someone who leaves out the computer section does not expect its name on the cover either.
    computer = "This computer" if "system" in options.skip else platform.node()
    snapshot = {
        "label": options.label or computer, "demo": False, "platform": sys.platform,
        "folder": str(folder) if folder else "", "started": started, "finished": now(),
    }
    seal = write_case(options.out, snapshot, results)
    print()
    for result in results:
        print(f"  {BY_NAME[result.name].title:<20} {outcome(result)}")
    finish(options.out, seal)
    return OK


def what_happens(options: argparse.Namespace) -> str:
    lines = ["Evidence Kit will read these things from this computer:", ""]
    for section in SECTIONS:
        if section.name not in options.skip and (section.name != "files" or options.folder):
            lines.append(f"  - {section.collects}")
    if options.folder:
        lines.append(f"    Folder: {visible(options.folder)}")
    lines += [
        "",
        f"It never reads {', '.join(NEVER_COLLECTED[:-1])} or {NEVER_COLLECTED[-1]}.",
        f"It changes nothing and sends nothing. The snapshot is saved in {visible(options.out)}.",
        "Only use it on a computer you own or are allowed to examine.",
    ]
    return "\n".join(lines)


def confirmed() -> bool:
    try:
        return input("\nTake the snapshot? [y/N] ").strip().lower() in ("y", "yes")
    except EOFError:
        print()
        return False


def outcome(result: Result) -> str:
    if result.status == "ok":
        return f"{len(result.rows)} found"
    return f"{result.status}: {visible(result.note)}"


def finish(case: Path, seal: str) -> None:
    print(f"\nSeal: {seal}")
    print("Write the seal down somewhere that is not this computer. It is what proves the case later.")
    print(f'\nNext: python3 -m evidence_kit report "{visible(case)}"')


def run_verify(options: argparse.Namespace) -> int:
    check = verify_case(options.case, options.seal)
    print_check(check)
    return OK if check.intact else CHANGED


def print_check(check: Check) -> None:
    for problem in check.problems:
        print(f"{problem.kind.upper():<9} {visible(problem.path)}\n          {problem.detail}")
    if not check.intact:
        print("\nThis case is not the one that was sealed.")
        return
    print(f"All {len(check.files)} files match the manifest.\nSeal: {check.seal}")
    if check.compared_with_note:
        print("It is the seal you wrote down.")
    else:
        print("Compare it with the seal you wrote down, or pass that with --seal.")


def run_report(options: argparse.Namespace) -> int:
    check = verify_case(options.case, options.seal)
    snapshot, results = read_case(options.case, check)
    if not results:
        print_check(check)
        return CHANGED
    target = options.out or options.case / REPORT
    save_page(target, snapshot_page(snapshot, results, check))
    print(f"Report: {visible(target)}")
    if not check.intact:
        print("Warning: the case was changed after it was sealed. The report says where.")
        return CHANGED
    return OK


def save_page(target: Path, page: str) -> None:
    if target.is_symlink():
        raise CaseError(f"{target} is a link, so the report was not written there.")
    target.write_text(page, encoding="utf-8")


def run_compare(options: argparse.Namespace) -> int:
    checks = [verify_case(options.before), verify_case(options.after)]
    cases = [read_case(folder, check) for folder, check in zip((options.before, options.after), checks)]
    for folder, check, (_, results) in zip((options.before, options.after), checks, cases):
        if not results:
            raise CaseError(f"{folder} has no readable manifest, so it cannot be compared.")
        if not check.intact:
            print(f"Warning: {visible(folder)} was changed after it was sealed.\n")
    differences = compare_cases(cases[0][1], cases[1][1])
    for difference in differences:
        print_difference(difference)
    if options.html:
        save_page(options.html, comparison_page([snapshot for snapshot, _ in cases], checks, differences))
        print(f"Comparison: {visible(options.html)}")
    return OK if all(check.intact for check in checks) else CHANGED


def print_difference(difference: SectionDifference) -> None:
    title = difference.section.title
    if difference.not_compared:
        print(f"{title}: {difference.not_compared}\n")
        return
    if not difference.total:
        print(f"{title}: no change\n")
        return
    print(title)

    def name(row: dict) -> str:
        return " ".join(str(row.get(key, "")) for key in difference.section.identity)

    for row in difference.new:
        print(f"  new      {visible(name(row))}")
    for row in difference.gone:
        print(f"  gone     {visible(name(row))}")
    for _, row in difference.changed:
        print(f"  changed  {visible(name(row))}")
    print()


def run_demo(options: argparse.Namespace) -> int:
    seal = write_demo(options.out, options.later)
    print("Made a case from made-up data. Nothing was read from this computer.")
    finish(options.out, seal)
    return OK
