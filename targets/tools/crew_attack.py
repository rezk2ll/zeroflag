# usage: python crew_attack.py protected.exe unpacked.exe
# Takes a rolling-XOR protector apart without running the file and without reading its stub.
# Compiled code is full of zero bytes, and zero XOR key = key. So: sort the encrypted bytes of the code section
# by position mod 256, and in each of the 256 piles the most common byte is the key byte for that position.
import struct, sys
from collections import Counter

b = bytearray(open(sys.argv[1], 'rb').read())
u16 = lambda o: struct.unpack_from('<H', b, o)[0]
u32 = lambda o: struct.unpack_from('<I', b, o)[0]
pe = u32(0x3C); opt = pe + 24; table = opt + u16(pe + 20); count = u16(pe + 6)
vsize, rva, rawsize, raw = struct.unpack_from('<IIII', b, table + 8)             # the first section: the code
size = min(vsize, rawsize)

piles = [Counter(b[raw + i] for i in range(start, size, 256)) for start in range(256)]
guess = [pile.most_common(1)[0][0] for pile in piles]                            # key byte for position i mod 256
# the key bytes of this kind of protector climb by a fixed step. Take the step most piles agree on, then the start
step = Counter((guess[i + 1] - guess[i]) & 0xFF for i in range(255)).most_common(1)[0][0]
key = Counter((guess[i] - i * step) & 0xFF for i in range(256)).most_common(1)[0][0]
agree = sum(1 for i in range(256) if guess[i] == (key + i * step) & 0xFF)
print('key %02X step %02X (%d of 256 piles agree)' % (key, step, agree))

for i in range(size):
    b[raw + i] ^= (key + i * step) & 0xFF

# the old entry point: the stub has to jump there. Look in the section the entry point is in for a jmp into the code
entry = u32(opt + 16)
for n in range(count):
    s_vsize, s_rva, s_rawsize, s_raw = struct.unpack_from('<IIII', b, table + 40 * n + 8)
    if s_rva <= entry < s_rva + max(s_vsize, 1):
        for o in range(s_raw, s_raw + s_rawsize - 4):
            target = s_rva + (o - s_raw) + 5 + struct.unpack_from('<i', b, o + 1)[0]
            if b[o] == 0xE9 and rva <= target < rva + size:
                struct.pack_into('<I', b, opt + 16, target)
                print('entry point back to %X' % (0x140000000 + target))
open(sys.argv[2], 'wb').write(b)
print('wrote', sys.argv[2])
