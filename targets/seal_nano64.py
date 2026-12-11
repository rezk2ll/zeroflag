# nano64.exe (mission "Nanomites"): encrypts the nanomite table in the built file.
# The assembler writes the table in the clear (it needs the label addresses); this hides it.
#   python seal_nano64.py bin/nano64.exe
import struct, sys

p = sys.argv[1]
f = bytearray(open(p, 'rb').read())
at = f.find(b'NANOTBL1')
assert at >= 0 and f.count(b'NANOTBL1') == 1, 'table not found, or sealed twice'
n = struct.unpack_from('<I', f, at + 8)[0]
for i in range(n):
    key = (0x9E3779B9 * (i + 1) ^ 0x4E414E4F) & 0xFFFFFFFF
    for j in range(3):
        o = at + 12 + 12 * i + 4 * j
        struct.pack_into('<I', f, o, struct.unpack_from('<I', f, o)[0] ^ key)
f[at:at + 8] = bytes(8)                                  # and the marker goes
open(p, 'wb').write(f)
print('%s: %d table entries encrypted at file offset %X' % (p, n, at + 12))
