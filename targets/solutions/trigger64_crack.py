# Mission "Triggers": one crack for all fifty triggers.
#   python trigger64_crack.py trigger64.exe trigger64_crew.exe
# The triggers compare the licence bytes with the name hash. Both are made once, at start, by two functions.
# Replace both functions: they now write the bytes of a pair that is known to match (kestrel and his licence).
import struct, sys

NAME_HASH, DECODE = 0x140002DD0, 0x140002E40
# dumped from the running program with kestrel's genuine licence: 16 bytes at 140016080 and at 140016070
NH = bytes.fromhex('19CAC2BC4F5B4ACB0CDF807116719CB6')
KEY = bytes.fromhex('A985DB6B2BF0304CF2AEF304DFF5D500')


def off(va):
    return va - 0x140001000 + 0x400


def stub(sixteen, returns_one):
    """mov rax, first 8 bytes / mov [rdx], rax / mov rax, last 8 bytes / mov [rdx+8], rax / (mov eax, 1) / ret"""
    code = b'\x48\xB8' + sixteen[:8] + b'\x48\x89\x02' + b'\x48\xB8' + sixteen[8:] + b'\x48\x89\x42\x08'
    return code + (b'\xB8\x01\x00\x00\x00' if returns_one else b'') + b'\xC3'


def crack(data):
    data = bytearray(data)
    for va, code in ((NAME_HASH, stub(NH, False)), (DECODE, stub(KEY, True))):
        data[off(va):off(va) + len(code)] = code
    return bytes(data)


def naive(data):
    """what patchwork shipped first: the two jumps of the visible check, gone"""
    data = bytearray(data)
    data[off(0x140002FB3):off(0x140002FB3) + 6] = b'\x90' * 6
    data[off(0x140002FE0):off(0x140002FE0) + 2] = b'\x90' * 2
    return bytes(data)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: python trigger64_crack.py IN.exe OUT.exe')
    open(sys.argv[2], 'wb').write(crack(open(sys.argv[1], 'rb').read()))
    print('name_hash and decode replaced')
