import os
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

from evidence_kit.collectors import for_this_computer, shared
from evidence_kit.runner import CollectorFailed, Context, NotSupported, run_all, run_one


def answer(context):
    context.note = "A note."
    return [{"name": "asha"}]


class RunnerTest(unittest.TestCase):
    def test_bad_collectors_are_recorded_and_the_rest_still_answer(self):
        def broken(context):
            raise KeyError("missing")

        def refused(context):
            raise CollectorFailed("It said no.")

        def absent(context):
            raise NotSupported("Not here.")

        results = run_all({"broken": broken, "refused": refused, "absent": absent, "good": answer})
        self.assertEqual([result.status for result in results], ["failed", "failed", "unsupported", "ok"])
        self.assertIn("KeyError", results[0].note)
        self.assertEqual(results[1].note, "It said no.")
        self.assertEqual((results[3].rows, results[3].note), ([{"name": "asha"}], "A note."))

    def test_a_stuck_collector_times_out_and_frees_its_worker(self):
        release = threading.Event()
        self.addCleanup(release.set)
        results = run_all({"stuck": lambda context: release.wait(30) or [], "good": answer}, timeout=0.3, workers=1)
        self.assertEqual([result.status for result in results], ["timeout", "ok"])
        self.assertEqual(results[0].rows, [])

    def test_a_late_answer_is_thrown_away(self):
        release = threading.Event()

        def late(context):
            release.wait(5)
            return [{"name": "late"}]

        result = run_one("late", late, timeout=0.1)
        release.set()
        time.sleep(0.1)
        self.assertEqual((result.status, result.rows), ("timeout", []))

    def test_a_slow_command_is_stopped_at_the_deadline(self):
        started = time.monotonic()
        result = run_one(
            "slow", lambda context: context.run(sys.executable, "-c", "import time; time.sleep(20)"), timeout=0.5,
        )
        self.assertEqual(result.status, "timeout")
        self.assertLess(time.monotonic() - started, 5)

    def test_collectors_really_run_at_the_same_time(self):
        meeting = threading.Barrier(3, timeout=5)
        results = run_all({name: lambda context: [{"at": meeting.wait()}] for name in "abc"}, workers=3)
        self.assertEqual([result.status for result in results], ["ok"] * 3)

    def test_command_problems_become_clear_messages(self):
        missing = run_one("missing", lambda context: context.run("no-such-command-here"), 5)
        self.assertEqual(missing.status, "unsupported")
        failing = run_one("failing", lambda context: context.run(sys.executable, "-c", "raise SystemExit(3)"), 5)
        self.assertEqual((failing.status, failing.note.endswith("code 3.")), ("failed", True))

    @unittest.skipIf(os.name == "nt", "Windows commands are started by their full path instead")
    def test_a_fake_command_in_the_users_path_is_not_run(self):
        with tempfile.TemporaryDirectory() as folder:
            fake = Path(folder, "evidence-kit-fake")
            fake.write_text("#!/bin/sh\necho fake\n")
            fake.chmod(0o755)
            before = os.environ["PATH"]
            os.environ["PATH"] = folder + os.pathsep + before
            try:
                result = run_one("fake", lambda context: context.run("evidence-kit-fake"), 5)
            finally:
                os.environ["PATH"] = before
        self.assertEqual(result.status, "unsupported")

    def test_left_out_sections_are_never_run(self):
        result = run_one("usb", for_this_computer(skip=("usb",))["usb"], 5)
        self.assertEqual(result.status, "skipped")


class RecentFilesTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.folder = Path(temporary.name)

    def collect(self, seconds=5):
        return shared.recent_files(Context(time.monotonic() + seconds, self.folder))

    def test_newest_first_with_metadata_and_no_contents(self):
        (self.folder / "notes").mkdir()
        for name, changed in (("old.txt", 1_000_000_000), ("notes/new.txt", 1_700_000_000)):
            path = self.folder / name
            path.write_text("private words")
            os.utime(path, (changed, changed))
        rows = self.collect()
        self.assertEqual([Path(row["path"]).name for row in rows], ["new.txt", "old.txt"])
        self.assertEqual(rows[0], {
            "path": os.path.join("notes", "new.txt"), "size": 13, "modified": "2023-11-14T22:13:20Z",
        })

    @unittest.skipIf(os.name == "nt", "Making links needs special rights on Windows")
    def test_links_are_not_followed(self):
        (self.folder / "loop").symlink_to(self.folder)
        self.assertEqual(self.collect(), [])

    def test_gives_up_when_time_is_over(self):
        (self.folder / "one.txt").touch()
        with self.assertRaises(CollectorFailed):
            self.collect(seconds=-1)

    def test_no_folder_means_nothing_is_read(self):
        self.assertEqual(run_one("files", shared.recent_files, 5).status, "skipped")


if __name__ == "__main__":
    unittest.main()
