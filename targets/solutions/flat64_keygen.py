# Keygen for flat64.exe (mission "Flattened").
#   python flat64_keygen.py NAME
import sys

M = 0xFFFFFFFF


def rol(v, n):
    return ((v << n) | (v >> (32 - n))) & M


def name_hash(name):
    h = 0x2F6B8A91
    for i, c in enumerate(name.encode('latin-1')):
        h = ((h ^ c) * 0x01000193) & M
        if i & 1:
            h = (rol(h, 5) + i) & M
        else:
            h ^= h >> 13
    return h


def serial(name):
    h = name_hash(name)
    a = rol(h, 7) ^ 0x0FF5E7ED
    b = ((a + h) * 0x9E3779B1) & M
    return '%08X-%08X' % (a, b)


if __name__ == '__main__':
    if len(sys.argv) != 2 or not 3 <= len(sys.argv[1]) <= 32:
        sys.exit('usage: python flat64_keygen.py NAME   (3 to 32 characters)')
    print(serial(sys.argv[1]))
