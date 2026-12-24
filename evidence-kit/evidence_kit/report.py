"""Turn a case into one HTML file that needs nothing else and never goes online.

A case can hold hostile text, for example a file named like a script tag. Every value passes through
`show`, and the page's own security policy only allows the exact script and styles written here.
"""

from __future__ import annotations

import base64
import hashlib
import html
import re
from pathlib import Path
from typing import Dict, List, Optional, Sequence

from . import __version__
from .compare import SectionDifference, changed_columns
from .observations import observe
from .runner import Result, Row
from .seal import Check
from .sections import SECTIONS, Column, Section
from .text import readable_bytes, readable_time, visible

ASSETS = Path(__file__).parent / "assets"
STATUS_WORDS = {
    "failed": "Failed", "timeout": "Timed out", "unsupported": "Not supported", "skipped": "Left out",
    "unreadable": "Unreadable",
}
SEALED_FILES = Section(
    "sealed-files", "Sealed files", "", ("path",),
    (Column("path", "File", "path"), Column("bytes", "Size", "bytes"), Column("sha256", "SHA-256", "path")),
)
WAVE = (
    '<svg class="wave" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true">'
    '<path d="M0 60V28c180 34 340 34 520 8s360-34 540-6 260 20 380-6v36z" fill="#fff"/>'
    '<path d="M0 28c180 34 340 34 520 8s360-34 540-6 260 20 380-6" fill="none" stroke="#17171c" '
    'stroke-width="1.500" vector-effect="non-scaling-stroke"/></svg>'
)


def show(value: object) -> str:
    """The only way a value from a case gets into the page."""
    return html.escape(visible(value), quote=True)


def snapshot_page(snapshot: dict, results: Dict[str, Result], check: Check) -> str:
    label = snapshot.get("label") or "Unnamed computer"
    changed_files = {problem.path for problem in check.problems}
    boxes, contents = [], []
    for section in SECTIONS:
        result = results.get(section.name)
        if result is None:
            continue
        alert = ""
        if f"artefacts/{section.name}.json" in changed_files:
            alert = "This file was changed after it was sealed. Do not rely on what it says."
        contents.append((section, STATUS_WORDS.get(result.status, len(result.rows))))
        boxes.append(result_box(section, result, alert))
    contents.append((SEALED_FILES, len(check.files)))
    boxes.append(result_box(SEALED_FILES, Result("sealed-files", "ok", check.files), ""))

    sample = '<p class="sample">Made-up sample data, not a real computer</p>' if snapshot.get("demo") else ""
    cover = (
        f"<h1>Snapshot of {show(label)}</h1>"
        f"<p>Taken on {time_tag(snapshot.get('finished'))}. The computer was only read, never changed, "
        f"and nothing was sent anywhere.</p>{sample}"
    )
    return page(
        title=f"Snapshot of {label}", cover=cover, broken=not check.intact,
        opening=seal_panel(check) + observation_panel(results),
        contents=contents, boxes=boxes, search_label="Search this snapshot",
    )


def comparison_page(snapshots: List[dict], checks: List[Check], differences: List[SectionDifference]) -> str:
    labels = [snapshot.get("label") or "Unnamed computer" for snapshot in snapshots]
    times = [time_tag(snapshot.get("finished")) for snapshot in snapshots]
    if labels[0] == labels[1]:
        title = f"What changed on {labels[0]}"
        text = f"Between {times[0]} and {times[1]}."
    else:
        title = f"{labels[0]} and {labels[1]} compared"
        text = f"Two different computers, read on {times[0]} and {times[1]}."
    sample = (
        '<p class="sample">Made-up sample data, not a real computer</p>'
        if any(snapshot.get("demo") for snapshot in snapshots) else ""
    )
    interesting = [difference for difference in differences if difference.total or difference.not_compared]
    same = [difference.section.title for difference in differences if difference not in interesting]
    after = f'<p class="unchanged soft">No change in: {show(", ".join(same))}.</p>' if same else ""
    if not any(difference.total for difference in differences):
        after = '<p class="unchanged">Nothing that was compared has changed.</p>' + after
    return page(
        title=title, cover=f"<h1>{show(title)}</h1><p>{text}</p>{sample}",
        broken=not all(check.intact for check in checks), opening=both_seals_panel(checks, times),
        contents=[(item.section, "Not compared" if item.not_compared else item.total) for item in interesting],
        boxes=[difference_box(difference) for difference in interesting], after=after,
        search_label="Search the changes",
    )


