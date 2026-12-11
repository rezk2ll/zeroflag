"""lena_poly: a polymorphic protector (lesson 35). Usage:
   python lena_poly.py file.exe [seed]
What it does to the program (like lena_protect.py "imports"):
   encrypts .text (rolling XOR), removes the import table (the stub fills the IAT), moves the TLS callbacks
   into the stub, adds section .lena with the stub and points the entry point at it.
What is new, the stub is wrapped in machine code made here, different for every seed ("polymorphic"):
   A   at the entry point: a decryption loop (lodsb / some sub, add, xor, rol, ror, not, neg, also with the
       down-counting CL, mixed with junk / stosb / loop). It decrypts everything after itself.
   B0  calls the C part (src/stub/stub4.exe: decrypts the program, fills the IAT, checks the CRC32 of the
       file, calls the TLS callbacks, looks up AddVectoredExceptionHandler). Then on into C.
   C   a second, different decryption loop: it decrypts D (the "jump to the OEP").
   D   installs the exception handler H, then two loops that wipe the stub: everything above D, and everything below H. Then a jump into the wiped
       code: an access violation (write to 0).
   H   the exception handler: an access violation inside the stub -> RIP = OEP.
   The file's CRC32 is appended to the file (its last four bytes)."""
import struct, sys, random, zlib, capstone
path = sys.argv[1]
seed = int(sys.argv[2]) if len(sys.argv) > 2 else 35
rnd = random.Random(seed)
KEY, STEP = 0x6B, 0x1D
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
def cstr(rva):
    o = off(rva); return bytes(b[o:b.index(0, o)])
text = [s for s in secs if s['name'] == b'.text'][0]
# ---- imports: the stub fills the IAT
imports = bytearray()
irva = struct.unpack_from('<I', b, DD + 8)[0]
d = irva
while True:
    oft, _, _, name, ft = struct.unpack_from('<IIIII', b, off(d))
    if not name: break
    imports += cstr(name) + b'\0'
    j = 0
    while True:
        th = struct.unpack_from('<Q', b, off((oft or ft) + 8 * j))[0]
        if not th: break
        assert not th >> 63, 'import by ordinal not supported'
        imports += struct.pack('<I', ft + 8 * j) + cstr(th + 2) + b'\0'
        struct.pack_into('<Q', b, off(ft + 8 * j), 0)
        j += 1
    imports += struct.pack('<I', 0)
    b[off(d):off(d) + 20] = bytes(20)
    d += 20
imports += b'\0'
struct.pack_into('<II', b, DD + 8, 0, 0)
struct.pack_into('<II', b, DD + 12 * 8, 0, 0)
for s in secs:
    if s['name'] == b'.rdata': struct.pack_into('<I', b, s['hdr'] + 36, 0xC0000040)
# ---- TLS callbacks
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
    b[off(r)] ^= k; k = (k + STEP) & 0xFF
struct.pack_into('<I', b, text['hdr'] + 36, 0xE0000020)

# ---- the C part of the stub
st = open('src/stub/stub4.exe', 'rb').read()
spe = struct.unpack_from('<I', st, 0x3c)[0]
svs, sva, srs, sro = struct.unpack_from('<IIII', st, spe + 24 + 240 + 8)
assert struct.unpack_from('<I', st, spe + 24 + 16)[0] == sva, 'stub_main must be first'
cpart = bytearray(st[sro:sro + svs])
md = capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_64); md.detail = True
for i in md.disasm(bytes(cpart), 0x1000):
    if 'rip' in i.op_str and i.disp and not 0x1000 <= i.address + i.size + i.disp < 0x1000 + len(cpart):
        raise SystemExit('the stub refers to %#x, outside its code: rebuild it without vectorizing' % (i.address + i.size + i.disp))
cfg = cpart.index(b'LENAPLY!')

# ---- the polymorphic loops
OPS = {  # name: (bytes, inverse)
    'add': (lambda v: b'\x04' + bytes([v]), 'sub'), 'sub': (lambda v: b'\x2C' + bytes([v]), 'add'),
    'xor': (lambda v: b'\x34' + bytes([v]), 'xor'),
    'rol': (lambda v: b'\xC0\xC0' + bytes([v]), 'ror'), 'ror': (lambda v: b'\xC0\xC8' + bytes([v]), 'rol'),
    'addcl': (lambda v: b'\x00\xC8', 'subcl'), 'subcl': (lambda v: b'\x28\xC8', 'addcl'),
    'xorcl': (lambda v: b'\x30\xC8', 'xorcl'),
    'not': (lambda v: b'\xF6\xD0', 'not'), 'neg': (lambda v: b'\xF6\xD8', 'neg')}
