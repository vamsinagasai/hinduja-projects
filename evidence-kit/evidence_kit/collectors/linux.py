"""Linux collectors. They read /proc, /sys and /etc where possible and use standard tools for the rest."""

from __future__ import annotations

import json
import os
import platform
import re
from pathlib import Path
from typing import Iterable, List

from ..runner import Context, NotSupported, Row
from ..text import readable_bytes, utc
from .shared import details, first_word, parse_df, parse_ps, recent_files, split_address

AUTOSTART_FOLDERS = ("/etc/xdg/autostart", "~/.config/autostart")
# Kernel bookkeeping that df lists next to real disks.
PRETEND_DISKS = {"tmpfs", "devtmpfs", "efivarfs", "overlay", "squashfs"}


def read(path: Path) -> str:
    try:
        return path.read_text("utf-8", "replace")
    except OSError:
        return ""


def system(context: Context) -> List[Row]:
    size = re.search(r"^MemTotal:\s+(\d+) kB", read(Path("/proc/meminfo")), re.M)
    boot = re.search(r"^btime (\d+)", read(Path("/proc/stat")), re.M)
    return details(
        computer_name=platform.node(),
        model=read(Path("/sys/devices/virtual/dmi/id/product_name")).strip(),
        processor=platform.machine(),
        memory=readable_bytes(int(size.group(1)) * 1024) if size else None,
        started=utc(int(boot.group(1))) if boot else None,
    )


def operating_system(context: Context) -> List[Row]:
    return parse_os_release(read(Path("/etc/os-release"))) + details(kernel=platform.release())


def parse_os_release(content: str) -> List[Row]:
    found = {key: value.strip("\"'") for key, value in re.findall(r"^(\w+)=(.*)$", content, re.M)}
    return details(name=found.get("NAME"), version=found.get("VERSION") or found.get("VERSION_ID"))


def accounts(context: Context) -> List[Row]:
    return parse_passwd(read(Path("/etc/passwd")))


def parse_passwd(content: str) -> List[Row]:
    """Only root and the ids given to people. The rest belong to services."""
    rows = []
    for line in content.splitlines():
        fields = line.split(":")
        if len(fields) > 2 and fields[2].isdigit() and (fields[2] == "0" or 1000 <= int(fields[2]) < 65534):
            rows.append({"name": fields[0]})
    return rows


def startup(context: Context) -> List[Row]:
    rows = read_autostart(Path(folder).expanduser() for folder in AUTOSTART_FOLDERS)
    try:
        output = context.run(
            "systemctl", "list-unit-files", "--type=service", "--state=enabled", "--no-legend", "--no-pager",
        )
    except NotSupported:
        context.note = "This computer does not use systemd, so services are not listed."
        return rows
    return rows + parse_unit_files(output)


def parse_unit_files(output: str) -> List[Row]:
    return [
        {"name": line.split()[0], "program": "", "source": "systemd"} for line in output.splitlines() if line.strip()
    ]


def read_autostart(folders: Iterable[Path]) -> List[Row]:
    rows = []
    for folder in folders:
        for path in sorted(folder.glob("*.desktop")):
            entry = dict(re.findall(r"^(Name|Exec)=(.*)$", read(path), re.M))
            rows.append({
                "name": entry.get("Name", path.stem), "program": first_word(entry.get("Exec", "")),
                "source": str(folder),
            })
    return rows


def ports(context: Context) -> List[Row]:
    context.note = "Without administrator rights, program names are only known for your own programs."
    return parse_ss(context.run("ss", "-Hltnp"))


def parse_ss(output: str) -> List[Row]:
    rows = []
    for line in output.splitlines():
        words = line.split(None, 5)
        if len(words) < 5:
            continue
        address, port = split_address(words[3])
        # A port can be shared by several processes. Each one gets a row.
        owners = re.findall(r'\("((?:[^"\\]|\\.)*)",pid=(\d+)', words[5] if len(words) > 5 else "") or [("", "")]
        for process, pid in owners:
            rows.append({
                "address": address.split("%")[0], "port": port, "process": process, "pid": int(pid) if pid else "",
            })
    return sorted(rows, key=lambda row: (row["port"], row["address"]))


def processes(context: Context) -> List[Row]:
    return parse_ps(context.run("ps", "-eo", "pid=,ppid=,user:32=,lstart=,comm="), program_path)


def program_path(pid: int) -> str:
    try:
        return os.readlink(f"/proc/{pid}/exe")
    except OSError:
        return ""


def apps(context: Context) -> List[Row]:
    try:
        return parse_dpkg(context.run("dpkg-query", "-W", "-f=${db:Status-Abbrev}\t${Package}\t${Version}\n"))
    except NotSupported:
        return parse_rpm(context.run("rpm", "-qa", "--qf", "%{NAME}\t%{VERSION}-%{RELEASE}\n"))


def parse_dpkg(output: str) -> List[Row]:
    found = (line.split("\t") for line in output.splitlines())
    # "ii" means installed. dpkg also remembers packages that were removed.
    return [
        {"name": name, "version": version, "source": "dpkg"}
        for state, name, version in found if state.strip() == "ii"
    ]


def parse_rpm(output: str) -> List[Row]:
    found = (line.split("\t") for line in sorted(output.splitlines()))
    return [{"name": name, "version": version, "source": "rpm"} for name, version in found]


def disks(context: Context) -> List[Row]:
    types = parse_proc_mounts(read(Path("/proc/mounts")))
    rows = [{**row, "type": types.get(row["mount"], "")} for row in parse_df(context.run("df", "-kP"))]
    return [row for row in rows if row["type"] not in PRETEND_DISKS]


def parse_proc_mounts(content: str) -> dict:
    types = {}
    for line in content.splitlines():
        fields = line.split()
        if len(fields) > 2:
            # The kernel writes a space in a folder name as \040.
            mount = re.sub(r"\\([0-7]{3})", lambda code: chr(int(code.group(1), 8)), fields[1])
            types[mount] = fields[2]
    return types


def network(context: Context) -> List[Row]:
    return parse_ip(context.run("ip", "-j", "address"))


def parse_ip(output: str) -> List[Row]:
    return [
        {
            "name": item.get("ifname", ""),
            "state": "up" if "UP" in item.get("flags", []) else "down",
            "mac": "" if item.get("link_type") == "loopback" else item.get("address", ""),
            "addresses": ", ".join(entry["local"] for entry in item.get("addr_info", []) if "local" in entry),
        }
        for item in json.loads(output) if item
    ]


def usb(context: Context) -> List[Row]:
    return read_usb(Path("/sys/bus/usb/devices"))


def read_usb(folder: Path) -> List[Row]:
    if not folder.is_dir():
        raise NotSupported("This computer has no USB list.")
    rows = []
    for device in sorted(folder.iterdir()):
        maker_code, product_code = (read(device / name).strip() for name in ("idVendor", "idProduct"))
        # 1d6b is the Linux kernel's own code for the USB ports themselves.
        if product_code and maker_code != "1d6b":
            rows.append({
                "name": read(device / "product").strip(), "maker": read(device / "manufacturer").strip(),
                "device_id": f"{maker_code}:{product_code}",
            })
    return rows


COLLECTORS = {
    "system": system, "os": operating_system, "accounts": accounts, "startup": startup, "ports": ports,
    "processes": processes, "apps": apps, "disks": disks, "network": network, "usb": usb, "files": recent_files,
}
