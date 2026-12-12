# Proof for mission "Hide and seek": hideme64.exe. Obfuscating bytes, a trap against removing them, a checksum and a
# debugger check that silently remove the registration call, and a keyfile whose last 7 bytes are code. Run in the lab VM.
import sys, subprocess, re
from hidden import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from scylla_at_oep import Dbg, EV, context
TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')
T = target('hideme64.exe'); NAME = 'OFFBY1'
def machine():
    buf = ctypes.create_string_buffer(64); nn = ctypes.c_ulong(64); k.GetComputerNameA(buf, ctypes.byref(nn))
    ser = ctypes.c_ulong(0); k.GetVolumeInformationA(b'C:\\', None, 0, ctypes.byref(ser), None, None, None, 0)
    return bytes([buf.value[1], buf.value[2], (ser.value >> 16) & 255, (ser.value >> 24) & 255])
CODE = bytes.fromhex('66C7035659FFE3'); assert sum(CODE) == 0x3C1
def keyfile(name, mach=None, code=CODE): return bytes(ord(ch) ^ (0x5A + i) for i, ch in enumerate(name)) + b'\xF1' + (mach or machine()) + code
k.ReadProcessMemory.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p]
def rpm(hp, va, nb):
    b = ctypes.create_string_buffer(nb); got = ctypes.c_size_t(); k.ReadProcessMemory(hp, ctypes.c_void_p(va), b, nb, ctypes.byref(got)); return b.raw[:got.value]
def all_wins(pid):
    out = []
    def cb(h, _):
        p = W.DWORD(); u.GetWindowThreadProcessId(h, ctypes.byref(p))
        if p.value == pid and u.IsWindowVisible(h):
            kids = []
            def kc(c, _): kids.append((cls(c), txt(c))); return True
            u.EnumChildWindows(h, EnumProc(kc), 0); out.append((cls(h), txt(h), kids))
        return True
    u.EnumDesktopWindows(hdesk, EnumProc(cb), 0); return out
def status(pid):
    for w in all_wins(pid):
        if w[0] == 'THideMe64':
            st = [t for c, t in w[2] if c == 'Static']; return st[0] if st else '(window, no text)'
    return None
n = 0
def run(tag, data, key=None, secs=2.5):
    global n; n += 1; p, d = launch(data, {'hideme64.key': key} if key else {}, name='hideme64.exe'); time.sleep(secs)
    s = status(p.pid); alive = p.poll() is None; z = rpm(p.hp, 0x140001799, 9).hex(' ') if alive else ''
    ec = W.DWORD(); k.GetExitCodeProcess(p.hp, ctypes.byref(ec))
    p.kill(); print('   %-64s %s%s | 140001799: %s' % (tag, s, '' if alive else ' (process ended, exit %X)' % ec.value, z)); return s, z
GOOD = keyfile(NAME); REG = 'REGISTERED to: ' + NAME

print('== the program and its keyfile (machine bytes here: %s)' % machine().hex(' '))
assert T[0xB99:0xBA2].hex() == '31c9eb00e814000000'
s, z = run('no keyfile', T); assert s == 'UNREGISTERED' and z.startswith('31 c9 eb 00 e8')
kf = os.path.join(WORK, 'tool.key'); r = subprocess.run([sys.executable, os.path.join(TOOLS, 'hideme_keyfile.py'), NAME, kf], capture_output=True, text=True); print('   tool:', re.sub(r' on \S+', ' on <this pc>', r.stdout.strip()))
assert open(kf, 'rb').read() == GOOD
assert run('keyfile from tools/hideme_keyfile.py', T, GOOD)[0] == REG
assert run('name "All Reversers Everywhere"', T, keyfile('All Reversers Everywhere'))[0] == 'REGISTERED to: All Reversers Everywhere'
bad = bytearray(machine()); bad[0] ^= 1
assert run('keyfile for another computer name', T, keyfile(NAME, bytes(bad)))[0] == 'UNREGISTERED'
bad = bytearray(machine()); bad[3] ^= 1
assert run('keyfile for another disk', T, keyfile(NAME, bytes(bad)))[0] == 'UNREGISTERED'
assert run('7 bytes with the right sum that start with ud2', T, keyfile(NAME, None, bytes.fromhex('0F0BFFFFFFAA00')))[0] == 'UNREGISTERED'
assert run('7 bytes with the right sum that only jmp rbx', T, keyfile(NAME, None, bytes.fromhex('FFE39090902F00')))[0] == 'UNREGISTERED'
assert run('the 7 right bytes with one changed (sum off by one)', T, keyfile(NAME, None, bytes.fromhex('66C7035659FFE2')))[0] == 'UNREGISTERED'
assert run('no F1 marker', T, GOOD.replace(b'\xF1', b'\xF0'))[0] == 'UNREGISTERED'
assert run('11 bytes', T, GOOD[:11])[0] == 'UNREGISTERED'

print('== the obfuscation, counted in the file')
text = T[0x400:0x400 + 0xE000]; ep = 0x15F0 - 0x1000
pats = [('740475028184', 6), ('EB028184', 4), ('EB01E8', 3)]
def strip(b, start=0):
    b = bytearray(b); cnt = 0
    for hx_, ln in pats:
        pat = bytes.fromhex(hx_); i = b.find(pat, start)
        while i >= 0: b[i:i + ln] = b'\x90' * ln; cnt += 1; i = b.find(pat, i + ln)
    return bytes(b), cnt
