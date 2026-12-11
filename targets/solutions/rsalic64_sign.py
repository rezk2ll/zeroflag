# Solution for the mission "Why keygens died": make a licence with the crew key.
#   python rsalic64_sign.py NAME
# The licence only works in a program whose modulus was replaced with the crew's N.
import sys
from rsalic64_crewkey import D, N


def pad(name):
    """the 128-byte block the program builds for a name: 00 01 FF .. FF 00 name"""
    data = name.encode('latin-1')
    return int.from_bytes(b'\x00\x01' + b'\xff' * (125 - len(data)) + b'\x00' + data, 'big')


def licence(name):
    return '%0256X' % pow(pad(name), D, N)


if __name__ == '__main__':
    if len(sys.argv) != 2 or not 3 <= len(sys.argv[1]) <= 32:
        sys.exit('usage: python rsalic64_sign.py NAME   (3 to 32 characters)')
    print(licence(sys.argv[1]))
