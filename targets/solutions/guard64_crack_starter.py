# Starter for the mission "Guards guarding guards": swap the key and take the guard web down.
#   python guard64_crack_starter.py guard64.exe guard64_crew.exe
# Put rsalic64_crewkey.py and rsalic64_vendor.py (from "Why keygens died") next to this file.
import sys
from rsalic64_crewkey import N as CREW_N
from rsalic64_vendor import N as VENDOR_N

TEXT_VA, TEXT_RAW = 0x140001000, 0x400     # .text: where it is in memory, where it is in the file
GUARDS = [0x140001000]                     # TODO: the start of every guard you found
STUB = bytes.fromhex('31 C0 C3')           # xor eax, eax / ret

data = bytearray(open(sys.argv[1], 'rb').read())
old = VENDOR_N.to_bytes(128, 'little')
at = data.find(old)
if at < 0:
    sys.exit('vendor key not found: start from the original guard64.exe')
data[at:at + 128] = CREW_N.to_bytes(128, 'little')
for va in GUARDS:
    off = va - TEXT_VA + TEXT_RAW
    data[off:off + len(STUB)] = STUB
open(sys.argv[2], 'wb').write(data)
print('key swapped, %d guard(s) stubbed' % len(GUARDS))
