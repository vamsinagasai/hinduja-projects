import json
import plistlib
import tempfile
import unittest
from pathlib import Path

from evidence_kit.collectors import for_this_computer, linux, macos, shared, windows
from evidence_kit.sections import SECTIONS
from tests.fixtures import linux as linux_output
from tests.fixtures import macos as macos_output
from tests.fixtures import windows as windows_output


def values(rows, key):
    return [row[key] for row in rows]


class MacosTest(unittest.TestCase):
    def test_version(self):
        self.assertEqual(values(macos.parse_sw_vers(macos_output.SW_VERS), "value"), ["macOS", "15.1", "24B00"])

    def test_service_accounts_are_left_out(self):
        self.assertEqual(values(macos.parse_accounts(macos_output.DSCL), "name"), ["asha", "daemon", "ravi", "root"])

    def test_processes_use_the_real_path_and_skip_broken_lines(self):
        paths = {501: "/Applications/Recipe Box.app/Contents/MacOS/Recipe Box Helper"}
        rows = shared.parse_ps(macos_output.PS, lambda pid: paths.get(pid, ""))
        self.assertEqual(rows[0], {
            "pid": 1, "parent": 0, "user": "root", "started": "2026-12-21T07:42:06Z", "name": "launchd", "path": "",
        })
        self.assertEqual(rows[1]["name"], "Recipe Box Helper")
        self.assertEqual(len(rows), 2)

    def test_ports(self):
        rows = macos.parse_lsof(macos_output.LSOF)
        self.assertEqual(rows, [
            {"address": "127.0.0.1", "port": 3000, "process": "Recipe Box", "pid": 410},
            {"address": "::1", "port": 3000, "process": "Recipe Box", "pid": 410},
            {"address": "*", "port": 7070, "process": "notes-sync", "pid": 522},
        ])

    def test_disks_with_spaces_in_their_name(self):
        rows = shared.parse_df(macos_output.DF)
        self.assertEqual(values(rows, "mount"), ["/", "/dev", "/Volumes/ASHA BACKUP"])
        self.assertEqual(rows[2]["free"], 52_500_000 * 1024)
        self.assertEqual(macos.parse_mount_types(macos_output.MOUNT)["/Volumes/ASHA BACKUP"], "exfat")

    def test_network(self):
        rows = macos.parse_ifconfig(macos_output.IFCONFIG)
        self.assertEqual(values(rows, "state"), ["up", "up", "down"])
        self.assertEqual(rows[0]["addresses"], "127.0.0.1, ::1, fe80::1")
        self.assertEqual(rows[1]["mac"], "02:00:5e:10:00:02")

    def test_usb_in_old_and_new_format_without_serial_numbers(self):
        old = macos.parse_usb(macos_output.USB_BEFORE_26)
        new = macos.parse_usb(macos_output.USB_FROM_26)
        self.assertEqual(values(old, "device_id"), ["1209:0009", "1209:0001"])
        self.assertEqual(new, [{"name": "USB storage stick", "maker": "Sample Devices", "device_id": "1209:0003"}])
        self.assertNotIn("SECRET", json.dumps(old + new))

    def test_launch_items_keep_the_program_and_drop_its_arguments(self):
        with tempfile.TemporaryDirectory() as folder:
            item = {"Label": "com.example.sync", "ProgramArguments": ["/usr/local/bin/sync", "--token=SECRET"]}
            Path(folder, "sync.plist").write_bytes(plistlib.dumps(item))
            Path(folder, "damaged.plist").write_text("<plist><dict><key>", "utf-8")
            rows = macos.read_launch_items([Path(folder), Path(folder, "missing")])
        self.assertEqual(rows, [
            {"name": "damaged", "program": "", "source": folder},
            {"name": "com.example.sync", "program": "/usr/local/bin/sync", "source": folder},
        ])

    def test_apps(self):
        with tempfile.TemporaryDirectory() as folder:
            contents = Path(folder, "Recipe Box.app", "Contents")
            contents.mkdir(parents=True)
            contents.joinpath("Info.plist").write_bytes(plistlib.dumps({"CFBundleShortVersionString": "2.1"}))
            rows = macos.read_apps([Path(folder)])
        self.assertEqual(rows, [{"name": "Recipe Box", "version": "2.1", "source": folder}])


