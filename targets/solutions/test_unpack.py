# Proof for the unpacking missions (Find the OEP, Rebuild the imports, Redirected, Stolen bytes).
# Runs in the lab VM: it needs x64dbg's Scylla.dll. Every step a mission tells the student to do by hand
# (hardware breakpoint on the saved registers, IAT Autosearch, Dump, Fix Dump, the magic jump, putting stolen
# bytes back) is done here by script on the real targets, and every dump is started to see whether it runs.
import sys
from hidden import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from scylla_at_oep import Dbg, scylla
OUT = os.path.join(WORK, 'out'); os.makedirs(OUT)
KEEP = {}   # name -> bytes: real Scylla output, kept as fixtures for the site's own tests
n = 0; seq = 0
def put(name, data):
    global seq; seq += 1; d = os.path.join(OUT, str(seq)); os.makedirs(d)   # a fresh folder each time: a killed debuggee keeps its file locked for a moment
    p = os.path.join(d, name); open(p, 'wb').write(data); return p
def runs(tag, data, cls_, secs=6):
    """does this file start and show its main window?"""
    global n; n += 1
    p, _ = launch(data); t = time.time(); ok = False
    while time.time() - t < secs and p.poll() is None:
        if any(w[0] == cls_ for w in wins(p.pid)): ok = True; break
        time.sleep(0.25)
    close_box(boxes(p)); p.kill(); print('   %-46s %s' % (tag, 'RUNS' if ok else 'does not run')); return ok
def imports(b):
    """names in the import directory of a PE file, and the number of thunks that have no name"""
    pe = struct.unpack_from('<I', b, 0x3c)[0]; rva, size = struct.unpack_from('<II', b, pe + 24 + 112 + 8)
    if not rva: return [], []
    def off(r):
        try: return va2off(b, 0x140000000 + r)
        except ValueError: return None
    names = []; mods = []; i = off(rva)
    while True:
        oft, _, _, nm, ft = struct.unpack_from('<IIIII', b, i)
        if not nm: break
        o = off(nm); mods.append(b[o:b.index(b'\0', o)].decode()); j = off(oft or ft)
        while True:
            t = struct.unpack_from('<Q', b, j)[0]
            if not t: break
            o = off(t & 0x7fffffff)
            names.append(b[o + 2:b.index(b'\0', o + 2)].decode() if not t >> 63 else '#%d' % (t & 0xffff)); j += 8
        i += 20
    return names, mods
def ep(b): return 0x140000000 + struct.unpack_from('<I', b, struct.unpack_from('<I', b, 0x3c)[0] + 40)[0]

# ---------------------------------------------------------------- s03: unpackme64.exe
print('== unpackme64.exe'); U = target('unpackme64.exe')
assert ep(U) == 0x140018000 and U[va2off(U, 0x140018000):][:4] == bytes.fromhex('9c505156')
plain = bytearray(U); o = va2off(U, 0x140001000); key = 0x4C
for i in range(0x5F0): plain[o + i] ^= key; key = (key + 0x15) & 255
assert plain[va2off(U, 0x1400011A0):][:4] == bytes.fromhex('554889e5'), 'the static decryption does not give a function at the OEP'
pe = struct.unpack_from('<I', U, 0x3c)[0]; static = bytearray(plain); struct.pack_into('<I', static, pe + 40, 0x11A0)
assert runs('original (packed)', U, 'UnpackMe64') and runs('static unpack: decrypt .text, entry = 11A0', bytes(static), 'UnpackMe64')
d = Dbg(put('unpackme64.exe', U))
assert d.go(0x140018004) == 0x140018004; rsp = d.reg('rsp')
stop = d.go(rsp, 'a', 8); print('   hardware access breakpoint on the saved registers stops at %X' % stop); assert stop == 0x14001801E
assert d.go(0x1400011A0) == 0x1400011A0 and d.reg('rsp') == rsp + 0x20
mem = d.read(0x140001000, 0x5F0); assert mem == bytes(plain[o:o + 0x5F0]), 'memory at the OEP is not the decrypted code'
pe = struct.unpack_from('<I', U, 0x3c)[0]; assert struct.unpack_from('<II', U, pe + 24 + 112 + 96) == (0x11CC0, 0x1C0)   # the header still names the IAT
r = scylla(d.pid, 0x140000000, 0x1400011A0, os.path.join(OUT, 'unpackme64_auto.exe'))
auto = open(r['fixed'], 'rb').read(); names, mods = imports(auto); print('   autosearch range %X + %X: modules %s' % (r['iat'], r['size'], sorted(set(mods))))
r = scylla(d.pid, 0x140000000, 0x1400011A0, os.path.join(OUT, 'unpackme64_dump.exe'), iat=0x140011CC0, size=0x1C0); d.kill()
dump = open(os.path.join(OUT, 'unpackme64_dump.exe'), 'rb').read(); fixed = open(r['fixed'], 'rb').read()
names, mods = imports(fixed); print('   header range 140011CC0 + 1C0: %d names, modules %s' % (len(names), sorted(set(mods))))
assert ep(dump) == ep(fixed) == 0x1400011A0 and dump[va2off(dump, 0x140001000):][:0x5F0] == mem and len(names) == 48 and '?' not in mods
assert runs('Scylla: Dump', dump, 'UnpackMe64') and runs('Scylla: Dump + Fix Dump, IAT from the header', fixed, 'UnpackMe64')
if '?' in mods_auto if (mods_auto := imports(auto)[1]) else False:
    assert not runs('Scylla: Fix Dump with the autosearch range as it came', auto, 'UnpackMe64'); KEEP['unpackme64_dump_SCY_wide.exe'] = auto
