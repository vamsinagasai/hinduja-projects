import contextlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from evidence_kit import cli
from evidence_kit.sections import SECTIONS


class CliTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)
        self.case = self.folder / "case"

    def run_cli(self, *arguments, answer=None):
        output = io.StringIO()
        reply = mock.Mock(side_effect=EOFError if answer is None else [answer])
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output), mock.patch("builtins.input", reply):
            code = cli.main([str(argument) for argument in arguments])
        return code, output.getvalue()

    def collect(self, *extra, answer=None):
        """Fake collectors, so no test ever stores details of the computer it runs on."""
        def fake(context):
            return [{"name": "sample"}]

        collectors = {section.name: fake for section in SECTIONS}
        with mock.patch.object(cli, "for_this_computer", return_value=collectors) as chosen, \
                mock.patch.object(cli.platform, "node", return_value="asha-laptop"):
            code, output = self.run_cli("collect", "--out", self.case, *extra, answer=answer)
        return code, output, chosen

    def test_nothing_happens_without_a_yes(self):
        for answer in (None, "", "n", "maybe"):
            code, output, chosen = self.collect(answer=answer)
            self.assertEqual(code, cli.UNUSABLE)
            self.assertIn("Nothing was collected", output)
            chosen.assert_not_called()
            self.assertFalse(self.case.exists())

    def test_the_question_lists_what_will_be_read(self):
        _, output, _ = self.collect("--skip", "usb")
        self.assertIn("Names of the local accounts", output)
        self.assertNotIn("USB", output)
        self.assertNotIn("newest files", output)
        self.assertIn("never reads file contents, passwords", output)

    def test_collect_then_verify(self):
        code, output, _ = self.collect(answer="y")
        self.assertEqual(code, cli.OK)
        seal = output.split("Seal: ")[1].split()[0]
        self.assertEqual(self.run_cli("verify", self.case, "--seal", seal)[0], cli.OK)
        self.assertEqual(self.run_cli("verify", self.case, "--seal", "0" * 64)[0], cli.CHANGED)

    def test_leaving_out_the_computer_also_hides_its_name(self):
        self.collect("--yes", "--skip", "system")
        self.assertNotIn("asha-laptop", (self.case / "artefacts" / "snapshot.json").read_text())

    def test_verify_names_the_changed_file_and_fails(self):
        self.run_cli("demo", "--out", self.case)
        (self.case / "artefacts" / "usb.json").write_text("{}")
        code, output = self.run_cli("verify", self.case)
        self.assertEqual(code, cli.CHANGED)
        self.assertRegex(output, r"CHANGED\s+artefacts/usb\.json")

    def test_report_is_written_even_for_a_changed_case_but_the_exit_code_warns(self):
        self.run_cli("demo", "--out", self.case)
        self.assertEqual(self.run_cli("report", self.case)[0], cli.OK)
        self.assertEqual(self.run_cli("verify", self.case)[0], cli.OK)
        (self.case / "artefacts" / "usb.json").unlink()
        self.assertEqual(self.run_cli("report", self.case)[0], cli.CHANGED)
        self.assertIn("The seal is broken", (self.case / "report.html").read_text("utf-8"))

    def test_compare(self):
        later, page = self.folder / "later", self.folder / "changes.html"
        self.run_cli("demo", "--out", self.case)
        self.run_cli("demo", "--later", "--out", later)
        code, output = self.run_cli("compare", self.case, later, "--html", page)
        self.assertEqual(code, cli.OK)
        self.assertRegex(output, r"new\s+support2")
        self.assertRegex(output, r"gone\s+vlc")
        self.assertRegex(output, r"changed\s+firefox")
        self.assertIn("Disks: Not collected in the first snapshot.", output)
        self.assertNotIn("\u202e", output)
        self.assertIn("What changed on asha-laptop", page.read_text("utf-8"))

    def test_unusable_input_gives_a_message_not_a_traceback(self):
        self.run_cli("demo", "--out", self.case)
        for arguments in (("verify", "nowhere"), ("demo", "--out", self.case), ("compare", self.folder, self.case)):
            code, output = self.run_cli(*arguments)
            self.assertEqual(code, cli.UNUSABLE)
            self.assertIn("evidence-kit:", output)


if __name__ == "__main__":
    unittest.main()
