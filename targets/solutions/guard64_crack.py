# Solution for the mission "Guards guarding guards": swap the key and take the whole guard web down.
#   python guard64_crack.py guard64.exe guard64_crew.exe
# Needs rsalic64_crewkey.py and rsalic64_vendor.py (from the mission "Why keygens died") next to it.
import sys
from rsalic64_crewkey import N as CREW_N
from rsalic64_vendor import N as VENDOR_N

TEXT_VA, TEXT_RAW = 0x140001000, 0x400                         # .text: virtual address and file offset
GUARDS = [0x140001000, 0x1400010E0, 0x1400011C0, 0x1400012A0]  # guard1 .. guard4
STUB = bytes.fromhex('31 C0 C3')                               # xor eax, eax / ret: "nothing changed"


def crack(data, guards=GUARDS):
    data = bytearray(data)
    old = VENDOR_N.to_bytes(128, 'little')
    assert data.count(old) == 1
    at = data.find(old)
    data[at:at + 128] = CREW_N.to_bytes(128, 'little')
    for va in guards:
        off = va - TEXT_VA + TEXT_RAW
        data[off:off + 3] = STUB
    return bytes(data)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: python guard64_crack.py IN.exe OUT.exe')
    open(sys.argv[2], 'wb').write(crack(open(sys.argv[1], 'rb').read()))
    print('key swapped, %d guards stubbed' % len(GUARDS))
