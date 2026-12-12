# usage: python buttonsmith_inline.py buttonsmith64.exe out.exe
# Makes the protector write an inline patch for us: the bytes we put in the file are the ones its own
# first loop decrypts into our code. Then the CRC at the end of the file is brought up to date.
import struct, sys, zlib

START, COUNT = 0x14001902B, 0x1581            # lea rsi, [14001902B] / mov ecx, 1581
LENA_VA, LENA_RAW = 0x140019000, None         # the stub's section; its file offset is read from the header

def loop1(x, cl):
    """the eight operations of the first loop, in the order the stub runs them"""
    x ^= 0xC1
    x = (x - 0xC0) & 0xFF
    x ^= 0xDE
    x = (x - 0x4A) & 0xFF
    x ^= cl
    x = ((x << 3) | (x >> 5)) & 0xFF          # rol al, 3
    x = ((x >> 1) | (x << 7)) & 0xFF          # ror al, 1
    return x ^ 0xFF                           # not al

def encrypt(va, plain):
    """the file bytes that the loop turns into the wanted bytes at address va"""
    out = bytearray()
    for i, want in enumerate(plain):
        cl = (COUNT - (va + i - START)) & 0xFF            # what the counter's low byte is when the loop gets here
        out.append(next(x for x in range(256) if loop1(x, cl) == want))
    return bytes(out)

def mov_byte(at, target, value):              # mov byte [target], value   (C6 05 distance value, 7 bytes)
    return b'\xC6\x05' + struct.pack('<i', target - (at + 7)) + bytes([value])

f = bytearray(open(sys.argv[1], 'rb').read())
pe = struct.unpack_from('<I', f, 0x3C)[0]
last = pe + 24 + struct.unpack_from('<H', f, pe + 20)[0] + 40 * (struct.unpack_from('<H', f, pe + 6)[0] - 1)
assert 0x140000000 + struct.unpack_from('<I', f, last + 12)[0] == LENA_VA
LENA_RAW = struct.unpack_from('<I', f, last + 20)[0]

AT = 0x140019038                              # where the second loop was: the program is unpacked when we get here
inline = mov_byte(AT, 0x1400011CA, 0x01)      # start registered
inline += mov_byte(AT + 7, 0x140001023, 0xEB) # skip the double check
inline += b'\xE9' + struct.pack('<i', 0x1400017F0 - (AT + 19))   # jmp OEP
o = LENA_RAW + AT - LENA_VA
f[o:o + len(inline)] = encrypt(AT, inline)
print('inline  ', inline.hex(' ').upper())
print('in file ', bytes(f[o:o + len(inline)]).hex(' ').upper())

f[-4:] = struct.pack('<I', zlib.crc32(bytes(f[:-4])))   # the stub compares the file's CRC32 with its last four bytes
open(sys.argv[2], 'wb').write(f)
