"""A tiny educational packer for unpackme64.exe (lesson 20).
Encrypts the program's own code (from the start of .text up to the CRT's TLS callbacks, which
Windows runs before the entry point) with a rolling XOR, makes .text writable, and adds a section
.lena with a stub that decrypts it and jumps to the original entry point (OEP)."""
import struct, sys
p = sys.argv[1]
KEY, STEP = 0x4C, 0x15
b = bytearray(open(p, 'rb').read())
pe = struct.unpack_from('<I', b, 0x3c)[0]
opt = pe + 24
n = struct.unpack_from('<H', b, pe + 6)[0]
osz = struct.unpack_from('<H', b, pe + 20)[0]
base = struct.unpack_from('<Q', b, opt + 24)[0]
salign, falign = struct.unpack_from('<II', b, opt + 32)
oep = struct.unpack_from('<I', b, opt + 16)[0]
secs = []
for i in range(n):
    o = opt + osz + 40 * i
    vs, va, rs, ro = struct.unpack_from('<IIII', b, o + 8)
    secs.append((b[o:o + 8].rstrip(b'\0'), o, va, vs, ro, rs))
def off(rva):
    for nm, o, va, vs, ro, rs in secs:
        if va <= rva < va + rs: return ro + rva - va
# end of the region: the first TLS callback (they run before our stub, so they must stay plain)
tls_rva = struct.unpack_from('<I', b, opt + 112 + 9 * 8)[0]
cbs = struct.unpack_from('<Q', b, off(tls_rva) + 24)[0] - base
first_cb = struct.unpack_from('<Q', b, off(cbs))[0] - base
text = [s for s in secs if s[0] == b'.text'][0]
start, end = text[2], first_cb
assert start < oep < end, 'OEP outside the encrypted range'
k = KEY
for r in range(start, end):
    b[off(r)] ^= k; k = (k + STEP) & 0xFF
struct.pack_into('<I', b, text[1] + 36, 0xE0000020)          # .text: + WRITE
# the stub
last = secs[-1]
new_va = (last[2] + last[3] + salign - 1) // salign * salign
new_ro = (len(b) + falign - 1) // falign * falign
s = bytearray()
s += bytes([0x9C, 0x50, 0x51, 0x56])                         # pushfq / push rax / push rcx / push rsi
lea_at = len(s); s += b'\x48\x8D\x35' + struct.pack('<i', start - (new_va + lea_at + 7))   # lea rsi,[text]
s += b'\xB9' + struct.pack('<I', end - start)                # mov ecx, size
s += bytes([0xB0, KEY])                                      # mov al, key
s += bytes([0x30, 0x06, 0x04, STEP, 0x48, 0xFF, 0xC6, 0xFF, 0xC9, 0x75, 0xF5])  # xor [rsi],al / add al,step / inc rsi / dec ecx / jnz
s += bytes([0x5E, 0x59, 0x58, 0x9D])                         # pop rsi / pop rcx / pop rax / popfq
jmp_at = len(s); s += b'\xE9' + struct.pack('<i', oep - (new_va + jmp_at + 5))           # jmp OEP
raw = (len(s) + falign - 1) // falign * falign
hdr = opt + osz + 40 * n
assert hdr + 40 <= secs[0][4], 'no room for another section header'
b[hdr:hdr + 40] = struct.pack('<8sIIIIIIHHI', b'.lena', len(s), new_va, raw, new_ro, 0, 0, 0, 0, 0x60000020)
struct.pack_into('<H', b, pe + 6, n + 1)
struct.pack_into('<I', b, opt + 56, (new_va + len(s) + salign - 1) // salign * salign)   # SizeOfImage
struct.pack_into('<I', b, opt + 16, new_va)                                              # entry point -> stub
b += bytes(new_ro - len(b)) + s + bytes(raw - len(s))
open(p, 'wb').write(b)
print('packed: OEP', hex(base + oep), '| encrypted', hex(base + start), '-', hex(base + end), '| stub at', hex(base + new_va))