JUNK = [b'\xF8', b'\xF9', b'\xF5', b'\x90', b'\xEB\x00']   # clc, stc, cmc, nop, jmp $+2
def make_ops():
    ops = []
    names = ['add', 'sub', 'xor', 'rol', 'ror', 'not', 'neg']
    for _ in range(rnd.randint(5, 7)):
        nm = rnd.choice(names)
        v = rnd.randint(1, 7) if nm in ('rol', 'ror') else rnd.randint(1, 255)
        ops.append((nm, v))
    ops.insert(rnd.randint(0, len(ops)), (rnd.choice(['addcl', 'subcl', 'xorcl']), 0))
    return ops
def apply(nm, v, a, cl):
    if nm == 'add': return (a + v) & 0xFF
    if nm == 'sub': return (a - v) & 0xFF
    if nm == 'xor': return a ^ v
    if nm == 'rol': return ((a << v) | (a >> (8 - v))) & 0xFF
    if nm == 'ror': return ((a >> v) | (a << (8 - v))) & 0xFF
    if nm == 'addcl': return (a + cl) & 0xFF
    if nm == 'subcl': return (a - cl) & 0xFF
    if nm == 'xorcl': return a ^ cl
    if nm == 'not': return a ^ 0xFF
    if nm == 'neg': return (-a) & 0xFF
def body(ops):                                       # lodsb / ops with junk in between / stosb
    out = b'\xAC'
    for nm, v in ops:
        if rnd.random() < 0.45: out += rnd.choice(JUNK)
        out += OPS[nm][0](v)
    return out + b'\xAA'
def decrypt(ops, data):
    n = len(data); return bytes(_dec(ops, x, (n - i) & 0xFF) for i, x in enumerate(data))
def _dec(ops, a, cl):
    for nm, v in ops: a = apply(nm, v, a, cl)
    return a
def encrypt(ops, data):                             # the same loop, backwards, with the opposite operations
    n = len(data); out = bytearray()
    for i, a in enumerate(data):
        cl = (n - i) & 0xFF
        for nm, v in reversed(ops): a = apply(OPS[nm][1], v, a, cl)
        out.append(a)
    return bytes(out)
ops1, ops2 = make_ops(), make_ops()
body1, body2 = body(ops1), body(ops2)
rel = lambda frm, to: struct.pack('<i', to - frm)

# layout (offsets in the section): A | B0 | C | D (+H) | cpart
A_len = 1 + 7 + 3 + 5 + len(body1) + 2
B0 = A_len
C = B0 + 4 + 5 + 4
C_len = 7 + 3 + 5 + len(body2) + 2
D = C + C_len
D_code_len = 4 + 7 + 5 + 6 + 4 + 2 + 7 + 5 + 9 + 7 + 5 + 9 + 5
H = D + D_code_len
H_len = 3 + 6 + 2 + 4 + 7 + 3 + 2 + 7 + 3 + 2 + 4 + 7 + 7 + 5 + 1 + 2 + 1
CP = (H + H_len + 15) // 16 * 16
END = CP + len(cpart)
new_va = (secs[-1]['va'] + secs[-1]['vs'] + salign - 1) // salign * salign
OEP = oep - new_va                                   # the OEP, as an offset from the section

