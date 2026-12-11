# Solution for the mission "Break a VM": the keygen for vmcrack64.exe, from the disassembled bytecode.
import sys

M = 0xFFFFFFFF
rol = lambda v, n: ((v << n) | (v >> (32 - n))) & M
ror = lambda v, n: rol(v, 32 - n)


def serial(name):
    h = 0x5EED1234
    for i, c in enumerate(name.encode()):
        h ^= c
        h = rol(h, 5)
        h = (h * 0x01000193) & M
        h = (h + i) & M
    # the VM wants: rol(s0 ^ h, 7) + 0x1337C0DE == h * 0x9E3779B1     -> undo it from the right
    s0 = ror((h * 0x9E3779B1 - 0x1337C0DE) & M, 7) ^ h
    # and:           (s1 - s0) ^ rol(h, 11) == 0x7A69F00D
    s1 = ((0x7A69F00D ^ rol(h, 11)) + s0) & M
    return '%08X-%08X' % (s0, s1)


if __name__ == '__main__':
    for n in sys.argv[1:] or ['kestrel', 'mov_eax', 'patchwork']:
        print(n, serial(n))
