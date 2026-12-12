# Proof for mission "It checks itself": spyguard64.exe has a 14-day trial computed twice on the FPU, a loud CRC32 of its
# own file, and a silent byte sum that greys the buttons 1.5 s after start. Every way past them that the mission names is run here.
import sys, subprocess, zlib
from hidden import *
TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')
T = target('spyguard64.exe'); L = target('loader64.exe')
def today(): return int((time.time() + 11644473600) // 86400)
def all_wins():
    out = []
    def cb(h, _):
        p = W.DWORD(); u.GetWindowThreadProcessId(h, ctypes.byref(p))
        if u.IsWindowVisible(h):
            kids = []
            def kc(c, _): kids.append((cls(c), txt(c), c)); return True
            u.EnumChildWindows(h, EnumProc(kc), 0); out.append((cls(h), txt(h), h, kids, p.value))
        return True
    u.EnumDesktopWindows(hdesk, EnumProc(cb), 0); return out
boxtext = lambda w: ' | '.join(x[1] for x in w[3] if x[0] == 'Static' and x[1])
k.OpenProcess.restype = ctypes.c_void_p
def kill_pid(pid):
    hp = k.OpenProcess(1, False, pid)
    if hp: k.TerminateProcess(ctypes.c_void_p(hp), 1); k.WaitForSingleObject(ctypes.c_void_p(hp), 3000); k.CloseHandle(ctypes.c_void_p(hp))
n = 0
def sess(tag, data, used=2, loader_ini=None):
    """start it with `used` trial days gone; returns the message boxes, the three buttons 2.5 s after start, and the About line"""
    global n; n += 1
    files = {}
    if used is not None: files['spyguard.ini'] = '[Trial]\r\nFirstDay=%d\r\n' % (today() - used)
    if loader_ini: files['spyguard64.exe'] = data; files['loader.ini'] = loader_ini; p, d = launch(L, files, name='loader64.exe')
    else: p, d = launch(data, files, name='spyguard64.exe')
    res = {'boxes': []}; pids = set(); t0 = time.time(); main = None
    while time.time() - t0 < 14:
        time.sleep(0.4)
        for w in all_wins():
            if w[0] == '#32770': res['boxes'].append(boxtext(w)); u.PostMessageW(w[2], 0x10, 0, 0); pids.add(w[4])
            if w[0] == 'TMainForm': main = w; pids.add(w[4])
        if main: break
        if not loader_ini and p.poll() is not None: break
    if main:
        time.sleep(3.0)
        m = [w for w in all_wins() if w[0] == 'TMainForm'][0]
        res['buttons'] = ''.join('1' if u.IsWindowEnabled(h) else '0' for c, t, h in m[3] if c == 'Button')
        u.PostMessageW(m[2], 0x111, 104, 0); time.sleep(1.5); ws = all_wins()
        a = [w for w in ws if w[0] == 'TAboutForm']
        res['about'] = [t for c, t, hh in a[0][3] if c == 'Static' and t.startswith('Subscr')][0] if a else None
        for w in ws:
            if w[0] == '#32770': res['boxes'].append('after About: ' + boxtext(w)); u.PostMessageW(w[2], 0x10, 0, 0)
        time.sleep(0.5)
    for pid in pids: kill_pid(pid)
    p.kill(); print('   %-50s %s' % (tag, res)); return res
FPU = {0x140001049: 'ddd9', 0x140001079: 'ddd9'}; NAG = {0x14000118F: 'eb2f'}; CRC = {0x1400014CC: '9090'}; SUM = {0x1400016F7: 'eb62'}
D14 = 'Subscription service: 14 days left'
clean = lambda r: not r['boxes'] and r.get('buttons') == '111' and r.get('about') == D14

print('== the original')
r = sess('2 days used', T, 2); assert 'ends in 12 days' in r['boxes'][0] and r['about'] == 'Subscription service: 12 days left' and r['buttons'] == '111'
r = sess('first start, no ini', T, None); assert 'ends in 14 days' in r['boxes'][0]
r = sess('13 days used', T, 13); assert 'ends in 1 days' in r['boxes'][0]
r = sess('14 days used', T, 14); assert 'has expired' in r['boxes'][0] and 'buttons' not in r
r = sess('20 days used', T, 20); assert 'has expired' in r['boxes'][0] and 'buttons' not in r

print('== patching the file, one layer at a time (20 days used)')
r = sess('days patched in both routines + nag', patched(T, {**FPU, **NAG}), 20); assert 'Error 0x1F' in r['boxes'][0] and 'buttons' not in r
r = sess('... + loud check', patched(T, {**FPU, **NAG, **CRC}), 20); assert not r['boxes'] and r['buttons'] == '000' and r['about'] == D14
r = sess('... + silent check: five patches', patched(T, {**FPU, **NAG, **CRC, **SUM}), 20); assert clean(r)
r = sess('five patches, 300 days used', patched(T, {**FPU, **NAG, **CRC, **SUM}), 300); assert clean(r)
r = sess('only the first days routine (+ both checks), 2 days', patched(T, {0x140001049: 'ddd9', **CRC, **SUM}), 2); assert any('Error 0x2A' in b for b in r['boxes'])
r = sess('faddp in both (+ both checks), 5 days used', patched(T, {0x140001049: 'dec1', 0x140001079: 'dec1', **NAG, **CRC, **SUM}), 5); assert r['about'] == 'Subscription service: 19 days left'
r = sess('one byte changed in the DOS stub text, nothing else', T[:0x60] + b'X' + T[0x61:], 2); assert 'ends in 12 days' in r['boxes'][0] and 'Error 0x1F' in r['boxes'][1] and 'buttons' not in r
r = sess('one padding byte changed in .text + loud check off', patched(T, {0x140001059: '85', **CRC}), 2); assert r['buttons'] == '000'

print('== a loader: the file stays as shipped')
def ini(ps, hold=True):
    s = '[Loader]\r\nTarget=spyguard64.exe\r\n' + ('Hold=140002470\r\nHoldBytes=55 48 89 E5 48\r\n' if hold else '')
    for i, (va, hx) in enumerate(ps.items(), 1):
        o = va2off(T, va); s += 'Address%d=%X\r\nExpect%d=%s\r\nPatch%d=%s\r\n' % (i, va, i, T[o:o + len(hx) // 2].hex(' '), i, bytes.fromhex(hx).hex(' '))
    return s
assert T[va2off(T, 0x140002470):][:5] == bytes.fromhex('554889e548')
r = sess('loader, Hold on the entry point, three patches', T, 20, ini({**FPU, **NAG})); assert clean(r)
late = 0
for i in range(5): r = sess('loader without Hold, try %d' % (i + 1), T, 20, ini({**FPU, **NAG}, hold=False)); late += not clean(r)
print('   loader without Hold: not clean in %d of 5 starts' % late)

print('== re-seal: three patches, then write new checksums into the file (tools/spyguard_reseal.py)')
p3 = patched(T, {**FPU, **NAG}); f = os.path.join(WORK, 'reseal.exe'); open(f, 'wb').write(p3)
print('   ', subprocess.run([sys.executable, os.path.join(TOOLS, 'spyguard_reseal.py'), f], capture_output=True, text=True).stdout.strip())
R = open(f, 'rb').read(); r = sess('re-sealed file, 20 days used', R, 20); assert clean(r)
assert sum(1 for a, b in zip(T, R) if a != b) <= 5 + 8

print('== forge: three patches, one balancing byte, four forged bytes; seal and checks untouched (tools/crcforge.py)')
seal = T.index(b'LENACRC1'); crc, sm = struct.unpack_from('<II', T, seal + 8)
delta = sum(patched(T, {**FPU, **NAG})[0x400:0x400 + 0xE000]) - sum(T[0x400:0x400 + 0xE000]); print('   the three patches change the byte sum by %+d' % delta)
bal = patched(T, {**FPU, **NAG, 0x140001059: '%02x' % (T[va2off(T, 0x140001059)] - delta)})
assert sum(bal[0x400:0x400 + 0xE000]) & 0xffffffff == sm
r = sess('balanced sum only (CRC now wrong)', bal, 20); assert 'Error 0x1F' in r['boxes'][0]
f = os.path.join(WORK, 'forge.exe'); open(f, 'wb').write(bal)
print('   ', subprocess.run([sys.executable, os.path.join(TOOLS, 'crcforge.py'), f, '60', '%08X' % crc], capture_output=True, text=True).stdout.strip())
F = open(f, 'rb').read(); z = bytearray(F); z[seal + 8:seal + 12] = bytes(4)
assert zlib.crc32(z) == crc and F[seal:seal + 16] == T[seal:seal + 16] and all(F[va2off(F, a):][:2] == T[va2off(T, a):][:2] for a in (0x1400014CC, 0x1400016F7))
print('   bytes that differ from the original:', [hex(i) for i in range(len(T)) if T[i] != F[i]])
r = sess('forged file, 20 days used', F, 20); assert clean(r)
open(os.path.join(os.path.expanduser('~'), 'zf_spyguard_forged.exe'), 'wb').write(F); open(os.path.join(os.path.expanduser('~'), 'zf_spyguard_resealed.exe'), 'wb').write(R)
cleanup(); print('all good: %d runs' % n)
