# antidebug64.exe (mission "Debugger detected"): the keygen, and a model of what each check does to the key.
#   python antidebug64_keygen.py NAME
import sys

M = 0xFFFFFFFF
K0 = 0xB11C50F7                                    # the key when nothing is watching


def rol(v, n):
    return ((v << n) | (v >> (32 - n))) & M


def hash_name(name):
    h = 0x811C9DC5
    for c in name.encode('latin-1'):
        for r in range(64):
            h = ((h ^ c) * 0x01000193) & M
            h = (rol(h, 13) + r) & M
    return h


def key(flag=0, force=0, port=0, status=0xC0000353, flags=1, ms=0, drx=0):
    """the key after the seven quiet checks. The defaults are what a clean run sees."""
    k = K0
    k ^= ((flag & 0x70) * 0x01010101) & M          # 1 NtGlobalFlag
    k = (k + force * 0x9E3779B1) & M               # 2 heap ForceFlags
    k ^= rol(port & M, 7)                          # 3 ProcessDebugPort
    k = (k + (status ^ 0xC0000353) * 0x2545F491) & M   # 4 ProcessDebugObjectHandle
    k ^= ((flags ^ 1) * 0x7F4A7C15) & M            # 5 ProcessDebugFlags
    k = (k + (ms // 200) * 0xC2B2AE35) & M         # 7 the stopwatch (runs before 6)
    k ^= ((drx & M) * 0x85EBCA6B) & M              # 6 Dr0 ^ Dr1 ^ Dr2 ^ Dr3
    return k


def serial(name, k=K0):
    a = hash_name(name) ^ rol(k, 9)
    b = ((a * 0x9E3779B1) ^ (k + 0x7F4A7C15)) & M
    return '%08X-%08X' % (a, b)


if __name__ == '__main__':
    print(serial(sys.argv[1]))
