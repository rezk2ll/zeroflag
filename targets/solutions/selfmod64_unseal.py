# selfmod64.exe (mission "Code that changes itself"): a static unpacker. No debugger involved.
# Computes the key the way the program does, decrypts .blink in the file and switches the decryption off.
#   python selfmod64_unseal.py selfmod64.exe selfmod64_unsealed.exe
import struct, sys

M = 0xFFFFFFFF
rol = lambda x, s: ((x << s) | (x >> (32 - s))) & M

f = bytearray(open(sys.argv[1], 'rb').read())
STUB, STUB_LEN = 0x11E00, 0x105          # file offset and size of .stub  (VA 140017000)
BLINK, BLINK_LEN = 0x11C00, 0x94         # file offset and size of .blink (VA 140016000)

key = 0x5E1F0D00                          # selfsum, 140017080
for c in f[STUB:STUB + STUB_LEN]:
    key = (rol(key, 3) + c) & M
print('key %08X' % key)

for i in range(BLINK_LEN):                # crypt, 1400170C0
    f[BLINK + i] ^= ((key >> (8 * (i & 3))) + i * 0x3D) & 0xFF
assert f[BLINK:BLINK + 6] == bytes.fromhex('B811111111C3'), 'that did not decrypt to code'

f[STUB + 0x4C:STUB + 0x51] = b'\x90' * 5  # call crypt at 14001704C
f[STUB + 0x6C:STUB + 0x71] = b'\x90' * 5  # call crypt at 14001706C
open(sys.argv[2], 'wb').write(f)
print('written', sys.argv[2])
