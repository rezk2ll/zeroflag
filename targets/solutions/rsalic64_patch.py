# Solution for the mission "Why keygens died": replace the vendor's modulus with the crew's.
#   python rsalic64_patch.py rsalic64.exe rsalic64_crew.exe
import sys
from rsalic64_crewkey import N as CREW_N
from rsalic64_vendor import N as VENDOR_N


def patch(data):
    old = VENDOR_N.to_bytes(128, 'little')          # the program stores the number lowest byte first
    new = CREW_N.to_bytes(128, 'little')
    if data.count(old) != 1:
        raise SystemExit('the vendor modulus must be in the file exactly once, found %d' % data.count(old))
    at = data.find(old)
    return data[:at] + new + data[at + 128:], at


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: python rsalic64_patch.py IN.exe OUT.exe')
    out, at = patch(open(sys.argv[1], 'rb').read())
    open(sys.argv[2], 'wb').write(out)
    print('modulus replaced at file offset %X' % at)
