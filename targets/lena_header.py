"""lena_header.py: lesson 38's header trick. Usage:
   python lena_header.py file.exe
Puts the entry point at RVA 0, in the DOS header itself, as Lena's target had it. The two bytes
"MZ" (4D 5A) happen to be an x64 instruction: pop r10. So the header starts with
   4D 5A            pop r10        ; the return address, off the stack...
   41 52            push r10       ; ...and back on it
   E9 xx xx xx xx   jmp <old entry point>
which overwrites a few DOS header fields nobody uses any more (only e_magic and e_lfanew count).
A normal image maps its header read-only, so code there can't run. That's why the file is also
rewritten with a "low" alignment (SectionAlignment = FileAlignment = 0x200, every section at a file
offset equal to its RVA): Windows then maps the whole file in one piece, header included, readable,
writable and executable."""
import struct, sys
path = sys.argv[1]
b = bytearray(open(path, 'rb').read())
pe = struct.unpack_from('<I', b, 0x3c)[0]; opt = pe + 24
n = struct.unpack_from('<H', b, pe + 6)[0]; osz = struct.unpack_from('<H', b, pe + 20)[0]
ep = struct.unpack_from('<I', b, opt + 16)[0]
hsize = struct.unpack_from('<I', b, opt + 60)[0]
size = struct.unpack_from('<I', b, opt + 56)[0]
ALIGN = 0x200
out = bytearray(size)
out[:hsize] = b[:hsize]
for i in range(n):
    h = opt + osz + 40 * i
    vs, va, rs, ro = struct.unpack_from('<IIII', b, h + 8)
    out[va:va + rs] = b[ro:ro + rs][:size - va]
    raw = min((max(vs, rs) + ALIGN - 1) // ALIGN * ALIGN, size - va)
    struct.pack_into('<II', out, h + 16, raw, va)          # SizeOfRawData, PointerToRawData = RVA
struct.pack_into('<II', out, opt + 32, ALIGN, ALIGN)        # SectionAlignment, FileAlignment
struct.pack_into('<I', out, opt + 64, 0)                    # no checksum
code = bytes.fromhex('4D5A4152E9') + struct.pack('<i', ep - (4 + 5))
assert out[0:2] == b'MZ'
out[0:len(code)] = code
struct.pack_into('<I', out, opt + 16, 0)                    # AddressOfEntryPoint = 0
open(path, 'wb').write(out)
print('header trick:', path, '| entry point RVA 0 -> jmp', hex(ep), '| alignment', hex(ALIGN), '| size', hex(len(out)))
