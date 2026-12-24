"""macOS collectors, using the tools that come with the system."""

from __future__ import annotations

import ctypes
import json
import platform
import plistlib
import re
from pathlib import Path
from typing import Iterable, List
from xml.parsers.expat import ExpatError

from ..runner import Context, Row
from ..text import readable_bytes, utc
from .shared import details, parse_df, parse_ps, recent_files, split_address

APP_FOLDERS = ("/Applications", "/Applications/Utilities", "/System/Applications", "~/Applications")
STARTUP_FOLDERS = ("/Library/LaunchDaemons", "/Library/LaunchAgents", "~/Library/LaunchAgents")


def system(context: Context) -> List[Row]:
    boot = re.search(r"sec = (\d+)", context.run("sysctl", "-n", "kern.boottime"))
    return details(
        computer_name=platform.node(),
        model=context.run("sysctl", "-n", "hw.model").strip(),
        processor=platform.machine(),
        memory=readable_bytes(int(context.run("sysctl", "-n", "hw.memsize"))),
        started=utc(int(boot.group(1))) if boot else None,
    )


def operating_system(context: Context) -> List[Row]:
    return parse_sw_vers(context.run("sw_vers")) + details(kernel=platform.release())


def parse_sw_vers(output: str) -> List[Row]:
    found = dict(line.split(":", 1) for line in output.splitlines() if ":" in line)
    return details(
        name=found.get("ProductName", "").strip(),
        version=found.get("ProductVersion", "").strip(),
        build=found.get("BuildVersion", "").strip(),
    )


def accounts(context: Context) -> List[Row]:
    return parse_accounts(context.run("dscl", ".", "-list", "/Users"))


def parse_accounts(output: str) -> List[Row]:
    # Names that start with an underscore belong to macOS services, not to people.
    return [{"name": name} for name in output.split() if not name.startswith("_")]


def startup(context: Context) -> List[Row]:
    return read_launch_items(Path(folder).expanduser() for folder in STARTUP_FOLDERS)


def read_launch_items(folders: Iterable[Path]) -> List[Row]:
    rows = []
    for folder in folders:
        for path in sorted(folder.glob("*.plist")):
            item = read_plist(path)
            arguments = item.get("ProgramArguments") or [""]
            rows.append({
                "name": str(item.get("Label") or path.stem),
                "program": str(item.get("Program") or item.get("BundleProgram") or arguments[0]),
                "source": str(folder),
            })
    return rows


def read_plist(path: Path) -> dict:
    try:
        with path.open("rb") as file:
            found = plistlib.load(file)
    except (OSError, ValueError, ExpatError):  # one damaged file should not hide the rest
        return {}
    return found if isinstance(found, dict) else {}


def ports(context: Context) -> List[Row]:
    context.note = "Without administrator rights, macOS only shows ports opened by your own programs."
    # lsof answers 1 when nothing is listening, which is a fine answer.
    return parse_lsof(context.run("lsof", "-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcn", accept=(0, 1)))


def parse_lsof(output: str) -> List[Row]:
    """Read lsof's field output: one letter, then the value. `p` and `c` apply to the `n` lines after them."""
    rows, pid, process = [], 0, ""
    for line in output.splitlines():
        field, value = line[:1], line[1:]
        if field == "p":
            pid = int(value)
        elif field == "c":
            process = re.sub(r"\\x([0-9a-f]{2})", lambda code: chr(int(code.group(1), 16)), value)
        elif field == "n":
            address, port = split_address(value)
            row = {"address": address, "port": port, "process": process, "pid": pid}
            if row not in rows:
                rows.append(row)
    return sorted(rows, key=lambda row: (row["port"], row["address"]))


def processes(context: Context) -> List[Row]:
    return parse_ps(context.run("ps", "-axo", "pid=,ppid=,user=,lstart=,ucomm="), program_path)


def program_path(pid: int) -> str:
    """Ask the kernel which file a process runs. `ps` would repeat whatever the program calls itself."""
    buffer = ctypes.create_string_buffer(4096)
    length = ctypes.CDLL("/usr/lib/libproc.dylib").proc_pidpath(pid, buffer, len(buffer))
    return buffer.value.decode("utf-8", "replace") if length > 0 else ""


def apps(context: Context) -> List[Row]:
    return read_apps(Path(folder).expanduser() for folder in APP_FOLDERS)


def read_apps(folders: Iterable[Path]) -> List[Row]:
    rows = []
    for folder in folders:
        for path in sorted(folder.glob("*.app")):
            info = read_plist(path / "Contents" / "Info.plist")
            version = info.get("CFBundleShortVersionString") or info.get("CFBundleVersion") or ""
            rows.append({"name": path.stem, "version": str(version), "source": str(folder)})
    return sorted(rows, key=lambda row: row["name"].lower())


def disks(context: Context) -> List[Row]:
    types = parse_mount_types(context.run("mount"))
    rows = [{**row, "type": types.get(row["mount"], "")} for row in parse_df(context.run("df", "-kP"))]
    # devfs is where macOS keeps its device files, not a disk.
    return [row for row in rows if row["type"] != "devfs"]


def parse_mount_types(output: str) -> dict:
    lines = (re.match(r"^.+? on (/.*) \((\w+)[,)]", line) for line in output.splitlines())
    return {line.group(1): line.group(2) for line in lines if line}


def network(context: Context) -> List[Row]:
    return parse_ifconfig(context.run("ifconfig", "-a"))


def parse_ifconfig(output: str) -> List[Row]:
    rows: List[Row] = []
    addresses: List[str] = []
    for line in output.splitlines():
        header = re.match(r"^(\S+): flags=\w+<([^>]*)>", line)
        if header:
            addresses = []
            state = "up" if "UP" in header.group(2).split(",") else "down"
            rows.append({"name": header.group(1), "state": state, "mac": "", "addresses": addresses})
            continue
        words = line.split()
        if not rows or len(words) < 2:
            continue
        if words[0] == "ether":
            rows[-1]["mac"] = words[1]
        elif words[0] in ("inet", "inet6"):
            addresses.append(words[1].split("%")[0])
    return [{**row, "addresses": ", ".join(row["addresses"])} for row in rows]


def usb(context: Context) -> List[Row]:
    # macOS 26 moved the list to a new name. Asking for both covers old and new systems.
    return parse_usb(context.run("system_profiler", "-json", "SPUSBDataType", "SPUSBHostDataType"))


def parse_usb(output: str) -> List[Row]:
    rows: List[Row] = []

    def visit(items: list) -> None:
        for item in items:
            code = [
                str(item.get(old) or item.get(new) or "").split(" ")[0].replace("0x", "")
                for old, new in (("vendor_id", "USBDeviceKeyVendorID"), ("product_id", "USBDeviceKeyProductID"))
            ]
            # The computer's own USB controllers have no product code.
            if code[1]:
                maker = item.get("manufacturer") or item.get("USBDeviceKeyVendorName") or ""
                rows.append({"name": item.get("_name", ""), "maker": maker, "device_id": ":".join(code)})
            visit(item.get("_items", []))

    found = json.loads(output)
    visit(found.get("SPUSBDataType", []) + found.get("SPUSBHostDataType", []))
    return rows


COLLECTORS = {
    "system": system, "os": operating_system, "accounts": accounts, "startup": startup, "ports": ports,
    "processes": processes, "apps": apps, "disks": disks, "network": network, "usb": usb, "files": recent_files,
}
