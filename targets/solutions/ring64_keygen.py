# ringwatch.sys (mission "Ring 0 is watching"): the keygen for the check inside the driver.
#   python ring64_keygen.py NAME        (3 to 31 letters)
import sys

M = 0xFFFFFFFF


def serial(name, debugged=False):
    """debugged=True gives the serial the driver wants while the process has a debugger attached"""
    k = 0x30C0FFEE ^ (0xD3B06000 if debugged else 0)
    h = 0x52494E47
    for c in name.encode('latin-1'):
        h = ((h + c) * 0x01000193) & M
        h ^= h >> 15
    rol9 = ((h << 9) | (h >> 23)) & M
    return '%08X-%08X' % (h ^ k, (rol9 + k * len(name)) & M)


if __name__ == '__main__':
    print(serial(sys.argv[1]))
