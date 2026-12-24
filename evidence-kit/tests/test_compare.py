import unittest

from evidence_kit.compare import compare_section
from evidence_kit.observations import observe
from evidence_kit.runner import Result
from evidence_kit.sections import BY_NAME


def compare(name, before, after):
    return compare_section(BY_NAME[name], Result(name, "ok", before), Result(name, "ok", after))


def app(name, version):
    return {"name": name, "version": version, "source": "dpkg"}


class CompareTest(unittest.TestCase):
    def test_new_gone_and_changed(self):
        found = compare("apps", [app("bash", "1"), app("vlc", "3"), app("git", "2")],
                        [app("git", "2"), app("bash", "2"), app("rsync", "3")])
        self.assertEqual(found.new, [app("rsync", "3")])
        self.assertEqual(found.gone, [app("vlc", "3")])
        self.assertEqual(found.changed, [(app("bash", "1"), app("bash", "2"))])

    def test_the_order_of_rows_does_not_matter(self):
        rows = [app("bash", "1"), app("git", "2")]
        self.assertEqual(compare("apps", rows, rows[::-1]).total, 0)

    def test_a_second_version_next_to_the_first_is_new_not_changed(self):
        found = compare("apps", [app("node", "18")], [app("node", "20"), app("node", "18")])
        self.assertEqual((found.new, found.changed), ([app("node", "20")], []))

    def test_restarted_or_repeated_programs_are_not_news(self):
        row = {"name": "firefox", "user": "asha", "path": "/usr/bin/firefox", "pid": 10, "started": "a", "parent": 1}
        self.assertEqual(compare("processes", [row], [{**row, "pid": 11}, {**row, "pid": 12}]).total, 0)

    def test_a_section_that_was_not_collected_is_not_reported_as_empty(self):
        full, late = Result("apps", "ok", [app("bash", "1")]), Result("apps", "timeout")
        found = compare_section(BY_NAME["apps"], full, late)
        self.assertEqual((found.total, found.not_compared), (0, "Not collected in the second snapshot."))
        self.assertIn("first or the second", compare_section(BY_NAME["apps"], None, late).not_compared)


class ObservationTest(unittest.TestCase):
    def observe(self, name, *rows):
        return [item.text for item in observe({name: Result(name, "ok", list(rows))})]

    def test_only_ports_other_devices_can_reach(self):
        def port(address):
            return {"address": address, "port": 80, "process": "web"}

        self.assertEqual(self.observe("ports", port("127.0.0.1"), port("::1"), port("127.0.0.53")), [])
        self.assertEqual(len(self.observe("ports", port("0.0.0.0"), port("::"))), 1)
        self.assertEqual(len(self.observe("ports", port("192.0.2.14"))), 1)

    def test_programs_in_temporary_folders(self):
        paths = ("/tmp/x", "/private/tmp/x", "/home/asha/Downloads/x", r"C:\Users\Asha\AppData\Local\Temp\x.exe")
        self.assertEqual(len(self.observe("processes", *({"path": path} for path in paths))), 4)
        self.assertEqual(self.observe("processes", {"path": "/usr/bin/tmp"}, {"path": ""}), [])

    def test_full_disks_count_once_when_they_share_their_space(self):
        full = {"size": 100, "free": 5}
        found = self.observe("disks", {**full, "mount": "/"}, {**full, "mount": "/data"}, {"mount": "/x", "size": 100, "free": 50})
        self.assertEqual(found, ["The disk at / is 95% full."])


if __name__ == "__main__":
    unittest.main()
