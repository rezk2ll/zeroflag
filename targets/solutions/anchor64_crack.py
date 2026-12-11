# Mission "Denuvo-style: bound to the machine": makes anchor64.exe believe every box is kestrel's.
#   python anchor64_crack.py anchor64.exe anchor64_crew.exe
# Each collector returns kestrel's hash, the late read in the export function gets kestrel's numbers,
# and the four guards get new expected checksums (the reseal from "Guards guarding guards").
import struct, sys
from anchor64_fp import HASHES, LATE_BUILD, CPU

COLLECTORS = [0x140001820, 0x140001920, 0x1400019A0, 0x140001A80, 0x140001B50]
LATE_IMUL, LATE_CPUID = 0x140002294, 0x1400022A0
TABLE = 0x13800                      # file offset of the guard table at 140016000
PARAMS = [(0x6A09E667, 5, 0x9E37), (0xBB67AE85, 7, 0x7F4A), (0x3C6EF372, 3, 0x1B87), (0xA54FF53A, 11, 0x85EB)]


def off(va):
    """file offset: .text is at 1000 / 400, .rdata at 10000 / EE00"""
    rva = va - 0x140000000 if va >= 0x140000000 else va
    return rva - 0x1000 + 0x400 if rva < 0x10000 else rva - 0x10000 + 0xEE00


def checksum(data, seed, rot, add):
    s = seed
    for b in data:
        s = (((s << rot) | (s >> (32 - rot))) & 0xFFFFFFFF) ^ b
        s = (s + add) & 0xFFFFFFFF
    return s


def patches():
    """the six patches as (address, bytes)"""
    out = [(va, b'\xB8' + struct.pack('<I', h) + b'\xC3') for va, h in zip(COLLECTORS, HASHES)]   # mov eax, hash / ret
    late = b'\x41\xB9' + struct.pack('<I', LATE_BUILD) + b'\x90' * 6                              # mov r9d, build * 9E3779B1
    late += b'\xB8' + struct.pack('<I', CPU) + b'\x90' * 4                                        # mov eax, cpu signature; no cpuid
    return out + [(LATE_IMUL, late)]


def reseal(data):
    data = bytearray(data)
    for k in range(4):
        rva, length, _ = struct.unpack_from('<III', data, TABLE + 12 * k)
        struct.pack_into('<I', data, TABLE + 12 * k + 8, checksum(data[off(rva):off(rva) + length], *PARAMS[k]))
    return bytes(data)


def crack(data, which=range(6), seal=True):
    data = bytearray(data)
    todo = patches()
    for i in which:
        va, code = todo[i]
        data[off(va):off(va) + len(code)] = code
    return reseal(data) if seal else bytes(data)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: python anchor64_crack.py IN.exe OUT.exe')
    open(sys.argv[2], 'wb').write(crack(open(sys.argv[1], 'rb').read()))
    print('six patches written, guards resealed')