KEEP['unpackme64_dump.exe'] = dump; KEEP['unpackme64_dump_SCY.exe'] = fixed

# ---------------------------------------------------------------- s04: importme64.exe
def at_oep(name, data, patch_mem=None, entry_patch=None):
    d = Dbg(put(name, data))
    if entry_patch: d.write(*entry_patch)
    assert d.go(0x14001800C) == 0x14001800C; rsp = d.reg('rsp')
    stop = d.go(rsp, 'a', 8); assert stop == 0x140018617, hex(stop)
    assert d.go(0x140018622) == 0x140018622
    return d, d.reg('rcx')
print('== importme64.exe'); I = target('importme64.exe')
pe = struct.unpack_from('<I', I, 0x3c)[0]
assert struct.unpack_from('<II', I, pe + 24 + 112 + 8) == (0, 0) and struct.unpack_from('<II', I, pe + 24 + 112 + 96) == (0, 0), 'import directory / IAT directory are not empty'
assert I[va2off(I, 0x140011CF0):][:0x1E0] == bytes(0x1E0)
d, oep = at_oep('importme64.exe', I); print('   jmp rcx at 140018622 goes to %X' % oep); assert oep == 0x140001240
assert d.go(oep) == oep
iat = d.read(0x140011CF0, 0x1E0); slots = [int.from_bytes(iat[i:i + 8], 'little') for i in range(0, 0x1E0, 8)]
print('   IAT at the OEP: %d slots filled, %d zero' % (sum(1 for s in slots if s), sum(1 for s in slots if not s)))
assert sum(1 for s in slots if s) == 52 and all(s > 0x7FF000000000 for s in slots if s)
for tag, kw in (('autosearch', {}), ('typed 140011CF0 + 1E0', dict(iat=0x140011CF0, size=0x1E0))):
    r = scylla(d.pid, 0x140000000, oep, os.path.join(OUT, 'importme64_dump.exe'), **kw)
    dump = open(os.path.join(OUT, 'importme64_dump.exe'), 'rb').read(); fixed = open(r['fixed'], 'rb').read()
    names, mods = imports(fixed); print('   %s: IAT %X size %X, %d imported names, modules %s' % (tag, r['iat'], r['size'], len(names), sorted(set(mods))))
    if not kw:
        assert '?' in mods and not runs('Scylla: Dump + Fix Dump, autosearch range as it came', fixed, 'ProtectMe64'); KEEP['importme64_dump_SCY_wide.exe'] = fixed; continue
    assert not runs('Scylla: Dump only', dump, 'ProtectMe64')
    assert runs('Scylla: Dump + Fix Dump (%s)' % tag, fixed, 'ProtectMe64') and len(names) == 52 and '?' not in mods
    KEEP['importme64_dump.exe'] = dump; KEEP['importme64_dump_SCY.exe'] = fixed; good_names = sorted(names)
d.kill()
assert runs('original (protected)', I, 'ProtectMe64')

# ---------------------------------------------------------------- s05: redirectme64.exe
print('== redirectme64.exe'); R = target('redirectme64.exe')
d, oep = at_oep('redirectme64.exe', R); assert oep == 0x140001240 and d.go(oep) == oep
iat = d.read(0x140011CF0, 0x1E0); slots = [int.from_bytes(iat[i:i + 8], 'little') for i in range(0, 0x1E0, 8)]
red = [s for s in slots if s and s < 0x7FF000000000]; print('   IAT at the OEP: %d real addresses, %d redirected (first %X)' % (sum(1 for s in slots if s > 0x7FF000000000), len(red), red[0]))
assert len(red) == 26
code = d.read(red[0], 0x11); print('   a redirect:', code.hex(' ')); assert code[:7] == bytes.fromhex('535b4887c048b8') and code[15:17] == bytes.fromhex('ffe0')
real = int.from_bytes(code[7:15], 'little'); assert real > 0x7FF000000000
r = scylla(d.pid, 0x140000000, oep, os.path.join(OUT, 'redirectme64_dump.exe'), iat=0x140011CF0, size=0x1E0); d.kill()
bad = open(r['fixed'], 'rb').read() if os.path.exists(r['fixed']) else b''
if bad:
    names, mods = imports(bad); print('   dumped with the redirects in place: %d imported names' % len(names))
    print('   modules:', sorted(set(mods))); ran = runs('Scylla on the redirected IAT', bad, 'ProtectMe64'); KEEP['redirectme64_dump_SCY_bad.exe'] = bad