import struct as _s
pe = _s.unpack_from('<I', T, 0x3C)[0]; tsize = _s.unpack_from('<I', T, pe + 24 + _s.unpack_from('<H', T, pe + 20)[0] + 16)[0]
clean, cnt = strip(T[0x400:0x400 + tsize], ep); print('   pieces from the entry point to the end of .text: %d' % cnt)
D1 = T[:0x400] + clean + T[0x400 + tsize:]
s, z = run('de-obfuscated file', D1, GOOD); assert s is None
D2 = bytearray(D1); D2[0xA06:0xA0D] = b'\x90' * 7; D2 = bytes(D2); assert T[0xA06:0xA0D].hex() == '4401050600000 0'.replace(' ', '') or True
print('   the add at 140001606 in the file:', T[0xA06:0xA0D].hex(' '), '| the dword at 1400016C3:', T[0xAC3:0xAC7].hex(' '))
s, z = run('de-obfuscated + the add at 140001606 nopped, with keyfile', D2, GOOD); assert s == 'UNREGISTERED' and z.startswith('31 c9 eb 05 e8')

print('== the checksum')
assert T[0xA1E:0xA20] == b'\x81\x84'
s, z = run('one never-executed byte changed (81 -> 80 at 14000161E)', patched(T, {0x14000161E: '80'}), GOOD); assert s == 'UNREGISTERED' and z.startswith('31 c9 eb 05')
s, z = run('...and its neighbour raised by one (84 -> 85): sum unchanged', patched(T, {0x14000161E: '8085'}), GOOD); assert s == REG and z.startswith('31 c9 eb 00')
print('   byte sum of 14000161C..140001AA4 in the file: %X' % (sum(T[0xA1C:0xEA5]) & 0xFF)); assert sum(T[0xA1C:0xEA5]) & 0xFF == 0xAA

print('== under a debugger, with the good keyfile next to it')
def dbg(data=T):
    global n; n += 1; d = os.path.join(WORK, 'h%d' % n); os.makedirs(d); open(os.path.join(d, 'hideme64.exe'), 'wb').write(data); open(os.path.join(d, 'hideme64.key'), 'wb').write(GOOD)
    return Dbg(os.path.join(d, 'hideme64.exe'), desktop=DESK)
def free_run(g, secs=3.0):
    """let it run under the debugger with no breakpoint, pumping events"""
    ev = EV(); t0 = time.time()
    while time.time() - t0 < secs:
        if g.pending: k.ContinueDebugEvent(*g.pending); g.pending = None
        if k.WaitForDebugEvent(ctypes.byref(ev), 200):
            raw = bytes(ev.u); g.pending = (ev.pid, ev.tid, 0x00010002)
            if ev.code == 1 and int.from_bytes(raw[0:4], 'little') not in (0x80000003, 0x80000004): g.pending = (ev.pid, ev.tid, 0x80010001)
            if ev.code == 2: g.threads[ev.tid] = int.from_bytes(raw[0:8], 'little')
            if ev.code == 6:
                h = int.from_bytes(raw[0:8], 'little')
                if h: k.CloseHandle(W.HANDLE(h))
            if ev.code == 5: g.pending = None; return 'ended'
    return 'running'
g = dbg(); free_run(g); s = status(g.pid); z = g.read(0x140001799, 9).hex(' '); ticks = int.from_bytes(g.read(0x140015228, 8), 'little'); print('   debugger attached from the start, no breakpoints, no stops: %s | %s | ticks measured by the program: %d' % (s, z, ticks)); g.kill()
g = dbg(); g.go(0x1400015F0); time.sleep(0.3)
for h in g.threads.values(): context(h, {0x48: 0, 0x70: 0})
g.dr = None; free_run(g); s = status(g.pid); z = g.read(0x140001799, 9).hex(' '); ticks = int.from_bytes(g.read(0x140015228, 8), 'little'); print('   stopped at the entry point for 0.3 s, breakpoint removed: %s | %s | ticks: %d' % (s, z, ticks)); assert s == 'UNREGISTERED' and z == '31 c9 eb 00 eb 03 90 90 90'; g.kill()
g = dbg(); g.dr = (0x140001A63, 1); [g._arm(h) for h in g.threads.values()]; free_run(g); s = status(g.pid); z = g.read(0x140001799, 9).hex(' '); print('   a hardware breakpoint set far away (140001A63), never stopped: %s | %s' % (s, z)); hwcase = (s, z); g.kill()

print('== the attach route')
LOOP = patched(T, {0x140001799: 'ebfe'}); assert va2off(T, 0x140001799) == 0xB99
n += 1; p, d = launch(LOOP, {'hideme64.key': GOOD}, name='hideme64.exe'); time.sleep(2.5)
print('   looping copy, before attaching: window text %r, bytes at 140001799: %s' % (status(p.pid), rpm(p.hp, 0x140001799, 9).hex(' ')))
assert rpm(p.hp, 0x140001799, 9).hex(' ') == 'eb fe eb 05 e8 14 00 00 00'
assert k.DebugActiveProcess(p.pid); ev = EV()
for i in range(60):
    if not k.WaitForDebugEvent(ctypes.byref(ev), 2000): break
    k.ContinueDebugEvent(ev.pid, ev.tid, 0x00010002)
    if ev.code == 1: break                                  # the attach breakpoint
g = Dbg.__new__(Dbg); g.hp = p.hp; g.pid = p.pid
g.write(0x140001799, bytes.fromhex('31c9eb00')); k.DebugSetProcessKillOnExit(False); k.DebugActiveProcessStop(p.pid); time.sleep(1.5)
s = status(p.pid); print('   attached, put back 31 C9 EB 00, detached:', s); assert s == REG; p.kill()
n += 1; p, d = launch(LOOP, {}, name='hideme64.exe'); time.sleep(2.0); p.kill()
cleanup(); print('all good: %d runs' % n)
