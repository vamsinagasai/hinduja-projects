"""Made-up output in the format of macOS commands."""

SW_VERS = "ProductName:\t\tmacOS\nProductVersion:\t\t15.1\nBuildVersion:\t\t24B00\n"

DSCL = "_spotlight\n_windowserver\nasha\ndaemon\nravi\nroot\n"

PS = """\
    1     0 root             Mon Dec 21 07:42:06 2026     launchd
  501     1 asha             Mon Dec 21 08:03:40 2026     Recipe Box Helpe
 bad line
"""

LSOF = """\
p410
cRecipe\\x20Box
f12
n127.0.0.1:3000
f13
n[::1]:3000
p522
cnotes-sync
f7
n*:7070
f8
n*:7070
"""

DF = """\
Filesystem     1024-blocks      Used Available Capacity  Mounted on
/dev/disk3s1s1   488245288  15210000 212000000     7%    /
devfs                  219       219         0   100%    /dev
/dev/disk5s1      62500000  10000000  52500000    17%    /Volumes/ASHA BACKUP
map auto_home            0         0         0   100%    /System/Volumes/Data/home
"""

MOUNT = """\
/dev/disk3s1s1 on / (apfs, sealed, local, read-only, journaled)
devfs on /dev (devfs, local, nobrowse)
/dev/disk5s1 on /Volumes/ASHA BACKUP (exfat, local, nodev, nosuid, noowners)
"""

IFCONFIG = """\
lo0: flags=8049<UP,LOOPBACK,RUNNING,MULTICAST> mtu 16384
\tinet 127.0.0.1 netmask 0xff000000
\tinet6 ::1 prefixlen 128
\tinet6 fe80::1%lo0 prefixlen 64 scopeid 0x1
en0: flags=8863<UP,BROADCAST,SMART,RUNNING,SIMPLEX,MULTICAST> mtu 1500
\tether 02:00:5e:10:00:02
\tinet 192.0.2.14 netmask 0xffffff00 broadcast 192.0.2.255
\tstatus: active
en5: flags=8822<BROADCAST,SMART,SIMPLEX,MULTICAST> mtu 1500
\tether 02:00:5e:10:00:03
"""

USB_BEFORE_26 = """\
{"SPUSBDataType": [{"_name": "USB31Bus", "host_controller": "Sample", "_items": [
  {"_name": "USB Hub", "vendor_id": "0x1209  (Sample)", "product_id": "0x0009", "_items": [
    {"_name": "Wireless mouse", "manufacturer": "Sample Devices", "vendor_id": "0x1209",
     "product_id": "0x0001", "serial_num": "SECRET-SERIAL"}]}]}]}
"""

USB_FROM_26 = """\
{"SPUSBDataType": [], "SPUSBHostDataType": [{"_name": "USB 3.1 Bus", "Driver": "Sample", "_items": [
  {"_name": "USB storage stick", "USBDeviceKeyVendorName": "Sample Devices", "USBDeviceKeyVendorID": "0x1209",
   "USBDeviceKeyProductID": "0x0003", "USBDeviceKeySerialNumber": "SECRET-SERIAL"}]}]}
"""