s = bytearray(END)
# A: cld / lea rsi,[B0] / mov rdi,rsi / mov ecx,N1 / L1: body / loop L1
N1 = END - B0
a = b'\xFC' + b'\x48\x8D\x35' + rel(8, B0) + b'\x48\x89\xF7' + b'\xB9' + struct.pack('<I', N1)
L1 = len(a); a += body1; a += b'\xE2' + bytes([(L1 - (len(a) + 2)) & 0xFF])
assert len(a) == A_len and L1 - A_len >= -128
s[0:A_len] = a
# B0: sub rsp,28h / call cpart / add rsp,28h
s[B0:C] = b'\x48\x83\xEC\x28' + b'\xE8' + rel(B0 + 9, CP) + b'\x48\x83\xC4\x28'
# C: lea rsi,[D] / mov rdi,rsi / mov ecx,N2 / L2: body / loop L2
N2 = H + H_len - D
c = b'\x48\x8D\x35' + rel(C + 7, D) + b'\x48\x89\xF7' + b'\xB9' + struct.pack('<I', N2)
L2 = len(c); c += body2; c += b'\xE2' + bytes([(L2 - (len(c) + 2)) & 0xFF])
assert len(c) == C_len
s[C:D] = c
# D: sub rsp,28h / lea rdx,[H] / mov ecx,1 / call [CFG.aveh] / add rsp,28h      (AddVectoredExceptionHandler(1, H))
#    xor eax,eax / lea rdi,[0] / mov ecx,D / E1: mov [rdi],al / inc rdi / dec ecx / jnz E1
#    lea rdi,[CP] / mov ecx,END-CP / E2: (same) / jmp B0
AVEH = CP + cfg + 32
dd = b'\x48\x83\xEC\x28' + b'\x48\x8D\x15' + rel(D + 11, H) + b'\xB9\x01\x00\x00\x00'
dd += b'\xFF\x15' + rel(D + 22, AVEH) + b'\x48\x83\xC4\x28'
dd += b'\x31\xC0' + b'\x48\x8D\x3D' + rel(D + len(dd) + 9, 0) + b'\xB9' + struct.pack('<I', D)
dd += b'\x88\x07\x48\xFF\xC7\xFF\xC9\x75\xF7'
dd += b'\x48\x8D\x3D' + rel(D + len(dd) + 7, CP) + b'\xB9' + struct.pack('<I', END - CP)
dd += b'\x88\x07\x48\xFF\xC7\xFF\xC9\x75\xF7'
dd += b'\xE9' + rel(D + len(dd) + 5, B0)
assert len(dd) == D_code_len
s[D:H] = dd
# H: the exception handler (rcx = EXCEPTION_POINTERS)
h = b'\x48\x8B\x01'                                  # mov rax,[rcx]          ExceptionRecord
h += b'\x81\x38\x05\x00\x00\xC0'                     # cmp dword [rax],C0000005h
h += b'\x75\x00'                                     # jne no (filled in below)
j1 = len(h) - 1
h += b'\x48\x8B\x50\x10'                             # mov rdx,[rax+10h]      ExceptionAddress
h += b'\x4C\x8D\x05' + rel(H + len(h) + 7, 0)        # lea r8,[section start]
h += b'\x4C\x39\xC2' + b'\x72\x00'; j2 = len(h) - 1  # cmp rdx,r8 / jb no
h += b'\x4C\x8D\x05' + rel(H + len(h) + 7, END)      # lea r8,[section end]
h += b'\x4C\x39\xC2' + b'\x73\x00'; j3 = len(h) - 1  # cmp rdx,r8 / jae no
h += b'\x48\x8B\x41\x08'                             # mov rax,[rcx+8]        ContextRecord
h += b'\x48\x8D\x15' + rel(H + len(h) + 7, OEP)      # lea rdx,[OEP]
h += b'\x48\x89\x90\xF8\x00\x00\x00'                 # mov [rax+0F8h],rdx     CONTEXT.Rip = OEP
h += b'\xB8\xFF\xFF\xFF\xFF\xC3'                     # mov eax,-1 / ret       EXCEPTION_CONTINUE_EXECUTION
no = len(h)
h += b'\x31\xC0\xC3'                                 # no: xor eax,eax / ret  EXCEPTION_CONTINUE_SEARCH
h = bytearray(h)
for j in (j1, j2, j3): h[j] = no - (j + 1)
assert len(h) == H_len
s[H:H + H_len] = h
# the C part, with its config
c = struct.pack('<8sIIIBBxxIIQ', b'LENAPLY!', oep, text['va'], text['vs'], KEY, STEP, len(tls), 0, 0)
c += b''.join(struct.pack('<Q', t) for t in tls + [0] * (4 - len(tls)))
assert len(imports) <= 3072
cpart[cfg:cfg + len(c)] = c
cpart[cfg + len(c):cfg + len(c) + len(imports)] = imports
s[CP:END] = cpart
plain = bytes(s)
# encrypt: first D+H with the second loop, then everything after A with the first
s[D:H + H_len] = encrypt(ops2, s[D:H + H_len])
assert decrypt(ops2, s[D:H + H_len]) == plain[D:H + H_len]
mid = bytes(s[B0:END])
s[B0:END] = encrypt(ops1, s[B0:END])
assert decrypt(ops1, s[B0:END]) == mid

# ---- add the section, then the CRC32 of the whole file at its end
new_ro = (len(b) + falign - 1) // falign * falign
raw = (len(s) + falign - 1) // falign * falign
hdr = opt + osz + 40 * n
assert hdr + 40 <= secs[0]['ro'], 'no room for another section header'
b[hdr:hdr + 40] = struct.pack('<8sIIIIIIHHI', b'.lena', len(s), new_va, raw, new_ro, 0, 0, 0, 0, 0xE0000020)
struct.pack_into('<H', b, pe + 6, n + 1)
struct.pack_into('<I', b, opt + 56, (new_va + len(s) + salign - 1) // salign * salign)
struct.pack_into('<I', b, opt + 16, new_va)
b += bytes(new_ro - len(b)) + s + bytes(raw - len(s))
b += struct.pack('<I', zlib.crc32(b) & 0xFFFFFFFF)
open(path, 'wb').write(b)
V = lambda x: hex(base + new_va + x)
print('protected', path, 'seed', seed, '| OEP', hex(base + oep), '| EP/loop 1', V(0), '| B0', V(B0), '| C (loop 2)', V(C),
      '| D', V(D), '| handler', V(H), '| C part', V(CP), '| end', V(END), '| TLS', [hex(t) for t in tls])
print('loop 1:', ops1); print('loop 2:', ops2)
