"""lena_compact.py: a second packer, in the style of PECompact 2 (lesson 32). Usage:
   python lena_compact.py file.exe
Encrypts .text (rolling XOR), leaves the imports to Windows, moves the TLS callbacks into the stub,
and adds section .lcmp with the stub from src/stub/compact_stub.o (assembled by build.sh).
The stub fills its section in the file exactly: there are no spare zero bytes at its end. In memory
the section is 0x200 bytes longer (work space), so the debugger shows zeros there that the file hasn't got.
A DLL (lesson 39) gets the stub from src/stub/compact_dll.o: it unpacks once, passes DllMain's arguments
on, and checks the packed code first. The DLL must have a variable marked "LENACRC!" for the verdict."""
import struct, sys
path = sys.argv[1]
KEY = 0x5A17C3E1
b = bytearray(open(path, 'rb').read())
pe = struct.unpack_from('<I', b, 0x3c)[0]; opt = pe + 24
n = struct.unpack_from('<H', b, pe + 6)[0]; osz = struct.unpack_from('<H', b, pe + 20)[0]
base = struct.unpack_from('<Q', b, opt + 24)[0]
salign, falign = struct.unpack_from('<II', b, opt + 32)
oep = struct.unpack_from('<I', b, opt + 16)[0]
DD = opt + 112
secs = []
for i in range(n):
    o = opt + osz + 40 * i
    vs, va, rs, ro = struct.unpack_from('<IIII', b, o + 8)
    secs.append(dict(name=b[o:o + 8].rstrip(b'\0'), hdr=o, va=va, vs=vs, ro=ro, rs=rs))
def off(rva):
    for s in secs:
        if s['va'] <= rva < s['va'] + s['rs']: return s['ro'] + rva - s['va']
    raise ValueError(hex(rva))
text = [s for s in secs if s['name'] == b'.text'][0]
is_dll = bool(struct.unpack_from('<H', b, pe + 22)[0] & 0x2000)
# ---- the stub, out of the COFF object
o = open('src/stub/compact_dll.o' if is_dll else 'src/stub/compact_stub.o', 'rb').read()
nsec = struct.unpack_from('<H', o, 2)[0]
for i in range(nsec):
    h = 20 + 40 * i
    if o[h:h + 8].rstrip(b'\0') == b'.text':
        size, ptr = struct.unpack_from('<II', o, h + 16); nrel = struct.unpack_from('<H', o, h + 32)[0]
        assert nrel == 0, 'the stub must not need relocations'
        stub = bytearray(o[ptr:ptr + size])
assert stub[:2] == b'\x48\xB8' and stub[10:12] == b'\xFF\xE0'
FILL = 12
data = stub.index(b'LCMPDATA')
extra = (-len(stub)) % falign
stub = stub[:FILL] + bytes([0xA5]) * extra + stub[FILL:]
data += extra
main = data + 8 + 8 * (11 if is_dll else 8)
# ---- TLS callbacks: the stub calls them after decrypting
tls = []
trva = struct.unpack_from('<I', b, DD + 9 * 8)[0]
if trva:
    cba = struct.unpack_from('<Q', b, off(trva) + 24)[0] - base
    while True:
        c = struct.unpack_from('<Q', b, off(cba + 8 * len(tls)))[0]
        if not c: break
        tls.append(c)
    struct.pack_into('<Q', b, off(cba), 0)
assert len(tls) <= 4
# ---- encrypt .text
k = KEY
for r in range(text['va'], text['va'] + text['vs']):
    b[off(r)] ^= k & 0xFF
    k = (((k << 5) | (k >> 27)) + 0x3C6EF35F) & 0xFFFFFFFF
struct.pack_into('<I', b, text['hdr'] + 36, 0xE0000020)
# ---- fill in the stub
last = secs[-1]
new_va = (last['va'] + last['vs'] + salign - 1) // salign * salign
struct.pack_into('<Q', stub, 2, base + new_va + main)
struct.pack_into('<QQQQ', stub, data + 8, base + text['va'], text['vs'], base + oep, base)
for i, t in enumerate(tls): struct.pack_into('<Q', stub, data + 40 + 8 * i, t)
if is_dll:
    # the checksum of .text as it is in memory, packed (beyond the raw data: zeros)
    to = off(text['va'])
    packed = bytes(b[to:to + min(text['vs'], text['rs'])]) + bytes(max(0, text['vs'] - text['rs']))
    h = 0x811C9DC5
    for c in packed: h = ((h ^ c) * 0x01000193) & 0xFFFFFFFF
    m = b.index(b'LENACRC!'); assert b.count(b'LENACRC!') == 1
    mrva = [s['va'] + m - s['ro'] for s in secs if s['ro'] <= m < s['ro'] + s['rs']][0]
    struct.pack_into('<QQ', stub, data + 72, h, base + mrva + 8)
    print('DLL mode: checksum of the packed .text %08X, verdict goes to %#x' % (h, base + mrva + 8))
ki = stub.index(struct.pack('<BI', 0xB8, 0x1E2D3C4B)); assert stub.count(struct.pack('<BI', 0xB8, 0x1E2D3C4B)) == 1
struct.pack_into('<I', stub, ki + 1, KEY)
# ---- add the section: raw size = the stub exactly, virtual size 0x200 more
new_ro = (len(b) + falign - 1) // falign * falign
vsz = len(stub) + 0x200
hdr = opt + osz + 40 * n
assert hdr + 40 <= secs[0]['ro'], 'no room for another section header'
b[hdr:hdr + 40] = struct.pack('<8sIIIIIIHHI', b'.lcmp', vsz, new_va, len(stub), new_ro, 0, 0, 0, 0, 0xE0000020)
struct.pack_into('<H', b, pe + 6, n + 1)
struct.pack_into('<I', b, opt + 56, (new_va + vsz + salign - 1) // salign * salign)
struct.pack_into('<I', b, opt + 16, new_va)
b += bytes(new_ro - len(b)) + stub
open(path, 'wb').write(b)
jmp = stub.index(b'\x5D\x5F\x5E\x5B\xFF\xE0') + 4
print('packed', path, '| OEP', hex(base + oep), '| stub', hex(base + new_va), '| main', hex(base + new_va + main),
      '| jmp rax', hex(base + new_va + jmp), '| raw end', hex(base + new_va + len(stub)), '| TLS', [hex(t) for t in tls])
