"""crc_seal.py file.exe: fills in the "LENACRC1" record of lesson 33's program: first the byte sum of
.text as it is in the file, then the CRC32 of the whole file (with the 4 CRC bytes counted as zeros).
Run it last: any later change to the file breaks the seal, and that's the point."""
import struct, sys, zlib
p = sys.argv[1]; b = bytearray(open(p, 'rb').read())
pe = struct.unpack_from('<I', b, 0x3c)[0]; opt = pe + 24
n = struct.unpack_from('<H', b, pe + 6)[0]; osz = struct.unpack_from('<H', b, pe + 20)[0]
for i in range(n):
    o = opt + osz + 40 * i
    if b[o:o + 8].rstrip(b'\0') == b'.text':
        vs, va, rs, ro = struct.unpack_from('<IIII', b, o + 8)
m = b.index(b'LENACRC1'); assert b.count(b'LENACRC1') == 1
struct.pack_into('<I', b, m + 12, sum(b[ro:ro + rs]) & 0xFFFFFFFF)
struct.pack_into('<I', b, m + 8, 0)
struct.pack_into('<I', b, m + 8, zlib.crc32(bytes(b)) & 0xFFFFFFFF)
open(p, 'wb').write(b)
print('sealed', p, 'crc', hex(struct.unpack_from('<I', b, m + 8)[0]), 'sum', hex(struct.unpack_from('<I', b, m + 12)[0]))
