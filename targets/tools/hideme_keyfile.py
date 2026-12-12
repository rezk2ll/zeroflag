# usage: python hideme_keyfile.py "your name" [hideme64.key]
# Writes a keyfile for HideMe 64, for THIS computer. Put it next to hideme64.exe.
import ctypes, sys

k = ctypes.windll.kernel32
name = sys.argv[1].encode('ascii')
assert 1 <= len(name) <= 40

pc = ctypes.create_string_buffer(64); n = ctypes.c_ulong(64)
k.GetComputerNameA(pc, ctypes.byref(n))                   # the same two calls the program makes
serial = ctypes.c_ulong(0)
k.GetVolumeInformationA(b'C:\\', None, 0, ctypes.byref(serial), None, None, None, 0)

key = bytes(c ^ ((0x5A + i) & 0xFF) for i, c in enumerate(name))   # the name: byte i xor (5A + i)
key += bytes([0xCC ^ 0x3D])                               # F1: the marker the program searches for
key += pc.value[1:3]                                      # computer name, 2nd and 3rd character
key += bytes([(serial.value >> 16) & 0xFF, serial.value >> 24])    # volume serial of C:, 3rd and 4th byte
key += bytes.fromhex('66 C7 03 56 59 FF E3')              # mov word [rbx], 5956 / jmp rbx   (sum 3C1)

out = sys.argv[2] if len(sys.argv) > 2 else 'hideme64.key'
open(out, 'wb').write(key)
print('%s: %d bytes for "%s" on %s' % (out, len(key), name.decode(), pc.value.decode()))
