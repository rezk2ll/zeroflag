"""Post-build step for mailbackup64 (lesson 26): XOR section .rchk with 26h and make it plain
read-only data, so the check can only run from the copy the program makes at runtime."""
import struct, sys
path = sys.argv[1]
b = bytearray(open(path, 'rb').read())
pe = struct.unpack_from('<I', b, 0x3c)[0]
n = struct.unpack_from('<H', b, pe + 6)[0]; osz = struct.unpack_from('<H', b, pe + 20)[0]
for i in range(n):
    o = pe + 24 + osz + 40 * i
    if b[o:o + 8].rstrip(b'\0') == b'.rchk':
        vs, va, rs, ro = struct.unpack_from('<IIII', b, o + 8)
        for j in range(ro, ro + vs): b[j] ^= 0x26
        struct.pack_into('<I', b, o + 36, 0x40000040)
        print('.rchk encrypted', hex(vs), 'bytes at VA', hex(0x140000000 + va))
open(path, 'wb').write(b)
