"""Windows collectors. PowerShell answers in JSON, which is the same in every display language."""

from __future__ import annotations

import json
import os
import platform
import re
from datetime import datetime
from typing import List

from ..runner import Context, Row
from ..text import readable_bytes, utc
from .shared import details, first_word, recent_files

UNINSTALL_KEYS = ",".join((
    r"'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'",
    r"'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'",
    r"'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'",
))


def ask(context: Context, script: str) -> List[dict]:
    windows = os.environ.get("SystemRoot", r"C:\Windows")
    return parse_json(context.run(
        os.path.join(windows, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
        "-NoProfile", "-NonInteractive", "-Command",
        "[Console]::OutputEncoding=[Text.Encoding]::UTF8;"
        f"$ErrorActionPreference='Stop';{script} | ConvertTo-Json -Compress",
    ))


def parse_json(output: str) -> List[dict]:
    """PowerShell prints nothing for no results and a bare object for one."""
    output = output.strip().lstrip("\ufeff")
    if not output:
        return []
    found = json.loads(output)
    return found if isinstance(found, list) else [found]


def moment(value: object) -> str:
    """PowerShell 5 writes dates as /Date(milliseconds)/ and version 7 as ISO text."""
    old = re.match(r"/Date\((\d+)", str(value or ""))
    if old:
        return utc(int(old.group(1)) / 1000)
    try:
        # Windows writes seven decimals, more than Python 3.9 can read. Whole seconds are enough.
        return utc(datetime.fromisoformat(re.sub(r"\.\d+", "", str(value)).replace("Z", "+00:00")).timestamp())
    except ValueError:
        return ""


def system(context: Context) -> List[Row]:
    return parse_system(ask(
        context,
        "$c=Get-CimInstance Win32_ComputerSystem;$o=Get-CimInstance Win32_OperatingSystem;"
        "[pscustomobject]@{Name=$c.Name;Model=$c.Model;Memory=$c.TotalPhysicalMemory;Boot=$o.LastBootUpTime}",
    ))


def parse_system(found: List[dict]) -> List[Row]:
    computer = found[0]
    return details(
        computer_name=computer.get("Name"), model=computer.get("Model"), processor=platform.machine(),
        memory=readable_bytes(int(computer.get("Memory") or 0)), started=moment(computer.get("Boot")),
    )


def operating_system(context: Context) -> List[Row]:
    found = ask(context, "Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version,BuildNumber")[0]
    return details(name=found.get("Caption"), version=found.get("Version"), build=found.get("BuildNumber"))


def accounts(context: Context) -> List[Row]:
    return [{"name": item["Name"]} for item in ask(context, "Get-LocalUser | Select-Object Name")]


def startup(context: Context) -> List[Row]:
    return parse_startup(ask(
        context, "Get-CimInstance Win32_StartupCommand | Select-Object Name,Command,Location",
    ))


def parse_startup(found: List[dict]) -> List[Row]:
    return [
        {
            "name": item.get("Name") or "", "program": first_word(item.get("Command") or ""),
            "source": item.get("Location") or "",
        }
        for item in found
    ]


def ports(context: Context) -> List[Row]:
    return parse_ports(ask(
        context,
        "$n=@{};Get-Process | ForEach-Object {$n[[int]$_.Id]=$_.ProcessName};"
        "Get-NetTCPConnection -State Listen | ForEach-Object {[pscustomobject]@{Address=$_.LocalAddress;"
        "Port=$_.LocalPort;Pid=$_.OwningProcess;Process=$n[[int]$_.OwningProcess]}}",
    ))


def parse_ports(found: List[dict]) -> List[Row]:
    rows = [
        {
            "address": item["Address"], "port": item["Port"], "process": item.get("Process") or "",
            "pid": item.get("Pid") or "",
        }
        for item in found
    ]
    return sorted(rows, key=lambda row: (row["port"], row["address"]))


def processes(context: Context) -> List[Row]:
    context.note = "Windows does not say which account runs each program in this list."
    return parse_processes(ask(
        context,
        "Get-CimInstance Win32_Process | "
        "Select-Object ProcessId,ParentProcessId,Name,ExecutablePath,CreationDate",
    ))


def parse_processes(found: List[dict]) -> List[Row]:
    return [
        {
            "pid": item["ProcessId"], "parent": item.get("ParentProcessId") or 0, "user": "",
            "name": item.get("Name") or "", "path": item.get("ExecutablePath") or "",
            "started": moment(item.get("CreationDate")),
        }
        for item in found
    ]


def apps(context: Context) -> List[Row]:
    return parse_apps(ask(
        context,
        f"Get-ItemProperty {UNINSTALL_KEYS} -ErrorAction SilentlyContinue | Where-Object DisplayName | "
        "Select-Object DisplayName,DisplayVersion",
    ))


def parse_apps(found: List[dict]) -> List[Row]:
    names = {(item["DisplayName"].strip(), item.get("DisplayVersion") or "") for item in found}
    return [{"name": name, "version": version, "source": "registry"} for name, version in sorted(names)]


def disks(context: Context) -> List[Row]:
    return parse_disks(ask(
        context, "Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID,VolumeName,FileSystem,Size,FreeSpace",
    ))


def parse_disks(found: List[dict]) -> List[Row]:
    # An empty card reader has a letter but no size.
    return [
        {
            "mount": item["DeviceID"], "device": item.get("VolumeName") or "", "type": item.get("FileSystem") or "",
            "size": int(item["Size"]), "free": int(item.get("FreeSpace") or 0),
        }
        for item in found if item.get("Size")
    ]


def network(context: Context) -> List[Row]:
    return parse_network(ask(
        context,
        "Get-NetAdapter | ForEach-Object {[pscustomobject]@{Name=$_.Name;Status=[string]$_.Status;"
        "Mac=$_.MacAddress;Addresses=(@(Get-NetIPAddress -InterfaceIndex $_.ifIndex "
        "-ErrorAction SilentlyContinue | ForEach-Object IPAddress) -join ' ')}}",
    ))


def parse_network(found: List[dict]) -> List[Row]:
    return [
        {
            "name": item["Name"], "state": "up" if item.get("Status") == "Up" else "down",
            "mac": (item.get("Mac") or "").replace("-", ":").lower(),
            "addresses": ", ".join(address.split("%")[0] for address in (item.get("Addresses") or "").split()),
        }
        for item in found
    ]


def usb(context: Context) -> List[Row]:
    return parse_usb(ask(
        context,
        "Get-PnpDevice -PresentOnly | Where-Object InstanceId -like 'USB\\VID*' | "
        "Select-Object FriendlyName,Manufacturer,InstanceId",
    ))


def parse_usb(found: List[dict]) -> List[Row]:
    rows = []
    for item in found:
        code = re.search(r"VID_([0-9A-F]{4})&PID_([0-9A-F]{4})", item.get("InstanceId") or "", re.I)
        rows.append({
            "name": item.get("FriendlyName") or "", "maker": item.get("Manufacturer") or "",
            # The rest of the id is the serial number, which is left out on purpose.
            "device_id": ":".join(code.groups()).lower() if code else "",
        })
    return rows


COLLECTORS = {
    "system": system, "os": operating_system, "accounts": accounts, "startup": startup, "ports": ports,
    "processes": processes, "apps": apps, "disks": disks, "network": network, "usb": usb, "files": recent_files,
}