def page(
    title: str, cover: str, broken: bool, opening: str, contents: List[tuple], boxes: List[str],
    search_label: str, after: str = "",
) -> str:
    # The shared font comes from the internet. A report must not go online, so it uses the reader's own fonts
    # unless Bricolage Grotesque is installed.
    brand = re.sub(r'@import url\("[^"]*"\);\n?', "", asset("brand.css"))
    style, script = brand + asset("report.css"), asset("report.js")
    policy = (
        f"default-src 'none'; style-src '{fingerprint(style)}'; script-src '{fingerprint(script)}'; "
        "base-uri 'none'; form-action 'none'"
    )
    folder = asset("folder.svg")
    if broken:
        folder = folder.replace('class="folder"', 'class="folder broken"', 1)
    links = "".join(
        f'<li><a href="#{section.name}">{show(section.title)}<span>{show(count)}</span></a></li>'
        for section, count in contents
    )
    return f"""<!doctype html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>{show(title)}</title>
<style>{style}</style>
</head>
<body>
<a class="btn skip" href="#main">Skip to the content</a>
<header class="hero">
<div class="wrap">
<div class="bar"><span class="logo">{asset("logo.svg")}Evidence Kit</span>
<div class="end"><a href="#contents">Contents</a><button class="pill needs-js" id="print" type="button">Print</button></div></div>
<div class="cover"><div>{cover}</div>{folder}</div>
</div>
{WAVE}
</header>
<main class="wrap" id="main">
<div class="opening">{opening}</div>
<div class="body">
<nav class="contents" id="contents" aria-labelledby="contents-title"><h2 id="contents-title">Contents</h2><ul>{links}</ul></nav>
<div>
<div class="search needs-js" role="search"><label for="search">{show(search_label)}</label>
<input id="search" type="search" autocomplete="off" spellcheck="false">
<output id="search-status" for="search"></output></div>
{"".join(boxes)}{after}
</div>
</div>
</main>
<footer class="wrap"><p class="soft">Made by Evidence Kit {__version__}. This page is one file and never goes online.
It is made from the case folder and is not sealed itself, so check the folder with the verify command.</p></footer>
<script type="module">{script}</script>
</body>
</html>
"""


def seal_panel(check: Check) -> str:
    if check.problems:
        problems = "".join(
            f"<li><b>{show(problem.kind.capitalize())}</b> <code>{show(problem.path)}</code>"
            f"<p>{show(problem.detail)}</p></li>"
            for problem in check.problems
        )
        return (
            '<section class="card panel seal broken"><h2>The seal is broken</h2>'
            f"<p>This case is not the one that was sealed.</p><ul class=\"problems\">{problems}</ul></section>"
        )
    if check.compared_with_note:
        text = f"All {len(check.files)} files match, and this is the seal you wrote down."
    else:
        text = (
            f"All {len(check.files)} files match the manifest. This only proves something if the value below "
            "is the one you wrote down when the case was made."
        )
    return (
        f'<section class="card panel seal"><h2>The seal is intact</h2><p>{text}</p>{seal_value(check.seal)}'
        f'<button class="btn needs-js" type="button" data-copy="{show(check.seal)}">Copy the seal</button>'
        '<span class="copied" role="status"></span></section>'
    )


def seal_value(seal: str) -> str:
    # Groups of eight are easier to compare by eye and to write down.
    groups = "".join(f"<span>{show(seal[start:start + 8])}</span> " for start in range(0, len(seal), 8))
    return f'<div class="value">{groups}</div>'


def both_seals_panel(checks: List[Check], times: List[str]) -> str:
    panels = []
    for name, check, moment in zip(("First snapshot", "Second snapshot"), checks, times):
        if check.intact:
            state, text = "", f"{moment}. The seal is intact."
        else:
            files = ", ".join(sorted({problem.path for problem in check.problems}))
            state, text = " broken", f"{moment}. The seal is broken: <code>{show(files)}</code>"
        panels.append(f'<section class="card panel seal{state}"><h2>{name}</h2><p>{text}</p>{seal_value(check.seal)}</section>')
    return "".join(panels)


def observation_panel(results: Dict[str, Result]) -> str:
    items = "".join(
        f'<li><a href="#{item.section}">{show(item.text)}</a></li>' for item in observe(results)
    )
    unfinished = [
        section.title for section in SECTIONS
        if section.name in results and results[section.name].status not in ("ok", "skipped")
    ]
    if unfinished:
        items += f"<li>No answer for: {show(', '.join(unfinished))}.</li>"
    if not items:
        return (
            '<section class="card panel look"><h2>Worth a second look</h2>'
            "<p>Nothing stood out. That is not proof that all is well.</p></section>"
        )
    return (
        '<section class="card panel look"><h2>Worth a second look</h2>'
        f'<p class="soft">Plain facts, not a verdict. Most have a harmless reason.</p><ul>{items}</ul></section>'
    )


