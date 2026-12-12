import struct, sys, zlib

f = bytearray(open(sys.argv[1], 'rb').read())
seal = f.index(b'LENACRC1') + 8                           # the stored CRC, and right after it the stored sum
pe = struct.unpack_from('<I', f, 0x3C)[0]
text = pe + 24 + struct.unpack_from('<H', f, pe + 20)[0]  # the first section header is .text
size, raw = struct.unpack_from('<II', f, text + 16)       # SizeOfRawData, PointerToRawData
struct.pack_into('<I', f, seal + 4, sum(f[raw:raw + size]) & 0xFFFFFFFF)
f[seal:seal + 4] = bytes(4)                               # the check counts its own four bytes as zero
struct.pack_into('<I', f, seal, zlib.crc32(f))
open(sys.argv[1], 'wb').write(f)
print('sealed: crc %08X, sum %08X' % struct.unpack_from('<II', f, seal))
