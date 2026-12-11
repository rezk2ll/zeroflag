# Starter for the mission "Why keygens died": swap the vendor's modulus for the crew's.
#   python rsalic64_patch_starter.py rsalic64.exe n.bin rsalic64_crew.exe
# n.bin is the vendor modulus as you dumped it in x64dbg:  savedata "C:\ra\n.bin", 14000F0A0, 80
# Put rsalic64_crewkey.py next to this file.
import sys
from rsalic64_crewkey import N as CREW_N

data = open(sys.argv[1], 'rb').read()
old = open(sys.argv[2], 'rb').read()
if len(old) != 128 or data.count(old) != 1:
    sys.exit('the 128 vendor bytes must be in the file exactly once')
at = data.find(old)
new = b''   # TODO: CREW_N as 128 bytes, lowest byte first. Look up int.to_bytes(length, byteorder)
open(sys.argv[3], 'wb').write(data[:at] + new + data[at + 128:])
print('modulus replaced at file offset %X' % at)