def result_box(section: Section, result: Result, alert: str) -> str:
    alert = f'<p class="note alert">{show(alert)}</p>' if alert else ""
    note = f'<p class="note soft">{show(result.note)}</p>' if result.note else ""
    if result.status != "ok":
        word = STATUS_WORDS.get(result.status, "Unknown")
        return box(section, f'<span class="tag missing">{word}</span>', alert + note)
    if not result.rows:
        return box(section, "0", alert + note + '<p class="note">Nothing was found.</p>')
    rows = "".join(f"<tr>{plain_cells(section, row)}</tr>" for row in result.rows)
    return box(section, str(len(result.rows)), alert + note + table(section.title, section.columns, rows))


def difference_box(difference: SectionDifference) -> str:
    section = difference.section
    if difference.not_compared:
        return box(
            section, '<span class="tag missing">Not compared</span>',
            f'<p class="note soft">{show(difference.not_compared)}</p>',
        )
    rows = [f"<tr>{change_cell('New')}{plain_cells(section, row)}</tr>" for row in difference.new]
    rows += [f"<tr>{change_cell('Gone')}{plain_cells(section, row)}</tr>" for row in difference.gone]
    rows += [
        f"<tr>{change_cell('Changed')}{changed_cells(section, before, after)}</tr>"
        for before, after in difference.changed
    ]
    counts = [
        f"{len(found)} {word}" for word, found in
        (("new", difference.new), ("gone", difference.gone), ("changed", difference.changed)) if found
    ]
    columns = (Column("change", "Change"), *section.columns)
    return box(section, ", ".join(counts), table(section.title, columns, "".join(rows)))


def box(section: Section, count: str, content: str) -> str:
    return (
        f'<details class="card sec" id="{section.name}" open><summary><h3>{show(section.title)}</h3>'
        f'<span class="count">{count}</span></summary>{content}</details>'
    )


def table(name: str, columns: Sequence[Column], rows: str) -> str:
    # The roles keep it a table for screen readers when the phone layout turns the rows into blocks.
    heads = "".join(f'<th scope="col" role="columnheader">{show(column.label)}</th>' for column in columns)
    rows = rows.replace("<tr>", '<tr role="row">')
    width = "narrow" if len(columns) < 3 else "medium" if len(columns) < 6 else "wide"
    return (
        f'<table class="{width}" role="table" aria-label="{show(name)}"><thead role="rowgroup"><tr role="row">{heads}</tr>'
        f'</thead><tbody role="rowgroup">{rows}</tbody></table>'
    )


def plain_cells(section: Section, row: Row) -> str:
    return "".join(
        cell(column, format_value(column, row.get(column.key)), heading=index == 0)
        for index, column in enumerate(section.columns)
    )


def changed_cells(section: Section, before: Row, after: Row) -> str:
    different = changed_columns(section, before, after)
    cells = []
    for index, column in enumerate(section.columns):
        value = format_value(column, after.get(column.key))
        if column.key in different:
            old = format_value(column, before.get(column.key)) or "not known"
            value = (
                f'<del><span class="visually-hidden">Was </span>{old}</del>'
                f'<ins><span class="visually-hidden">Now </span>{value or "not known"}</ins>'
            )
        cells.append(cell(column, value, heading=index == 0))
    return "".join(cells)


def change_cell(word: str) -> str:
    return (
        f'<td role="cell" data-label="Change"><span class="cell"><span class="tag {word.lower()}">{word}</span></span></td>'
    )


def cell(column: Column, value: str, heading: bool) -> str:
    kinds = {"path": "path", "bytes": "num", "time": "num"}
    classes = " ".join(filter(None, (kinds.get(column.kind), "" if value else "empty")))
    attributes = f' class="{classes}"' if classes else ""
    content = f'<span class="cell">{value}</span>' if value else '<span class="cell none">not known</span>'
    tag, role = ('th scope="row"', "rowheader") if heading else ("td", "cell")
    return f'<{tag} role="{role}" data-label="{show(column.label)}"{attributes}>{content}</{tag[:2]}>'


def format_value(column: Column, value: object) -> str:
    """Escaped text, ready for the page. Empty when the value is not known."""
    if value in (None, ""):
        return ""
    if column.kind == "bytes":
        return show(readable_bytes(value))
    if column.kind == "path":
        # Lets a long path wrap after a slash instead of in the middle of a name.
        return show(value).replace("/", "/<wbr>")
    # Times also turn up among plain details, such as when the computer was started.
    return show(readable_time(str(value)))


def time_tag(value: Optional[str]) -> str:
    return f'<time datetime="{show(value)}">{show(readable_time(str(value)))}</time>' if value else "an unknown date"


def asset(name: str) -> str:
    return (ASSETS / name).read_text("utf-8")


def fingerprint(content: str) -> str:
    return "sha256-" + base64.b64encode(hashlib.sha256(content.encode()).digest()).decode("ascii")
