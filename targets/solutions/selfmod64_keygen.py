# selfmod64.exe (mission "Code that changes itself"): the keygen.
#   python selfmod64_keygen.py NAME        (3 to 31 letters)
import sys

M = 0xFFFFFFFF


def rol(x, s):
    s &= 31
    return ((x << s) | (x >> ((32 - s) & 31))) & M


def constant(n):
    """what the check writes over the 11111111 in "mov eax, 11111111" for a name of n letters"""
    return rol(0xC0DEF00D, n)


def serial(name):
    h = 0x5AFEC0DE
    for c in name.encode('latin-1'):
        h = (rol(h ^ c, 5) * 0x9E3779B1) & M
    k = constant(len(name))
    return '%08X-%08X' % (h ^ k, (rol(h, 13) + k) & M)


if __name__ == '__main__':
    print(serial(sys.argv[1]))
