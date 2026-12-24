import re
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path

from evidence_kit.compare import compare_cases
from evidence_kit.demo import write_demo
from evidence_kit.report import comparison_page, fingerprint, snapshot_page
from evidence_kit.runner import Result
from evidence_kit.seal import read_case, verify_case, write_case
from evidence_kit.sections import SECTIONS
from evidence_kit.text import readable_bytes, visible

ATTACK = "\"><script>alert(1)</script><img src=x onerror='alert(2)'>"


class Page(HTMLParser):
    """Collects what a browser would see."""

    def __init__(self, content):
        super().__init__()
        self.tags, self.text = [], []
        self.feed(content)

    def handle_starttag(self, tag, attributes):
        self.tags.append((tag, dict(attributes)))

    def handle_data(self, data):
        self.text.append(data)


class ReportTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)

    def page(self, case, seal=None):
        check = verify_case(case, seal)
        return snapshot_page(*read_case(case, check), check)

    def hostile_case(self, name):
        case = self.folder / name
        results = [
            Result(section.name, "ok", [{column.key: ATTACK + name for column in section.columns}], note=ATTACK)
            for section in SECTIONS
        ]
        write_case(case, {"label": ATTACK, "finished": ATTACK}, results)
        return case

    def assert_harmless(self, content):
        page = Page(content)
        self.assertEqual([tag for tag, _ in page.tags].count("script"), 1)
        self.assertNotIn("img", [tag for tag, _ in page.tags])
        handlers = [name for _, attributes in page.tags for name in attributes if name.startswith("on")]
        self.assertEqual(handlers, [])

    def test_hostile_values_stay_text(self):
        first, second = self.hostile_case("one"), self.hostile_case("two")
        content = self.page(first)
        self.assert_harmless(content)
        self.assertIn(ATTACK, "".join(Page(content).text))

        checks = [verify_case(first), verify_case(second)]
        cases = [read_case(case, check) for case, check in zip((first, second), checks)]
        differences = compare_cases(cases[0][1], cases[1][1])
        self.assert_harmless(comparison_page([snapshot for snapshot, _ in cases], checks, differences))

    def test_page_needs_nothing_else_and_allows_only_its_own_code(self):
        case = self.folder / "case"
        write_demo(case)
        content = self.page(case)
        self.assertNotIn("@import", content)
        links = [value for _, attributes in Page(content).tags for name, value in attributes.items() if name in ("src", "href")]
        self.assertTrue(links and all(link.startswith("#") for link in links))
        policy = next(a["content"] for tag, a in Page(content).tags if tag == "meta" and "http-equiv" in a)
        self.assertIn("default-src 'none'", policy)
        for tag in ("style", "script"):
            inline = re.search(rf"<{tag}[^>]*>(.*?)</{tag}>", content, re.S).group(1)
            self.assertIn(fingerprint(inline), policy)

    def test_tricks_with_text_direction_are_spelled_out(self):
        self.assertEqual(visible("report\u202efdp.exe\x1b[2J"), "report[U+202E]fdp.exe[U+001B][2J")
        self.assertEqual(visible("నోట్స్.txt"), "నోట్స్.txt")
        case = self.folder / "case"
        write_demo(case, later=True)
        self.assertNotIn("\u202e", self.page(case))

    def test_sections_without_an_answer_say_so(self):
        case = self.folder / "case"
        write_demo(case)
        text = " ".join(Page(self.page(case)).text)
        self.assertIn("Timed out", text)
        self.assertIn("Stopped after 20 seconds", text)

    def test_a_changed_file_is_marked_where_it_is_shown(self):
        case = self.folder / "case"
        write_demo(case)
        accounts = case / "artefacts" / "accounts.json"
        accounts.write_bytes(accounts.read_bytes().replace(b"ravi", b"ravj"))
        (case / "artefacts" / "apps.json").write_text('{"rows": 5}')
        text = " ".join(Page(self.page(case)).text)
        self.assertIn("The seal is broken", text)
        self.assertIn("Do not rely on what it says", text)
        self.assertIn("missing or damaged", text)

    def test_wrong_types_in_a_changed_file_do_not_break_the_page(self):
        case = self.folder / "case"
        rows = [{"mount": {"a": [1]}, "size": "big", "free": None}, "not a row", {"mount": 3, "size": True, "free": -1}]
        write_case(case, {"finished": "not a date", "label": ["x"]}, [Result("disks", "ok", rows, milliseconds="x")])
        self.assertIn("big", self.page(case))

    def test_sizes(self):
        self.assertEqual([readable_bytes(size) for size in (0, 999, 1500, 502_000_000_000)],
                         ["0 bytes", "999 bytes", "1.5 KB", "502 GB"])


if __name__ == "__main__":
    unittest.main()
