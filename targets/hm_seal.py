"""hm_seal.py: the last build step of lesson 40's hideme64.exe. Usage:
   python hm_seal.py bin/hideme64.exe
1. .text becomes writable (the program changes its own code, as Lena's ReverseMe#8 did);
2. the checksum: hideme64_guard.S adds up the bytes between the markers "HM40<" and ">HM40" and wants
   AAh in the lowest byte. This script sets the balance byte (after "BAL") so that it comes out right."""
import struct, sys
path = sys.argv[1]
b = bytearray(open(path, 'rb').read())
pe = struct.unpack_from('<I', b, 0x3c)[0]; opt = pe + 24
n = struct.unpack_from('<H', b, pe + 6)[0]; osz = struct.unpack_from('<H', b, pe + 20)[0]
for i in range(n):
    h = opt + osz + 40 * i
    if b[h:h + 8].rstrip(b'\0') == b'.text':
        ch = struct.unpack_from('<I', b, h + 36)[0]
        struct.pack_into('<I', b, h + 36, ch | 0x80000000)      # IMAGE_SCN_MEM_WRITE
s = b.find(b'HM40<'); e = b.find(b'>HM40')
assert s > 0 and e > s and b.count(b'HM40<') == 1 and b.count(b'>HM40') == 1, 'markers'
s += 5
bal = b.find(b'BAL', s, e) + 3
assert bal > 3 and bal < e
b[bal] = 0
b[bal] = (0xAA - sum(b[s:e])) & 0xFF
assert sum(b[s:e]) & 0xFF == 0xAA
open(path, 'wb').write(b)
print('hm_seal: .text writable, checksum region %d bytes, balance byte %02X' % (e - s, b[bal]))
