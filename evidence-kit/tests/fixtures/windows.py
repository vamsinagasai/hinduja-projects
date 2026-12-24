"""Made-up output in the format of PowerShell's ConvertTo-Json."""

SYSTEM = '\ufeff{"Name":"ASHA-PC","Model":"Sample desktop","Memory":17179869184,"Boot":"\\/Date(1797838926000)\\/"}\r\n'

STARTUP = r"""
[{"Name":"Notes sync","Command":"\"C:\\Users\\Asha\\App Data\\notes sync.exe\" --token SECRET-TOKEN","Location":"Startup"},
 {"Name":"Backup","Command":"C:\\Program Files\\Backup Tool\\backup.exe /key SECRET-TOKEN","Location":"HKLM\\Run"},
 {"Name":"Tray","Command":"tray.exe /quiet","Location":null}]
"""

PORTS = """
[{"Address":"0.0.0.0","Port":445,"Pid":4,"Process":"System"},{"Address":"::","Port":135,"Pid":980,"Process":null}]
"""

PROCESSES = r"""
[{"ProcessId":0,"ParentProcessId":0,"Name":"System Idle Process","ExecutablePath":null,"CreationDate":null},
 {"ProcessId":4120,"ParentProcessId":900,"Name":"notepad.exe","ExecutablePath":"C:\\Windows\\notepad.exe",
  "CreationDate":"2026-12-21T09:15:30.1234567+05:30"}]
"""

APPS = """
[{"DisplayName":"Recipe Box ","DisplayVersion":"2.1"},{"DisplayName":"Recipe Box","DisplayVersion":"2.1"},
 {"DisplayName":"Backup Tool","DisplayVersion":null}]
"""

DISKS = """
[{"DeviceID":"C:","VolumeName":"","FileSystem":"NTFS","Size":500000000000,"FreeSpace":120000000000},
 {"DeviceID":"E:","VolumeName":null,"FileSystem":null,"Size":null,"FreeSpace":null}]
"""

NETWORK = """
{"Name":"Ethernet","Status":"Up","Mac":"02-00-5E-10-00-01","Addresses":"fe80::1%12 192.0.2.20"}
"""

USB = r"""
{"FriendlyName":"USB storage stick","Manufacturer":"Sample Devices","InstanceId":"USB\\VID_1209&PID_000A\\SECRET-SERIAL"}
"""
