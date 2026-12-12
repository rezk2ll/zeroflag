# usage: python protector.py greets64.exe protected.exe [KEY STEP]      (KEY and STEP in hex, one byte each)
# A protector in sixty lines: encrypts the code section, adds a section with a 30-byte stub that decrypts it
# at start and jumps to the old entry point. No libraries: a PE file is a header and some tables.
import struct, sys

src, dst = sys.argv[1], sys.argv[2]
KEY, STEP = (int(sys.argv[3], 16), int(sys.argv[4], 16)) if len(sys.argv) > 4 else (0xA7, 0x1D)
b = bytearray(open(src, 'rb').read())
u16 = lambda o: struct.unpack_from('<H', b, o)[0]
u32 = lambda o: struct.unpack_from('<I', b, o)[0]
u64 = lambda o: struct.unpack_from('<Q', b, o)[0]

# ---- the headers
pe = u32(0x3C)                              # "PE\0\0"
count = u16(pe + 6)                         # number of sections
opt = pe + 24                               # optional header
table = opt + u16(pe + 20)                  # section table: 40 bytes per section
base, section_align, file_align = u64(opt + 24), u32(opt + 32), u32(opt + 36)
oep = u32(opt + 16)                         # entry point (RVA)
sections = [dict(hdr=table + 40 * i, vsize=u32(table + 40 * i + 8), rva=u32(table + 40 * i + 12),
                 rawsize=u32(table + 40 * i + 16), raw=u32(table + 40 * i + 20)) for i in range(count)]
text, last = sections[0], sections[-1]
offset_of = lambda rva: next(s['raw'] + rva - s['rva'] for s in sections if s['rva'] <= rva < s['rva'] + s['rawsize'])
align = lambda value, to: (value + to - 1) // to * to

# ---- TODO 1: encrypt the code. byte i is XORed with (KEY + i * STEP) mod 256
size = min(text['vsize'], text['rawsize'])
for i in range(size):
    b[text['raw'] + i] ^= (KEY + i * STEP) & 0xFF

# ---- TODO 2: the stub is going to write into the code section, so it must be writable (flag 80000000h)
struct.pack_into('<I', b, text['hdr'] + 36, u32(text['hdr'] + 36) | 0x80000000)

# ---- TODO 3: nothing may run before the stub. TLS callbacks do: Windows calls them before the entry point,
# and they are in the code we just encrypted. Empty the list (data directory 9 -> +18h: pointer to the callbacks)
tls_rva = u32(opt + 112 + 9 * 8)
if tls_rva:
    callbacks = u64(offset_of(tls_rva) + 24)
    if callbacks: struct.pack_into('<Q', b, offset_of(callbacks - base), 0)

# ---- TODO 4: the stub, in a section of its own, and the entry point on it
stub_rva = align(last['rva'] + last['vsize'], section_align)
stub_raw = align(len(b), file_align)
stub = bytes([0x48, 0x8D, 0x15]) + struct.pack('<i', text['rva'] - (stub_rva + 7))      # lea rdx, [code]
stub += bytes([0xB9]) + struct.pack('<I', size)                                        # mov ecx, size
stub += bytes([0xB0, KEY])                                                             # mov al, KEY
stub += bytes([0x30, 0x02])                                                            # again: xor [rdx], al
stub += bytes([0x04, STEP])                                                            # add al, STEP
stub += bytes([0x48, 0xFF, 0xC2])                                                      # inc rdx
stub += bytes([0xFF, 0xC9])                                                            # dec ecx
stub += bytes([0x75, 0xF5])                                                            # jnz again
stub += bytes([0xE9]) + struct.pack('<i', oep - (stub_rva + 30))                       # jmp old entry point
assert table + 40 * (count + 1) <= u32(opt + 60), 'no room in the headers for one more section'
b += bytes(stub_raw - len(b)) + stub + bytes(file_align - len(stub))
struct.pack_into('<8sIIIIIIHHI', b, table + 40 * count, b'.crew', len(stub), stub_rva, file_align, stub_raw, 0, 0, 0, 0, 0x60000020)
struct.pack_into('<H', b, pe + 6, count + 1)                                           # one more section
struct.pack_into('<I', b, opt + 56, align(stub_rva + len(stub), section_align))        # SizeOfImage
struct.pack_into('<I', b, opt + 16, stub_rva)                                          # entry point = the stub

open(dst, 'wb').write(b)
print('%s: code %X..%X encrypted with key %02X step %02X, stub at %X, old entry point %X' %
      (dst, base + text['rva'], base + text['rva'] + size, KEY, STEP, base + stub_rva, base + oep))
