"""Post-build step for smc64.exe (lesson 18): hide the real nag.
.smc  (code):  first byte (push rbp, 55) -> ret (C3), then XOR 5A, section made writable
.sdat (texts): XOR B3"""
import struct, sys
p = sys.argv[1]
b = bytearray(open(p, 'rb').read())
pe = struct.unpack_from('<I', b, 0x3c)[0]
n = struct.unpack_from('<H', b, pe + 6)[0]
osz = struct.unpack_from('<H', b, pe + 20)[0]
for i in range(n):
    o = pe + 24 + osz + 40 * i
    name = b[o:o + 8].rstrip(b'\0')
    vs, va, rs, ro = struct.unpack_from('<IIII', b, o + 8)
    if name == b'.smc':
        assert b[ro] == 0x55, 'real_nag does not start with push rbp'
        b[ro] = 0xC3
        for k in range(vs): b[ro + k] ^= 0x5A
        struct.pack_into('<I', b, o + 36, 0xE0000020)      # code, execute, read, WRITE
        print('.smc  encrypted', hex(vs), 'bytes at VA', hex(0x140000000 + va))
    if name == b'.sdat':
        for k in range(vs): b[ro + k] ^= 0xB3
        struct.pack_into('<I', b, o + 36, 0xC0000040)
        print('.sdat encrypted', hex(vs), 'bytes at VA', hex(0x140000000 + va))
open(p, 'wb').write(b)
