# Mission "Triggers": one crack for all fifty triggers.
#   python trigger64_crack.py trigger64.exe trigger64_crew.exe
# The triggers compare the licence bytes with the name hash. Both are made once, at start, by two functions.
# Replace both functions: they now write the bytes of a pair that is known to match (kestrel and his licence).
import struct, sys

NAME_HASH, DECODE = 0x140002DD0, 0x140002E40
# dumped from the running program with kestrel's genuine licence: 16 bytes at 140016080 and at 140016070
NH = bytes.fromhex('00' * 16)       # TODO: your dump
KEY = bytes.fromhex('00' * 16)      # TODO: your dump


def off(va):
    return va - 0x140001000 + 0x400


def stub(sixteen, returns_one):
    """TODO: the machine code of
         mov rax, <first 8 bytes>      48 B8 + 8 bytes
         mov [rdx], rax                48 89 02
         mov rax, <last 8 bytes>       48 B8 + 8 bytes
         mov [rdx+8], rax              48 89 42 08
         mov eax, 1                    B8 01 00 00 00     (only if returns_one)
         ret                           C3"""
    raise NotImplementedError


def crack(data):
    data = bytearray(data)
    for va, code in ((NAME_HASH, stub(NH, False)), (DECODE, stub(KEY, True))):
        data[off(va):off(va) + len(code)] = code
    return bytes(data)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: python trigger64_crack.py IN.exe OUT.exe')
    open(sys.argv[2], 'wb').write(crack(open(sys.argv[1], 'rb').read()))
    print('name_hash and decode replaced')
