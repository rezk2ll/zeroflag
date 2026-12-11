# Keygen for opaque64.exe (mission "Opaque").
#   python opaque64_keygen.py NAME
import sys

M = 0xFFFFFFFF


def rol(v, n):
    return ((v << n) | (v >> (32 - n))) & M


def name_hash(name):
    h = 0x1509
    for c in name.encode('latin-1'):
        h = ((h * 33) ^ c) & M
    return h


def serial(name, trust_the_maths=False):
    h = name_hash(name)
    k = 0x1F2E3D4C
    # the branch that only looks opaque: a square is never 3 modulo 7 in maths, but this square wraps at 2**32
    if not trust_the_maths and ((h * h) & M) % 7 == 3:
        k = 0x7A69C0DE
    a = rol(h, 9) ^ k
    b = (a * 0x2545F491 + rol(h, 25)) & M
    return '%08X-%08X' % (a, b)


if __name__ == '__main__':
    if len(sys.argv) != 2 or not 3 <= len(sys.argv[1]) <= 32:
        sys.exit('usage: python opaque64_keygen.py NAME   (3 to 32 characters)')
    print(serial(sys.argv[1]))
