# Mission "Denuvo-style: bound to the machine": the six numbers BlinkNote Pro 5.0 computes on kestrel's box.
#   python anchor64_fp.py
# The values come from kestrel_box.txt. The hash is the loop at the end of every collector in anchor64.exe.
import struct

M = 0xFFFFFFFF
VENDOR, CPU = b'GenuineIntel', 0x000906EA
VOLUME = 0x7C3A91E4
COMPUTER = b'KESTREL-PC'
BUILD, MAJOR, MINOR = 19045, 10, 0
PROCESSORS = 12


def mix(seed, data):
    s = seed
    for b in data:
        s = ((s ^ b) * 0x01000193) & M
    return s ^ (s >> 15)


def rol(v, n):
    return ((v << n) | (v >> (32 - n))) & M


HASHES = [
    mix(0x811C9DC5, VENDOR + struct.pack('<I', CPU)),                 # 140001820: CPUID leaf 0 and leaf 1
    mix(0x1F3D5B79, struct.pack('<I', VOLUME)),                       # 140001920: GetVolumeInformationA
    mix(0x9747B28C, COMPUTER),                                        # 1400019A0: GetComputerNameA
    mix(0x2545F491, struct.pack('<III', BUILD, MAJOR, MINOR)),        # 140001A80: 7FFE0260, 7FFE026C, 7FFE0270
    mix(0x5BD1E995, struct.pack('<II', PROCESSORS, BUILD & 0xFFFF)),  # 140001B50: PEB+B8, PEB+120
]
LATE_BUILD = (BUILD * 0x9E3779B1) & M                                 # 140002294: imul r9d, [7FFE0260], 9E3779B1

if __name__ == '__main__':
    for name, h in zip(('cpu', 'volume', 'computer', 'kusd', 'peb'), HASHES):
        print('%-9s %08X' % (name, h))
    print('late      build * 9E3779B1 = %08X, cpu signature = %08X' % (LATE_BUILD, CPU))
