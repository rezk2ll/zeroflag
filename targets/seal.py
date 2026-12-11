"""seal.py file.exe: writes the checksum of .text (FNV-1a, 32-bit, over VirtualSize bytes) into the
program's "LENASEAL" record, for its TamperCheck (lesson 32). Run after noaslr.py, before packing."""
import struct, sys
p = sys.argv[1]; b = bytearray(open(p, 'rb').read())
pe = struct.unpack_from('<I', b, 0x3c)[0]; opt = pe + 24
n = struct.unpack_from('<H', b, pe + 6)[0]; osz = struct.unpack_from('<H', b, pe + 20)[0]
for i in range(n):
    o = opt + osz + 40 * i
    if b[o:o + 8].rstrip(b'\0') == b'.text':
        vs, va, rs, ro = struct.unpack_from('<IIII', b, o + 8)
h = 0x811C9DC5
for c in b[ro:ro + vs]: h = ((h ^ c) * 0x01000193) & 0xFFFFFFFF
m = b.index(b'LENASEAL'); assert b.count(b'LENASEAL') == 1
struct.pack_into('<I', b, m + 8, h)
open(p, 'wb').write(b); print('sealed', p, hex(h))
