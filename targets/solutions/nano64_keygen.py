# nano64.exe (mission "Nanomites"): the keygen, read off the check once the jumps are back.
#   python nano64_keygen.py NAME        (three letters or more)
import sys

M = 0xFFFFFFFF
rol = lambda v, n: ((v << n) | (v >> (32 - n))) & M


def serial(name):
    h, n = 0x4E414E30, 0
    for c in name.encode('latin-1'):
        if 0x61 <= c <= 0x7A:
            c -= 0x20                              # a..z become A..Z
        h = rol(((h ^ c) * 0x01000193) & M, 7)
        h = h ^ 0xDEADC0DE if n & 1 else (h + 0x5F3759DF) & M
        n += 1
    return '%08X-%08X' % (h ^ 0x0FFB10C5, ~(rol(h, 13) + n) & M)


if __name__ == '__main__':
    print(serial(sys.argv[1]))
