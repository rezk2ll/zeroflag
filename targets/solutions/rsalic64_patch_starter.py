# Starter for the mission "Why keygens died": replace the vendor's modulus with the crew's.
#   python rsalic64_patch_starter.py rsalic64.exe rsalic64_crew.exe
# Put rsalic64_crewkey.py next to this file.
import sys
from rsalic64_crewkey import N as CREW_N

# The vendor's modulus as you dumped it from 14000F0A0: 128 bytes, in the order they are in memory.
VENDOR_BYTES = bytes.fromhex('''
    5D E3 0E 0A CA FC 66 B7
''')   # TODO: all 128 bytes

data = open(sys.argv[1], 'rb').read()
if len(VENDOR_BYTES) != 128 or data.count(VENDOR_BYTES) != 1:
    sys.exit('the 128 vendor bytes must be in the file exactly once')
at = data.find(VENDOR_BYTES)
new = b''   # TODO: CREW_N as 128 bytes, lowest byte first: int.to_bytes(length, byteorder)
open(sys.argv[2], 'wb').write(data[:at] + new + data[at + 128:])
print('modulus replaced at file offset %X' % at)
