# Solution for the mission "Break a better VM": the keygen for vmlock64.exe.
import sys

M = 0xFFFFFFFF
rol = lambda v, n: ((v << n) | (v >> (32 - n))) & M
ror = lambda v, n: rol(v, 32 - n)


def name_hash(name):
    h = 0xC0FFEE11
    for i, c in enumerate(name.encode()):
        h = ((rol(h ^ c, 9) + i) * 0x045D9F3B) & M
    return h


def serial(name):
    h = name_hash(name)
    # (s0 * 10DCD + h) ^ rol(h, 13) == 5A17C3E1
    # undo the xor, undo the add, then undo the multiply with the inverse of 10DCD modulo 2**32
    s0 = (((0x5A17C3E1 ^ rol(h, 13)) - h) * pow(0x10DCD, -1, 1 << 32)) & M
    # rol(s1 ^ s0, 5) - h * 3 == s0
    s1 = ror((s0 + h * 3) & M, 5) ^ s0
    return '%08X-%08X' % (s0, s1)


if __name__ == '__main__':
    for n in sys.argv[1:] or ['kestrel', 'mov_eax', 'patchwork']:
        print(n, serial(n))
