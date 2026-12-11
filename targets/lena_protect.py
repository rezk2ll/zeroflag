"""lena_pack's "protector" mode (lessons 21-25). Usage:
   python lena_protect.py file.exe [imports] [redirect] [steal] [antidebug]
Always: encrypts all of .text (rolling XOR), moves the TLS callbacks into the stub, adds section .lena
with the stub from src/stub/stub.exe, and points the entry point at it.
imports   : remove the import table; the stub fills the IAT itself (LoadLibraryA/GetProcAddress)
redirect  : every other API in the IAT points to a little piece of stub code instead (API redirection)
steal     : the first instructions at the OEP are moved into .lena (stolen bytes)
antidebug : the stub quits if PEB.BeingDebugged is set
table     : (lesson 27) every API goes into a table in allocated memory; every IAT slot points to
            diversion code that jumps through that table. Uses src/stub/stub2.exe.
crc       : (lesson 34) after decrypting, the stub waits a moment ("other work"), then checks the CRC32
            of the code and refuses to start a changed program. Uses src/stub/stub3.exe.
hide      : (lesson 38) the stub first hides its thread from the debugger (NtSetInformationThread,
            ThreadHideFromDebugger), and puts the TLS callbacks back after calling them. Uses src/stub/stub5.exe."""
import struct, sys, capstone
F = {'antidebug': 1, 'imports': 2, 'redirect': 4, 'steal': 8, 'table': 16, 'crc': 32, 'hide': 64}
path, opts = sys.argv[1], sys.argv[2:]
flags = sum(F[o] for o in opts)
KEY, STEP = 0x51, 0x0F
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
imports = bytearray()
# ---- imports
iat_start, iat_size = struct.unpack_from('<II', b, DD + 12 * 8)
if flags & 2:
    irva, isz = struct.unpack_from('<II', b, DD + 8)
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
            struct.pack_into('<Q', b, off(ft + 8 * j), 0)          # wipe the IAT slot on disk
            j += 1
        imports += struct.pack('<I', 0)
        b[off(d):off(d) + 20] = bytes(20)                          # wipe the descriptor
        d += 20
    imports += b'\0'
    struct.pack_into('<II', b, DD + 8, 0, 0)                       # no import directory
    struct.pack_into('<II', b, DD + 12 * 8, 0, 0)                  # no IAT directory
    for s in secs:                                                 # the stub writes the IAT: make it writable
        if s['name'] == b'.rdata': struct.pack_into('<I', b, s['hdr'] + 36, 0xC0000040)
# ---- TLS callbacks: the stub calls them after unpacking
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
# ---- the stub
st = open('src/stub/stub5.exe' if flags & 64 else 'src/stub/stub3.exe' if flags & 32 else 'src/stub/stub2.exe' if flags & 16 else 'src/stub/stub.exe', 'rb').read()
assert bin(flags & 112).count('1') <= 1, 'table, crc and hide: only one'
spe = struct.unpack_from('<I', st, 0x3c)[0]
svs, sva, srs, sro = struct.unpack_from('<IIII', st, spe + 24 + 240 + 8)
assert struct.unpack_from('<I', st, spe + 24 + 16)[0] == sva, 'stub_entry must be first'
stub = bytearray(st[sro:sro + svs])
# the stub must not use anything outside its own code (constants in .rdata would be left behind)
_md = capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_64); _md.detail = True
for _i in _md.disasm(bytes(stub), 0x1000):
    if _i.op_str.find('rip') >= 0 and _i.disp and not 0x1000 <= _i.address + _i.size + _i.disp < 0x1000 + len(stub):
        raise SystemExit('the stub refers to %#x, outside its code: rebuild it without vectorizing' % (_i.address + _i.size + _i.disp))
cfg = stub.index(b'LENACFG!')
last = secs[-1]
new_va = (last['va'] + last['vs'] + salign - 1) // salign * salign
# ---- stolen bytes
steal_rva = 0
if flags & 8:
    md = capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_64); md.detail = True
    steal_rva = new_va + (len(stub) + 15) // 16 * 16
    code = bytes(b[off(oep):off(oep) + 32]); out = bytearray(); taken = 0
    for ins in md.disasm(code, base + oep):
        raw = bytearray(ins.bytes)
        if 'rip' in ins.op_str:
            target = ins.address + ins.size + ins.disp
            newaddr = base + steal_rva + len(out)
            struct.pack_into('<i', raw, ins.disp_offset, target - (newaddr + ins.size))
        out += raw; taken += ins.size
        if taken >= 10: break
    out += b'\xE9' + struct.pack('<i', (oep + taken) - (steal_rva + len(out) + 5))
    b[off(oep):off(oep) + taken] = bytes(taken)                    # the original place: zeros
    stub += bytes(steal_rva - new_va - len(stub)) + out
    print('stolen', taken, 'bytes from OEP', hex(base + oep), '-> kept at', hex(base + steal_rva))
# ---- the CRC of the plain code (lesson 34), before encrypting
import zlib
code_crc = zlib.crc32(bytes(b[off(text['va']):off(text['va']) + text['vs']])) & 0xFFFFFFFF
# ---- encrypt .text
k = KEY
for r in range(text['va'], text['va'] + text['vs']):
    b[off(r)] ^= k; k = (k + STEP) & 0xFF
struct.pack_into('<I', b, text['hdr'] + 36, 0xE0000020)
# ---- fill in the config
c = struct.pack('<8sIIIIBBxxIIxxxx', b'LENACFG!', oep, flags, text['va'], text['vs'], KEY, STEP, steal_rva, len(tls))
c += b''.join(struct.pack('<Q', t) for t in tls + [0] * (4 - len(tls)))
assert len(imports) <= 3072
stub[cfg:cfg + len(c)] = c
stub[cfg + len(c):cfg + len(c) + len(imports)] = imports
if flags & 16:
    assert flags & 2, 'table needs imports'
    struct.pack_into('<II', stub, cfg + len(c) + 3072, iat_start, iat_size)
if flags & 32:
    struct.pack_into('<II', stub, cfg + len(c) + 3072, code_crc, 400)
if flags & 64:
    struct.pack_into('<I', stub, cfg + len(c) + 3072, cba if tls else 0)
# ---- add the section
new_ro = (len(b) + falign - 1) // falign * falign
raw = (len(stub) + falign - 1) // falign * falign
hdr = opt + osz + 40 * n
assert hdr + 40 <= secs[0]['ro'], 'no room for another section header'
b[hdr:hdr + 40] = struct.pack('<8sIIIIIIHHI', b'.lena', len(stub), new_va, raw, new_ro, 0, 0, 0, 0, 0xE0000020)
struct.pack_into('<H', b, pe + 6, n + 1)
struct.pack_into('<I', b, opt + 56, (new_va + len(stub) + salign - 1) // salign * salign)
struct.pack_into('<I', b, opt + 16, new_va)
b += bytes(new_ro - len(b)) + stub + bytes(raw - len(stub))
open(path, 'wb').write(b)
print('protected', path, opts, '| OEP', hex(base + oep), '| stub', hex(base + new_va), '| TLS callbacks', [hex(t) for t in tls])
