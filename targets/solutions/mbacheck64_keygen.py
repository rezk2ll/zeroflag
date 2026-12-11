# Keygen for mbacheck64.exe (mission "Arithmetic that lies").
#   python mbacheck64_keygen.py NAME
import sys

M = 0xFFFFFFFF


def rol(v, n):
    return ((v << n) | (v >> (32 - n))) & M


def name_hash(name):
    h = 0x811C9DC5
    for c in name.encode('latin-1'):
        h = (rol(h ^ c, 11) * 0x01000193 + 0x9E37) & M
    return h


def serial(name):
    h = name_hash(name)
    # check 1: (a + h) ^ rol(h, 7) == 0DEFACED
    a = ((0x0DEFACED ^ rol(h, 7)) - h) & M
    # check 2: (b - a) + 2*h + 1337 == 5EC0DE42
    b = (0x5EC0DE42 - 0x1337 - 2 * h + a) & M
    return '%08X-%08X' % (a, b)


if __name__ == '__main__':
    if len(sys.argv) != 2 or not 3 <= len(sys.argv[1]) <= 32:
        sys.exit('usage: python mbacheck64_keygen.py NAME   (3 to 32 characters)')
    print(serial(sys.argv[1]))
