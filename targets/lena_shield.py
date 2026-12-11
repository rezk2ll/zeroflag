"""lena_shield.py: a protector in the style of MSLRH (lesson 37). Usage:
   python lena_shield.py file.exe
It packs nothing. It encrypts .text with a key made from a hash of its own stub, moves the TLS
callbacks into the stub, and adds section .shield with the stub from src/stub/shield_stub.o
(assembled by build.sh): junk code, RDTSC, exceptions + debug registers, layers, one-instance,
FindWindowA, OutputDebugStringA, NtQueryInformationProcess, SetUnhandledExceptionFilter, and two
hashes that lead to the OEP. The imports stay as they are: Windows fills them.
build.sh then compresses the result with lena_compact.py, as Lena's target was."""
import struct, sys
path = sys.argv[1]
KEY2, KEY3 = 0x5EC0DE37, 0x1A3B5C7D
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

# ---- the stub and its labels, out of the COFF object
o = open('src/stub/shield_stub.o', 'rb').read()
nsec = struct.unpack_from('<H', o, 2)[0]; symptr, nsym = struct.unpack_from('<II', o, 8)
for i in range(nsec):
    h = 20 + 40 * i
    if o[h:h + 8].rstrip(b'\0') == b'.text':
        size, ptr = struct.unpack_from('<II', o, h + 16); nrel = struct.unpack_from('<H', o, h + 32)[0]
        assert nrel == 0, 'the stub must not need relocations'
        stub = bytearray(o[ptr:ptr + size]); textsec = i + 1
strtab = symptr + 18 * nsym
sym = {}
i = 0
while i < nsym:
    e = symptr + 18 * i
    nm = o[e:e + 8]
    if nm[:4] == b'\0\0\0\0':
        s = strtab + struct.unpack_from('<I', nm, 4)[0]; nm = o[s:o.index(b'\0', s)]
    else: nm = nm.rstrip(b'\0')
    val, secn = struct.unpack_from('<Ih', o, e + 8)
    if secn == textsec: sym[nm.decode()] = val
    i += 1 + o[e + 17]
need = ['start', 'l2_start', 'l2_end', 'l3_start', 'l3_end', 'hash_end', 'DATA', 'tail', 'k2_imm', 'k3_imm', 'stub_end']
assert all(k in sym for k in need), [k for k in need if k not in sym]
S = sym
assert S['start'] == 0 and S['hash_end'] % 4 == 0 and S['tail'] % 0x1000 == 0
assert stub[S['DATA']:S['DATA'] + 8] == b'LSHDDATA'
D = S['DATA']
# the data offsets the code uses, checked against the labels
src = open('src/stub/shield_stub.S').read()
import re
for name, val in re.findall(r'\.set O_(\w+), 0x([0-9A-F]+)', src):
    if name in S: assert S[name] - D == int(val, 16), (name, hex(S[name] - D), val)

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

# ---- fill in the stub
assert stub[S['k2_imm']] == 0xBA and stub[S['k3_imm']] == 0xBA
struct.pack_into('<I', stub, S['k2_imm'] + 1, KEY2)
struct.pack_into('<I', stub, S['k3_imm'] + 1, KEY3)
tdw = text['vs'] // 4
struct.pack_into('<QQ', stub, D + 8, base + text['va'], tdw)
for i, t in enumerate(tls): struct.pack_into('<Q', stub, D + 0x20 + 8 * i, t)
# hash 1: the stub's code, as it is when every layer is decrypted
h1 = sum(struct.unpack_from('<%dI' % (S['hash_end'] // 4), stub, 0)) & 0xFFFFFFFF
# hash 2 + encryption of .text with hash 1
k = h1; h2 = 0
to = off(text['va'])
for i in range(tdw):
    p = struct.unpack_from('<I', b, to + 4 * i)[0]
    struct.pack_into('<I', b, to + 4 * i, p ^ k)
    h2 = (h2 + p) & 0xFFFFFFFF
    k = ((k << 1) | (k >> 31)) & 0xFFFFFFFF
delta = (oep - (h2 - h1)) & 0xFFFFFFFF
struct.pack_into('<Q', stub, D + 0x18, delta)
struct.pack_into('<I', b, text['hdr'] + 36, 0xE0000020)
# ---- encrypt the layers (layer 3 first: its key loop sits in layer 2)
def layer3(lo, hi, key):
    nn = hi - lo; k = key
    for i in range(nn):
        stub[lo + i] ^= k & 0xFF
        k = ((k >> 7) | (k << 25)) & 0xFFFFFFFF
        k ^= nn - i
def layer2(lo, hi, key):
    nn = hi - lo; k = key
    for i in range(nn):
        stub[lo + i] ^= k & 0xFF
        k = (((k << 3) | (k >> 29)) + (nn - i)) & 0xFFFFFFFF
layer3(S['l3_start'], S['l3_end'], KEY3)
layer2(S['l2_start'], S['l2_end'], KEY2)

# ---- add the section
last = secs[-1]
new_va = (last['va'] + last['vs'] + salign - 1) // salign * salign
new_ro = (len(b) + falign - 1) // falign * falign
rawsz = (len(stub) + falign - 1) // falign * falign
stub += bytes(rawsz - len(stub))
hdr = opt + osz + 40 * n
assert hdr + 40 <= secs[0]['ro'], 'no room for another section header'
b[hdr:hdr + 40] = struct.pack('<8sIIIIIIHHI', b'.shield', len(stub), new_va, rawsz, new_ro, 0, 0, 0, 0, 0xE0000020)
struct.pack_into('<H', b, pe + 6, n + 1)
struct.pack_into('<I', b, opt + 56, (new_va + len(stub) + salign - 1) // salign * salign)
struct.pack_into('<I', b, opt + 16, new_va)
b += bytes(new_ro - len(b)) + stub
open(path, 'wb').write(b)
V = lambda name: hex(base + new_va + S[name])
print('shielded', path, '| OEP', hex(base + oep), '| EP', V('start'), '| layer 2', V('l2_start'), '-', V('l2_end'),
      '| layer 3', V('l3_start'), '-', V('l3_end'), '| final', V('l3_end'), '| hash end', V('hash_end'),
      '| data', V('DATA'), '| tail', V('tail'), '| hash1 %08X hash2 %08X delta %08X' % (h1, h2, delta), '| TLS', [hex(t) for t in tls])
