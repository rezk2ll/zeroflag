# Second solution for the mission "Guards guarding guards": leave the guards alive and give them new numbers.
#   python guard64_reseal.py guard64.exe guard64_crew.exe
# Swaps the key, then recomputes every guard's expected checksum the way the guards do it.
import struct, sys
from rsalic64_crewkey import N as CREW_N
from rsalic64_vendor import N as VENDOR_N

TABLE = 0x12400                      # file offset of the table at 140015000: four times (rva, length, expected)
PARAMS = [(0x6A09E667, 5, 0x9E37), (0xBB67AE85, 7, 0x7F4A), (0x3C6EF372, 3, 0x1B87), (0xA54FF53A, 11, 0x85EB)]   # seed, rotate, add


def checksum(data, seed, rot, add):
    s = seed
    for b in data:
        s = (((s << rot) | (s >> (32 - rot))) & 0xFFFFFFFF) ^ b
        s = (s + add) & 0xFFFFFFFF
    return s


def offset(rva):
    """file offset of an RVA: .text is at 1000 / 400, .rdata at F000 / DC00"""
    return rva - 0x1000 + 0x400 if rva < 0xF000 else rva - 0xF000 + 0xDC00


def reseal(data):
    data = bytearray(data)
    for k in range(4):
        rva, length, _ = struct.unpack_from('<III', data, TABLE + 12 * k)
        region = data[offset(rva):offset(rva) + length]
        struct.pack_into('<I', data, TABLE + 12 * k + 8, checksum(region, *PARAMS[k]))
    return bytes(data)


def crack(data):
    data = bytearray(data)
    old = VENDOR_N.to_bytes(128, 'little')
    at = data.find(old)
    data[at:at + 128] = CREW_N.to_bytes(128, 'little')
    return reseal(data)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: python guard64_reseal.py IN.exe OUT.exe')
    open(sys.argv[2], 'wb').write(crack(open(sys.argv[1], 'rb').read()))
    print('key swapped, table resealed')
