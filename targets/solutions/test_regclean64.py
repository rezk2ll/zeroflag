# Proof for mission "Patch it while it runs": regclean64.exe is packed, so the file cannot be patched.
# Every loader the mission describes is run here against the real target, and the program is asked to register a junk serial.
import sys
from hidden import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from scylla_at_oep import Dbg
TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')
T = target('regclean64.exe'); L = target('loader64.exe')
k.OpenProcess.restype = ctypes.c_void_p
k.ReadProcessMemory.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p]
def serial(name):
    x = 0x1505
    for ch in name.encode(): x = ((x * 31) ^ ch) & 0xffffffff
    return 'RC-%05u-%c' % (x % 100000, 65 + x % 26)
def rpm(pid, addr, n):
    h = k.OpenProcess(0x0410, False, pid); b = ctypes.create_string_buffer(n)
    ok = k.ReadProcessMemory(h, addr, b, n, None); k.CloseHandle(ctypes.c_void_p(h)); return b.raw if ok else None
def by_class(c, secs=20):
    """the process that owns a window of this class on the hidden desktop (it was started by a loader, not by us)"""
    t = time.time()
    while time.time() - t < secs:
        found = []
        def cb(h, _):
            if cls(h) == c and u.IsWindowVisible(h): p = W.DWORD(); u.GetWindowThreadProcessId(h, ctypes.byref(p)); found.append(p.value)
            return True
        u.EnumDesktopWindows(hdesk, EnumProc(cb), 0)
        if found: return Proc(found[0], k.OpenProcess(0x1F0FFF, False, found[0]))
        time.sleep(0.25)
def register(p, name, code):
    m = main_of(p, 'RegClean64'); h = m[2]; time.sleep(0.3)
    settext(u.GetDlgItem(h, 101), name); settext(u.GetDlgItem(h, 102), code)
    u.PostMessageW(h, 0x111, 103, 0); b = wait_boxes(p, 10); return [x.split('" ', 1)[1] for x in b], txt(h)
n = 0
def expect(tag, p, good, name='Lena', code='12345'):
    global n; n += 1
    r = register(p, name, code); print('   %-52s %s' % (tag, r)); p.kill()
    assert (r[0] == ['Thank you for registering RegClean 64!'] and r[1].endswith('Registered')) if good else r[0] == ['Invalid registration code.'], tag
def folder(ini=None, extra={}):
    global seq; seq += 1; d = os.path.join(WORK, 'L%d' % seq); os.makedirs(d)
    open(os.path.join(d, 'regclean64.exe'), 'wb').write(T); open(os.path.join(d, 'loader64.exe'), 'wb').write(L)
    if ini: open(os.path.join(d, 'loader.ini'), 'w').write(ini)
    for f, c in extra.items(): open(os.path.join(d, f), 'wb').write(c)
    return d
seq = 0
def loader(ini, secs=9000):
    d = folder(ini); lp = start(os.path.join(d, 'loader64.exe'), d); t = time.time()
    while k.WaitForSingleObject(lp.hp, 200) == 0x102 and time.time() - t < secs / 1000:
        b = boxes(lp)
        if b: msg = show(b); close_box(b); k.WaitForSingleObject(lp.hp, 3000); return msg, time.time() - t
    return None, time.time() - t

print('== the file'); pe = struct.unpack_from('<I', T, 0x3c)[0]
cfg = T.index(b'LENACFG!'); oep = 0x140000000 + struct.unpack_from('<I', T, cfg + 8)[0]; print('   entry %X, OEP in the protector config %X' % (0x140000000 + struct.unpack_from('<I', T, pe + 40)[0], oep))
assert T[va2off(T, 0x1400013F5):][:2] != b'\x74\x64'
print('   bytes in the file at 1400013F5:', T[va2off(T, 0x1400013F5):][:2].hex(' '))
p, _ = launch(T); expect('original, junk serial', p, False)
for name in ('Lena', 'kestrel', 'mov_eax', 'patchwork', 'OFFBY1'):
    p, _ = launch(T); expect('original, keygen serial for %s = %s' % (name, serial(name)), p, True, name, serial(name))
assert serial('Lena') == 'RC-84935-F'
p, _ = launch(T); expect('original, 3-letter name with its serial', p, False, 'abc', serial('abc'))
# what the unpacked code looks like, read from the running program
p, _ = launch(T); main_of(p, 'RegClean64')
jz = rpm(p.pid, 0x1400013E1, 0x20); chk = rpm(p.pid, 0x140001490, 8); print('   in memory at 1400013E1:', jz.hex(' ')); print('   in memory at 140001490:', chk.hex(' ')); p.kill()
assert jz[0x14:0x16] == b'\x74\x64'
# 90 90 written into the FILE at that address
p, d = launch(patched(T, {0x1400013F5: '9090'})); time.sleep(3); alive = p.poll() is None and any(w[0] == 'RegClean64' for w in wins(p.pid)); n += 1
if alive: r = register(p, 'Lena', '12345'); print('   file patched with 90 90: window up, junk serial ->', r)
else: print('   file patched with 90 90: no window')
if alive: memb = rpm(p.pid, 0x1400013F5, 2); print('   ...and in memory those two bytes became', memb.hex(' ')); assert memb != b'\x90\x90'
p.kill()

