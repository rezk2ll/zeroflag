# selfmod64.exe (mission "Code that changes itself"): encrypts the section .blink in the built file.
# The key is a checksum of the section .stub, exactly as the program computes it at run time.
#   python seal_selfmod64.py bin/selfmod64.exe        (after noaslr.py)
import struct, sys

M = 0xFFFFFFFF


def rol(x, s):
    s &= 31
    return ((x << s) | (x >> ((32 - s) & 31))) & M


def selfsum(data):
    s = 0x5E1F0D00
    for c in data:
        s = (rol(s, 3) + c) & M
    return s


def crypt(data, key):
    return bytes(c ^ (((key >> (8 * (i & 3))) + i * 0x3D) & 0xFF) for i, c in enumerate(data))


def sections(f):
    pe = struct.unpack_from('<I', f, 0x3C)[0]
    n = struct.unpack_from('<H', f, pe + 6)[0]
    first = pe + 24 + struct.unpack_from('<H', f, pe + 20)[0]
    out = {}
    for i in range(n):
        o = first + 40 * i
        vs, va, rs, ro = struct.unpack_from('<IIII', f, o + 8)
        out[bytes(f[o:o + 8]).rstrip(b'\0').decode()] = (o, va, vs, ro)
    return out


if __name__ == '__main__':
    p = sys.argv[1]
    f = bytearray(open(p, 'rb').read())
    at = f.find(b'SMCLAY01')
    assert at >= 0 and f.count(b'SMCLAY01') == 1, 'layout record not found, or sealed twice'
    s = sections(f)
    (_, stub_va, stub_len, stub_ro), (bo, blink_va, blink_len, blink_ro) = s['.stub'], s['.blink']
    struct.pack_into('<IIII', f, at + 8, stub_va, stub_len, blink_va, blink_len)
    f[at:at + 8] = bytes(8)
    key = selfsum(f[stub_ro:stub_ro + stub_len])
    f[blink_ro:blink_ro + blink_len] = crypt(f[blink_ro:blink_ro + blink_len], key)
    struct.pack_into('<I', f, bo + 36, 0xE0000020)          # code, execute, read, WRITE
    open(p, 'wb').write(f)
    print('%s: .stub %X bytes at %X, key %08X; .blink %X bytes at %X encrypted' % (p, stub_len, 0x140000000 + stub_va, key, blink_len, 0x140000000 + blink_va))
