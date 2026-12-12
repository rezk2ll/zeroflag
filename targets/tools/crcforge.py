# usage: python crcforge.py file.exe OFFSET WANTED_CRC
# Overwrites four bytes at OFFSET (hex) so that the CRC32 of the whole file becomes WANTED_CRC (hex).
import sys, zlib

T = []
for n in range(256):
    c = n
    for _ in range(8): c = (c >> 1) ^ (0xEDB88320 if c & 1 else 0)
    T.append(c)
TOP = {T[i] >> 24: i for i in range(256)}                 # every table entry has a different top byte

def back(state, byte):
    """the CRC state before this byte was fed in"""
    i = TOP[state >> 24]
    return ((state ^ T[i]) << 8 | (i ^ byte)) & 0xFFFFFFFF

def forge(data, pos, want):
    a = zlib.crc32(data[:pos]) ^ 0xFFFFFFFF               # state when the four bytes are reached
    b = want ^ 0xFFFFFFFF                                 # state the CRC must end in
    for byte in reversed(data[pos + 4:]): b = back(b, byte)   # ...walked backwards to just after them
    for _ in range(4): b = back(b, 0)
    return (a ^ b).to_bytes(4, 'little')

if __name__ == '__main__':
    path, pos, want = sys.argv[1], int(sys.argv[2], 16), int(sys.argv[3], 16)
    f = bytearray(open(path, 'rb').read())
    seal = f.find(b'LENACRC1')
    if seal >= 0: keep = bytes(f[seal + 8:seal + 12]); f[seal + 8:seal + 12] = bytes(4)   # SpyGuard counts its stored CRC as zero
    f[pos:pos + 4] = forge(bytes(f), pos, want)
    assert zlib.crc32(f) == want
    if seal >= 0: f[seal + 8:seal + 12] = keep
    open(path, 'wb').write(f)
    print('bytes at %X are now %s' % (pos, f[pos:pos + 4].hex(' ').upper()))
