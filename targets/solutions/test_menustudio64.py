# Proof for mission "Code cave": menustudio64.exe with an expired trial; the inline patch, the no-cave rewrite and the data byte.
from hidden import *
T = target('menustudio64.exe')
FT = lambda days_ago: struct.pack('<QB3x', int((time.time() - days_ago * 86400) * 1e7) + 116444736000000000, 0)
rel = lambda frm, to: struct.pack('<i', to - (frm + 5)).hex()
def run(tag, data, files={}, code=None):
    p, d = launch(data, files); m = main_of(p, 'MenuStudio64'); time.sleep(2.0)
    nag = [w for w in wins(p.pid) if w[0] == 'MenuStudioNag']; r = dict(nag='', reg='')
    if nag:
        n = nag[0]; r['nag'] = [k[1] for k in n[3] if k[0] == 'Static'][0]
        r['cont'] = bool(u.IsWindowEnabled(ctypes.c_void_p([k[2] for k in n[3] if k[1] == 'Continue trial'][0])))
        if code is not None:
            settext(u.GetDlgItem(n[2], 100), code); u.PostMessageW(n[2], 0x111, 102, 0); b = wait_boxes(p); r['reg'] = b[0].split('" ', 1)[1] if b else ''
    time.sleep(0.5); r['title'] = txt(m[2]); r['key'] = os.path.exists(os.path.join(d, 'menustudio.key')); p.kill(); print(tag, code, r)
    r['files'] = {f: open(os.path.join(d, f), 'rb').read() for f in os.listdir(d) if f != 't.exe'}; return r
u.IsWindowEnabled.argtypes = [ctypes.c_void_p]
OLD = {'menustudio.dat': FT(60)}
r = run('fresh', T); assert '30 days left' in r['nag'] and r['cont']
r = run('expired', T, OLD, 'MS64-1234-5678'); assert 'expired' in r['nag'] and not r['cont'] and 'not valid' in r['reg']
r = run('expired, real code', T, OLD, 'MS64-9999-6666'); assert 'Thank you for registering' in r['reg'] and r['key']
r2 = run('restart with the key', T, r['files']); assert r2['nag'] == '' and r2['title'].endswith('registered')
n = 4
# .text: the bytes behind VirtualSize are in the file and unused
pe = struct.unpack_from('<I', T, 0x3c)[0]; s0 = pe + 24 + struct.unpack_from('<H', T, pe + 20)[0]
vs, va, rs, ro = struct.unpack_from('<IIII', T, s0 + 8); assert (vs, va, rs, ro) == (0xD4E6, 0x1000, 0xD600, 0x400), (hex(vs), hex(rs))
assert set(T[ro + vs:ro + rs]) <= {0xCC, 0}, 'cave is not empty'
assert T[va2off(T, 0x140001991):][:7] == bytes.fromhex('4401c04883c428') and va2off(T, 0x140015000) == 0x12400 and T[0x12400] == 0
cave = 0x14000E4F0
inline = patched(T, {0x140001991: 'e9' + rel(0x140001991, cave) + '9090', cave: 'b804000000' + '4883c428' + 'e9' + rel(cave + 9, 0x140001998)})
assert inline[va2off(T, 0x140001991):][:5] == bytes.fromhex('e95acb0000')
r = run('inline', inline, OLD, 'hello'); assert 'Thank you for registering' in r['reg'] and r['key']; n += 1
r2 = run('inline, restart', inline, r['files']); assert r2['nag'] == '' and r2['title'].endswith('registered'); n += 1
nocave = patched(T, {0x140001989: 'b804000000' + '90' * 6})
r = run('no cave: rewrite the last 11 bytes', nocave, OLD, 'hello'); assert 'Thank you for registering' in r['reg']; n += 1
r2 = run('no cave, restart', nocave, r['files']); assert r2['nag'] == '' and r2['title'].endswith('registered'); n += 1
broken = patched(T, {0x140001991: 'e9' + rel(0x140001991, cave) + '9090', cave: 'b804000000' + 'e9' + rel(cave + 5, 0x140001998)})
p, d = launch(broken, OLD); m = main_of(p, 'MenuStudio64'); time.sleep(2.0); nag = [w for w in wins(p.pid) if w[0] == 'MenuStudioNag'][0]
settext(u.GetDlgItem(nag[2], 100), 'hello'); u.PostMessageW(nag[2], 0x111, 102, 0); time.sleep(3); dead = p.poll() is not None; b = show(boxes(p)); close_box(boxes(p)); p.kill()
print('cave without add rsp: process dead =', dead, b); assert dead or not any('Thank you' in x for x in b); n += 1
data = bytearray(T); data[0x12400] = 1
r = run('data byte', bytes(data), OLD); assert r['nag'] == '' and r['title'].endswith('registered'); n += 1
cleanup(); print('all good: %d runs' % n)
