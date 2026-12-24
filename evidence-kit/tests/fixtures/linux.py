"""Made-up output in the format of Linux commands and files."""

OS_RELEASE = 'NAME="Ubuntu"\nVERSION_ID="24.04"\nVERSION="24.04.1 LTS (Noble Numbat)"\nHOME_URL="https://example.com/"\n'

PASSWD = """\
root:x:0:0:root:/root:/bin/bash
daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin
asha:x:1000:1000:Asha,,,:/home/asha:/bin/bash
ravi:x:1001:1001::/home/ravi:/bin/bash
nobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin
"""

UNIT_FILES = "cron.service   enabled enabled\nssh.service    enabled enabled\n\n"

AUTOSTART = """\
[Desktop Entry]
Type=Application
Name=Notes sync
Exec=/home/asha/.local/bin/notes-sync --token=SECRET-TOKEN
"""

SS = """\
LISTEN 0      4096   127.0.0.53%lo:53         0.0.0.0:*    users:(("systemd-resolve",pid=688,fd=15))
LISTEN 0      511          0.0.0.0:80         0.0.0.0:*    users:(("nginx",pid=901,fd=6),("nginx",pid=900,fd=6))
LISTEN 0      128             [::]:22            [::]:*
LISTEN 0      4096               *:7070             *:*    users:(("notes-sync",pid=2310,fd=3))
"""

DPKG = "ii \tbash\t5.2.21-2\nrc \told-editor\t1.0\nii \tcurl\t8.5.0-2\n"

RPM = "curl\t8.6.0-1\nbash\t5.2.26-3\n"

DF = """\
Filesystem     1024-blocks     Used Available Capacity Mounted on
/dev/nvme0n1p2   490234375 25000000 207031250      11% /
/dev/sda1         62500000 59000000   3500000      95% /media/asha/MY BACKUP
"""

PROC_MOUNTS = "/dev/nvme0n1p2 / ext4 rw,relatime 0 0\n/dev/sda1 /media/asha/MY\\040BACKUP exfat rw 0 0\n"

IP = """\
[{"ifname":"lo","flags":["LOOPBACK","UP","LOWER_UP"],"link_type":"loopback","address":"00:00:00:00:00:00",
  "addr_info":[{"family":"inet","local":"127.0.0.1"},{"family":"inet6","local":"::1"}]},
 {"ifname":"enp0s25","flags":["NO-CARRIER","BROADCAST"],"link_type":"ether","address":"02:00:5e:10:00:01","addr_info":[]},
 {}]
"""