else: print('   Scylla wrote no fixed file for the redirected IAT')
# the magic jump, found the way the mission says: hardware write breakpoint on a redirected slot
d = Dbg(put('redirectme64.exe', R)); first = d.go(0x140011CF8, 'w', 8); v1 = int.from_bytes(d.read(0x140011CF8, 8), 'little')
second = d.go(0x140011CF8, 'w', 8); v2 = int.from_bytes(d.read(0x140011CF8, 8), 'little'); d.kill()
print('   writes to slot 140011CF8: stop at %X (value %X), then at %X (value %X)' % (first, v1, second, v2))
assert first == 0x140018574 and v1 > 0x7FF000000000 and second == 0x14001858F and v2 < 0x7FF000000000
assert R[va2off(R, 0x14001857E):][:2] == bytes.fromhex('74c0')
for tag, kw, data in (('magic jump patched in memory', dict(entry_patch=(0x14001857E, b'\xEB')), R), ('magic jump patched in the file', {}, patched(R, {0x14001857E: 'eb'})),
                      ('second jump (140018589) patched in the file', {}, patched(R, {0x140018589: 'eb'}))):
    d, oep = at_oep('redirectme64.exe', data, **kw); assert d.go(oep) == oep
    iat = d.read(0x140011CF0, 0x1E0); slots = [int.from_bytes(iat[i:i + 8], 'little') for i in range(0, 0x1E0, 8)]
    assert sum(1 for s in slots if s > 0x7FF000000000) == 52, tag
    r = scylla(d.pid, 0x140000000, oep, os.path.join(OUT, 'redirectme64_dump.exe'), iat=0x140011CF0, size=0x1E0); d.kill()
    fixed = open(r['fixed'], 'rb').read(); names, mods = imports(fixed)
    assert runs(tag + ': Dump + Fix Dump', fixed, 'ProtectMe64') and sorted(names) == good_names
    if 'memory' in tag: KEEP['redirectme64_dump_SCY.exe'] = fixed
assert runs('file with the magic jump patched, as it is', patched(R, {0x14001857E: 'eb'}), 'ProtectMe64')

# ---------------------------------------------------------------- s06: stolenme64.exe
print('== stolenme64.exe'); S = target('stolenme64.exe')
d, tgt = at_oep('stolenme64.exe', S); print('   jmp rcx at 140018622 goes to %X' % tgt); assert tgt == 0x140019310 and d.go(tgt) == tgt
st = d.read(0x140019310, 16); print('   in .lena:', st.hex(' ')); assert st == bytes.fromhex('554889e5488b05654dffffe9 2b7ffeff'.replace(' ', ''))
assert d.read(0x140001240, 11) == bytes(11) and d.read(0x14000124B, 7) == bytes.fromhex('c700010000005d')
r = scylla(d.pid, 0x140000000, 0x14000124B, os.path.join(OUT, 'stolen_a.exe'), iat=0x140011CF0, size=0x1E0); a = open(r['fixed'], 'rb').read()
r = scylla(d.pid, 0x140000000, 0x140019310, os.path.join(OUT, 'stolen_b.exe'), iat=0x140011CF0, size=0x1E0); b_ = open(r['fixed'], 'rb').read()
BACK = bytes.fromhex('554889e5488b0535ce0000')
d.write(0x140001240, BACK)
r = scylla(d.pid, 0x140000000, 0x140001240, os.path.join(OUT, 'stolenme64_dump.exe'), iat=0x140011CF0, size=0x1E0); c = open(r['fixed'], 'rb').read(); d.kill()
assert not runs('dumped with OEP 14000124B (behind the gap)', a, 'ProtectMe64')
dirty = runs('dumped with OEP 140019310 (in .lena)', b_, 'ProtectMe64')
assert runs('bytes put back, OEP 140001240', c, 'ProtectMe64') and ep(c) == 0x140001240 and c[va2off(c, 0x140001240):][:11] == BACK
wrong = bytearray(c); wrong[va2off(c, 0x140001244):va2off(c, 0x14000124B)] = bytes.fromhex('488b05654dffff')   # the bytes copied from .lena as they were
assert not runs('bytes copied from .lena without fixing the rip distance', bytes(wrong), 'ProtectMe64')
KEEP['stolenme64_dump_SCY.exe'] = c; KEEP['stolenme64_dump_SCY_dirty.exe'] = b_; KEEP['stolenme64_dump_SCY_gap.exe'] = a
print('   dirty dump (OEP in .lena) runs:', dirty)

import zipfile
with zipfile.ZipFile(os.path.join(os.path.expanduser('~'), 'zf_unpack_fixtures.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in KEEP.items(): z.writestr(name, data)
print('imports of the rebuilt file:', len(good_names), good_names[:6])
cleanup(); print('all good: %d programs started' % n)
