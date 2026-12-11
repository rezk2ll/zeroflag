# ghost64.exe (mission "No imports, no strings"): the keygen.
#   python ghost64_keygen.py NAME
import sys, zlib

K = 0x6B10C5ED                                   # with a debug port of 0


def serial(name):
    h = zlib.crc32(name.upper().encode())        # RtlUpcaseUnicodeChar on every letter, then RtlComputeCrc32(0, ...)
    a = h ^ K
    b = ((((h << 11) | (h >> 21)) & 0xFFFFFFFF) * 0x01000193 + len(name) + K) & 0xFFFFFFFF
    return '%08X-%08X' % (a, b)


if __name__ == '__main__':
    print(serial(sys.argv[1]))