class LinuxTest(unittest.TestCase):
    def test_version(self):
        rows = linux.parse_os_release(linux_output.OS_RELEASE)
        self.assertEqual(values(rows, "value"), ["Ubuntu", "24.04.1 LTS (Noble Numbat)"])

    def test_accounts_are_names_only(self):
        rows = linux.parse_passwd(linux_output.PASSWD)
        self.assertEqual(rows, [{"name": "root"}, {"name": "asha"}, {"name": "ravi"}])

    def test_startup_drops_arguments(self):
        self.assertEqual(values(linux.parse_unit_files(linux_output.UNIT_FILES), "name"), ["cron.service", "ssh.service"])
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, "notes.desktop").write_text(linux_output.AUTOSTART, "utf-8")
            rows = linux.read_autostart([Path(folder)])
        self.assertEqual(rows, [{"name": "Notes sync", "program": "/home/asha/.local/bin/notes-sync", "source": folder}])

    def test_ports_shared_and_unnamed(self):
        rows = linux.parse_ss(linux_output.SS)
        self.assertEqual(values(rows, "port"), [22, 53, 80, 80, 7070])
        self.assertEqual(rows[0], {"address": "::", "port": 22, "process": "", "pid": ""})
        self.assertEqual(rows[1]["address"], "127.0.0.53")
        self.assertEqual({row["pid"] for row in rows if row["process"] == "nginx"}, {900, 901})

    def test_removed_packages_are_left_out(self):
        self.assertEqual(values(linux.parse_dpkg(linux_output.DPKG), "name"), ["bash", "curl"])
        self.assertEqual(values(linux.parse_rpm(linux_output.RPM), "version"), ["5.2.26-3", "8.6.0-1"])

    def test_disks(self):
        rows = shared.parse_df(linux_output.DF)
        types = linux.parse_proc_mounts(linux_output.PROC_MOUNTS)
        self.assertEqual([types[row["mount"]] for row in rows], ["ext4", "exfat"])

    def test_network(self):
        rows = linux.parse_ip(linux_output.IP)
        self.assertEqual(rows[0], {"name": "lo", "state": "up", "mac": "", "addresses": "127.0.0.1, ::1"})
        self.assertEqual(rows[1]["state"], "down")

    def test_usb_skips_the_computers_own_ports(self):
        with tempfile.TemporaryDirectory() as folder:
            for name, maker, product in (("usb1", "1d6b", "0002"), ("1-2", "1209", "0001"), ("1-2-1.0", "", "")):
                device = Path(folder, name)
                device.mkdir()
                if maker:
                    device.joinpath("idVendor").write_text(maker + "\n")
                    device.joinpath("idProduct").write_text(product + "\n")
                    device.joinpath("product").write_text("Wireless mouse\n")
                    device.joinpath("serial").write_text("SECRET-SERIAL\n")
            rows = linux.read_usb(Path(folder))
        self.assertEqual(rows, [{"name": "Wireless mouse", "maker": "", "device_id": "1209:0001"}])


class WindowsTest(unittest.TestCase):
    def test_one_object_and_nothing_both_become_lists(self):
        self.assertEqual(windows.parse_json(""), [])
        self.assertEqual(windows.parse_json('{"Name":"x"}'), [{"Name": "x"}])

    def test_system(self):
        found = {row["item"]: row["value"] for row in windows.parse_system(windows.parse_json(windows_output.SYSTEM))}
        self.assertEqual(found["Computer name"], "ASHA-PC")
        self.assertEqual(found["Memory"], "17.2 GB")
        self.assertEqual(found["Started"], "2026-12-21T07:42:06Z")

    def test_startup_drops_arguments(self):
        rows = windows.parse_startup(windows.parse_json(windows_output.STARTUP))
        self.assertEqual(values(rows, "program"), [
            r"C:\Users\Asha\App Data\notes sync.exe", r"C:\Program Files\Backup Tool\backup.exe", "tray.exe",
        ])

    def test_ports(self):
        rows = windows.parse_ports(windows.parse_json(windows_output.PORTS))
        self.assertEqual(rows[0], {"address": "::", "port": 135, "process": "", "pid": 980})

    def test_processes(self):
        rows = windows.parse_processes(windows.parse_json(windows_output.PROCESSES))
        self.assertEqual(values(rows, "started"), ["", "2026-12-21T03:45:30Z"])
        self.assertEqual(rows[1]["path"], r"C:\Windows\notepad.exe")

    def test_apps_listed_twice_count_once(self):
        rows = windows.parse_apps(windows.parse_json(windows_output.APPS))
        self.assertEqual(values(rows, "name"), ["Backup Tool", "Recipe Box"])

    def test_empty_drives_are_left_out(self):
        rows = windows.parse_disks(windows.parse_json(windows_output.DISKS))
        self.assertEqual(values(rows, "mount"), ["C:"])

    def test_network(self):
        rows = windows.parse_network(windows.parse_json(windows_output.NETWORK))
        self.assertEqual(rows, [{
            "name": "Ethernet", "state": "up", "mac": "02:00:5e:10:00:01", "addresses": "fe80::1, 192.0.2.20",
        }])

    def test_usb_without_serial_number(self):
        rows = windows.parse_usb(windows.parse_json(windows_output.USB))
        self.assertEqual(rows, [{"name": "USB storage stick", "maker": "Sample Devices", "device_id": "1209:000a"}])


class RegistryTest(unittest.TestCase):
    def test_every_system_covers_every_section_with_known_names(self):
        names = {section.name for section in SECTIONS}
        for module in (macos, linux, windows):
            self.assertEqual(set(module.COLLECTORS), names)
        self.assertEqual(set(for_this_computer("some other system")), names)


if __name__ == "__main__":
    unittest.main()