print('== patching the packed file after all: encrypt the patch with the stub\'s own key stream')
KEY, STEP, START = T[cfg + 24], T[cfg + 25], 0x140000000 + struct.unpack_from('<I', T, cfg + 16)[0]
ks = lambda va: (KEY + STEP * (va - START)) & 0xff
enc = lambda va, hx: ''.join('%02x' % (b ^ ks(va + i)) for i, b in enumerate(bytes.fromhex(hx)))
print('   key %02X, step %02X, from %X; key byte for 1400013F5 = %02X; 90 90 encrypted = %s' % (KEY, STEP, START, ks(0x1400013F5), enc(0x1400013F5, '9090')))
assert T[va2off(T, 0x1400013F5)] ^ ks(0x1400013F5) == 0x74 and enc(0x1400013F5, '9090') == '3c2b'
for tag, va, hx in (('je nopped', 0x1400013F5, '9090'), ('je made EB 00', 0x1400013F5, 'eb00'), ('check returns 1', 0x140001490, 'b801000000c3')):
    p, d = launch(patched(T, {va: enc(va, hx)})); main_of(p, 'RegClean64'); assert rpm(p.pid, va, len(hx) // 2).hex() == hx
    expect('file patched with ' + enc(va, hx) + ' = ' + tag + ' in memory', p, True)
p, d = launch(patched(T, {0x1400013F5: 'eb00'})); main_of(p, 'RegClean64'); memb = rpm(p.pid, 0x1400013F5, 2); n += 1
m = main_of(p, 'RegClean64'); settext(u.GetDlgItem(m[2], 101), 'Lena'); settext(u.GetDlgItem(m[2], 102), '12345'); u.PostMessageW(m[2], 0x111, 103, 0); time.sleep(3)
print('   file patched with a plain EB 00: memory has %s, after Register the process is %s, boxes %s' % (memb.hex(' '), 'alive' if p.poll() is None else 'gone', show(boxes(p)))); close_box(boxes(p)); p.kill()

print('== loader64.exe')
INI = '[Loader]\nTarget=regclean64.exe\nAddress1=%s\nExpect1=%s\nPatch1=%s\n'
for tag, a, e, pt in (('je nopped', '1400013F5', '74 64', '90 90'), ('je made 74 00', '1400013F5', '74 64', '74 00'), ('je made EB 00', '0x1400013F5', '74 64', 'eb 00'),
                      ('check returns 1 (mov eax,1; ret)', '140001490', chk[:6].hex(' '), 'B8 01 00 00 00 C3'), ('check returns 1 (mov al,1; ret)', '140001490', chk[:3].hex(' '), 'B0 01 C3')):
    msg, t = loader(INI % (a, e, pt)); assert msg is None, msg
    p = by_class('RegClean64'); now = rpm(p.pid, int(a, 16), len(bytes.fromhex(pt))); assert now == bytes.fromhex(pt)
    expect('loader.ini: ' + tag, p, True)
msg, t = loader(INI % ('1400013F5', '74 65', '90 90')); print('   wrong Expect: after %.1f s the loader says %s' % (t, msg)); assert msg and 'never appeared' in msg[0] and 4 < t < 9
p = by_class('RegClean64'); expect('...and the program it started is untouched', p, False)
msg, t = loader(INI % ('1400013F5', '74 64', '90')); print('   Expect 2 bytes, Patch 1 byte:', msg); assert msg and 'same number' in msg[0]
msg, t = loader('[Loader]\nTarget=regclean64.exe\nHold=140019622\nHoldBytes=48 FF E1\nAddress1=1400013F5\nExpect1=74 64\nPatch1=90 90\n'); assert msg is None, msg
p = by_class('RegClean64'); expect('loader.ini with Hold on the stub\'s jmp rcx', p, True)

print('== a loader in Python (tools/pyloader.py, the text printed in the mission)')
d = folder(); q = start(sys.executable, d, '"%s"' % os.path.join(TOOLS, 'pyloader.py')); k.WaitForSingleObject(q.hp, 15000)
c = W.DWORD(); k.GetExitCodeProcess(q.hp, ctypes.byref(c)); assert c.value == 0, c.value
p = by_class('RegClean64'); expect('pyloader.py', p, True)

print('== a debug loader: stop at the OEP with a hardware breakpoint, patch, let go')
d = folder(); dbg = Dbg(os.path.join(d, 'regclean64.exe'), desktop=DESK)
assert dbg.read(0x1400013F5, 2) != b'\x74\x64'           # still encrypted before the stub ran
assert dbg.go(oep) == oep and dbg.read(0x1400013F5, 2) == b'\x74\x64'
dbg.write(0x1400013F5, b'\x90\x90'); dbg.detach()
p = Proc(dbg.pid, dbg.hp); expect('debug loader, patched at the OEP %X' % oep, p, True)
cleanup(); print('all good: %d runs' % n)
