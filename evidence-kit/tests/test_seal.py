import json
import os
import tempfile
import unittest
from pathlib import Path

from evidence_kit.demo import write_demo
from evidence_kit.runner import Result
from evidence_kit.seal import (
    CaseError, canonical, next_link, read_case, sha256, verify_case, write_case,
)

ACCOUNTS = "artefacts/accounts.json"


class CaseTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.case = Path(temporary.name, "case")
        self.seal = write_demo(self.case)

    def problems(self, seal=None):
        return [(problem.kind, problem.path) for problem in verify_case(self.case, seal).problems]

    def edit_manifest(self, change):
        path = self.case / "manifest.json"
        manifest = json.loads(path.read_text())
        change(manifest)
        path.write_text(json.dumps(manifest))


class VerifyTest(CaseTest):
    def test_untouched_case(self):
        check = verify_case(self.case, self.seal)
        self.assertTrue(check.intact)
        self.assertTrue(check.compared_with_note)
        self.assertEqual(check.seal, self.seal)

    def test_seal_can_be_typed_in_groups_and_capitals(self):
        typed = " ".join(self.seal[start:start + 8] for start in range(0, 64, 8)).upper()
        self.assertEqual(self.problems(typed), [])

    def test_one_changed_letter(self):
        path = self.case / ACCOUNTS
        path.write_bytes(path.read_bytes().replace(b"ravi", b"ravj"))
        self.assertEqual(self.problems(), [("changed", ACCOUNTS)])

    def test_removed_file(self):
        (self.case / ACCOUNTS).unlink()
        self.assertEqual(self.problems(), [("removed", ACCOUNTS)])

    def test_added_files_anywhere(self):
        (self.case / "artefacts" / "extra.json").write_text("{}")
        (self.case / "deep").mkdir()
        (self.case / "deep" / "note.txt").write_text("hello")
        self.assertEqual(self.problems(), [("added", "artefacts/extra.json"), ("added", "deep/note.txt")])

    def test_renamed_file(self):
        (self.case / ACCOUNTS).rename(self.case / "artefacts" / "people.json")
        self.assertEqual(self.problems(), [("removed", ACCOUNTS), ("added", "artefacts/people.json")])

    def test_the_report_may_be_added_later(self):
        (self.case / "report.html").write_text("page")
        self.assertEqual(self.problems(), [])

    @unittest.skipIf(os.name == "nt", "Making links needs special rights on Windows")
    def test_file_replaced_by_a_link_to_the_same_bytes(self):
        path = self.case / ACCOUNTS
        elsewhere = self.case.parent / "copy.json"
        path.rename(elsewhere)
        path.symlink_to(elsewhere)
        self.assertEqual(self.problems(), [("changed", ACCOUNTS)])


class ManifestTest(CaseTest):
    def test_changed_file_with_its_new_hash_put_in_the_manifest(self):
        path = self.case / ACCOUNTS
        path.write_bytes(path.read_bytes().replace(b"ravi", b"ravj"))
        self.edit_manifest(lambda manifest: manifest["files"][0].update(sha256=sha256(path.read_bytes())))
        check = verify_case(self.case)
        self.assertEqual([problem.kind for problem in check.problems], ["manifest"])
        self.assertIn(ACCOUNTS, check.problems[0].detail)

    def test_file_and_its_entry_both_removed(self):
        (self.case / ACCOUNTS).unlink()
        self.edit_manifest(lambda manifest: manifest["files"].pop(0))
        self.assertEqual(self.problems(), [("manifest", "manifest.json")])

    def test_last_file_and_its_entry_both_removed(self):
        (self.case / "artefacts" / "usb.json").unlink()
        self.edit_manifest(lambda manifest: manifest["files"].pop())
        self.assertEqual(self.problems(), [("manifest", "manifest.json")])

    def test_changed_date(self):
        self.edit_manifest(lambda manifest: manifest.update(created="2020-01-01T00:00:00Z"))
        self.assertEqual(self.problems(), [("manifest", "manifest.json")])

    def test_a_case_sealed_again_is_only_caught_by_the_noted_seal(self):
        """This is the limit of any seal, and the reason to write it down somewhere else."""
        path = self.case / ACCOUNTS
        path.write_bytes(path.read_bytes().replace(b"ravi", b"ravj"))

        def seal_again(manifest):
            link = sha256(canonical({key: manifest[key] for key in ("format", "tool", "created")}))
            for entry in manifest["files"]:
                data = (self.case / entry["path"]).read_bytes()
                entry.update(bytes=len(data), sha256=sha256(data))
                link = next_link(link, {key: entry[key] for key in ("path", "bytes", "sha256")})
                entry["link"] = link
            manifest["seal"] = link

        self.edit_manifest(seal_again)
        self.assertEqual(self.problems(), [])
        self.assertEqual(self.problems(self.seal), [("seal", "manifest.json")])

    def test_missing_or_damaged_manifest(self):
        path = self.case / "manifest.json"
        for content in ("not json", "[]", "{}", '{"format":1}', "[" * 100_000):
            path.write_text(content)
            self.assertEqual(self.problems(), [("manifest", "manifest.json")], content[:20])
        path.unlink()
        self.assertEqual(self.problems(), [("removed", "manifest.json")])

    def test_a_manifest_cannot_point_outside_the_case(self):
        for path in ("../secret.json", "/etc/passwd", "artefacts/../../secret.json"):
            self.edit_manifest(lambda manifest: manifest["files"][0].update(path=path))
            check = verify_case(self.case)
            self.assertEqual([problem.kind for problem in check.problems], ["manifest"])
            self.assertEqual(check.files, [])


class WriteTest(CaseTest):
    def test_the_same_data_gives_the_same_seal(self):
        self.assertEqual(write_demo(self.case.parent / "again"), self.seal)
        self.assertNotEqual(write_demo(self.case.parent / "later", later=True), self.seal)

    def test_canonical_json(self):
        self.assertEqual(canonical({"b": 1, "a": "é"}), b'{"a":"\\u00e9","b":1}\n')
        with self.assertRaises(ValueError):
            canonical(float("nan"))

    def test_a_folder_in_use_is_never_overwritten(self):
        with self.assertRaises(CaseError):
            write_demo(self.case)
        self.assertEqual(self.problems(self.seal), [])

    @unittest.skipIf(os.name == "nt", "Windows has no such permission bits")
    def test_only_the_owner_can_read_a_case(self):
        self.assertEqual(self.case.stat().st_mode & 0o777, 0o700)
        self.assertEqual((self.case / ACCOUNTS).stat().st_mode & 0o777, 0o600)

    def test_file_names_that_are_not_valid_text_survive(self):
        case = self.case.parent / "odd"
        rows = [{"path": "caf\udce9.txt"}]
        write_case(case, {"finished": "2026-12-21T09:00:00Z"}, [Result("files", "ok", rows)])
        _, results = read_case(case, verify_case(case))
        self.assertEqual(results["files"].rows, rows)


if __name__ == "__main__":
    unittest.main()
