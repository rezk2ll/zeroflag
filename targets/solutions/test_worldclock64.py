# Proof for mission "Layers": worldclock64.exe = a compressor around a protector. Run in the lab VM under a real (small)
# debugger, so the protector's checks fire for real: what each trap does when you walk into it, the route to the OEP that
# avoids them all, and the dumps (Scylla's library) at the halfway point and at the OEP.
import sys, subprocess, threading
from hidden import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import scylla_at_oep as S
from scylla_at_oep import Dbg, EV, context, scylla
T = target('worldclock64.exe'); RBX = 0x140019AD0; OEP = 0x140001660
q = lambda g, a: int.from_bytes(g.read(a, 8), 'little')

class D(Dbg):
    """Dbg plus: stop on the program's own exceptions, and software breakpoints (a CC byte, put back when hit)"""
    sw = None
    def bp(self, addr): self.sw = self.sw or {}; self.sw[addr] = self.read(addr, 1); self.write(addr, b'\xCC')
    def run(self, stop_exc=False, secs=20):
        ev = EV(); seen_first = getattr(self, 'seen_first', False)
        while True:
            if self.pending: k.ContinueDebugEvent(*self.pending); self.pending = None
            if not k.WaitForDebugEvent(ctypes.byref(ev), int(secs * 1000)): return ('quiet',)
            raw = bytes(ev.u); self.pending = (ev.pid, ev.tid, 0x00010002)
            if ev.code == 2: self.threads[ev.tid] = int.from_bytes(raw[0:8], 'little')
            elif ev.code == 6:
                h = int.from_bytes(raw[0:8], 'little')
                if h: k.CloseHandle(W.HANDLE(h))
            elif ev.code == 5: self.pending = None; return ('exit', int.from_bytes(raw[0:4], 'little'))
            elif ev.code == 1:
                code = int.from_bytes(raw[0:4], 'little'); addr = int.from_bytes(raw[16:24], 'little'); first = int.from_bytes(raw[152:156], 'little')
                self.ht = self.threads[ev.tid]
                if code == 0x80000004: return ('hw', addr)
                if code == 0x80000003:
                    if self.sw and addr in self.sw: self.write(addr, self.sw.pop(addr)); self.reg('rip', addr); return ('bp', addr)
                    if not seen_first: self.seen_first = seen_first = True; continue
                self.pending = (ev.pid, ev.tid, 0x80010001)     # the program's own handlers get it
                if stop_exc: return ('exc', code, addr, 'first chance' if first else 'LAST chance')
    def hw(self, addr): self.dr = (addr, 1); [self._arm(h) for h in self.threads.values()]
    def nohw(self):
        for h in self.threads.values(): context(h, {0x48: 0, 0x70: 0})
        self.dr = None
    def to(self, addr): self.hw(addr); r = self.run(); self.nohw(); return r
    def end(self, secs=6):
        """let it run and say how it ended: (result, the exceptions on the way)"""
        seen = []
        while True:
            r = self.run(stop_exc=True, secs=secs)
            if r[0] in ('exit', 'quiet'): return ('exit %X' % r[1] if r[0] == 'exit' else 'still running, no event for %d s' % secs), seen
            seen.append('%X at %X (%s)' % r[1:4])
def all_wins():
    out = []
    def cb(h, _):
        p = W.DWORD(); u.GetWindowThreadProcessId(h, ctypes.byref(p))
        if u.IsWindowVisible(h): out.append((cls(h), txt(h), h, p.value))
        return True
    u.EnumDesktopWindows(hdesk, EnumProc(cb), 0); return out
clocks = lambda: [w for w in all_wins() if w[1].startswith('WorldClock')]
def killall(): subprocess.run('taskkill /f /im worldclock64.exe', capture_output=True, shell=True); time.sleep(0.8)
seq = 0
def folder(data=T, name='worldclock64.exe'):
    global seq; seq += 1; d = os.path.join(WORK, 'w%d' % seq); os.makedirs(d); open(os.path.join(d, name), 'wb').write(data); return os.path.join(d, name)
def dbg(data=T): return D(folder(data), desktop=DESK)
def outside(data=T, name='worldclock64.exe'):
    p = start(folder(data, name), None); time.sleep(4.5); return p
JUNK = [bytes.fromhex(x) for x in ('E800000000E801000000E9EB01C74883C410', '9C504831C07401E8589D', 'EB020F0B', '9C4887C94887D2488D6424009D')]
junk = lambda mem: sum(mem.count(j) for j in JUNK)

killall()        # nothing left over from an earlier run
print('== outside a debugger')
p = outside(); c = clocks(); pids = sorted({w[3] for w in c}); print('   windows: %s, first process still alive: %s' % ([w[1] for w in c], p.poll() is None))
assert len(c) == 1 and p.poll() is not None and c[0][3] != p.pid      # the copy we started is gone; the clock belongs to the one it started
killall()

print('== the compressor: the ESP trick, by another road')
g = dbg(); assert g.to(0x14001B123)[0] == 'hw'; rsp0 = g.reg('rsp')
g.dr = (rsp0 - 8, 1 | (3 << 16) | (2 << 18)); [g._arm(h) for h in g.threads.values()]; r = g.run(); g.nohw()   # access, 8 bytes, on the first pushed register
print('   access breakpoint on the pushed rbx: first hit at %X' % g.reg('rip'))
g.dr = (rsp0 - 32, 1 | (3 << 16) | (2 << 18)); [g._arm(h) for h in g.threads.values()]
stops = []
for i in range(6):
    r = g.run(); stops.append(g.reg('rip'))
    if stops[-1] == 0x14001B1EB: break
g.nohw(); print('   access breakpoint on the last pushed register stops at', ['%X' % s for s in stops]); assert stops[-1] == 0x14001B1EB
assert g.to(0x14001B1EE)[0] == 'hw'; print('   jmp rax at 14001B1EE, rax = %X' % g.reg('rax')); assert g.reg('rax') == 0x140019000
assert g.to(0x140019000)[0] == 'hw'; print('   at 140019000:', g.read(0x140019000, 4).hex(' '), '| junk pieces in layer 1 (140019000..14001934C): %d' % junk(g.read(0x140019000, 0x34D)))
half = os.path.join(WORK, 'half.exe'); r = scylla(g.pid, 0x140000000, 0x140019000, half, iat=0x140012D90, size=0x220); g.kill(); assert r['dump'] and r['fix'] == 0
H = open(r['fixed'], 'rb').read()
p = outside(H); c = clocks(); print('   halfway dump: clock windows %d, the process we started still alive: %s' % (len(c), p.poll() is None)); assert len(c) == 1 and p.poll() is not None
killall()

print('== walking into the traps, one at a time')
g = dbg(); r = g.end(); c = clocks(); print('   just run it under the debugger: %s; clock windows now: %d (process %s, ours was %d)' % (r, len(c), [w[3] for w in c], g.pid))
assert r[0] == 'exit 0' and len(c) == 1 and c[0][3] != g.pid; g.kill(); killall()
outside()                                                    # from here on a copy is running, so the protector does not restart itself
g = dbg(); assert g.to(0x1400190BD)[0] == 'hw'; time.sleep(0.5); r = g.end(); print('   half a second between the two rdtsc:', r); assert r[0] != 'exit 0' and not r[1][0].startswith('C0000005 at 140019271'); g.kill()
g = dbg(); gpa = ctypes.cast(k.GetProcAddress, ctypes.c_void_p).value; g.to(0x14001B123); g.write(gpa, b'\xCC'); r = g.end(); print('   CC on kernel32.GetProcAddress:', r); assert not r[1][0].startswith('C0000005 at 140019271'); g.kill()
g = dbg(); r = g.to(0x1400192A2); layer2 = g.read(0x14001934D, 12); print('   hardware breakpoint on 1400192A2 from the start: %s, rdi = %X, flag [rbx+90] = %X, layer 2 starts %s' % (r, g.reg('rdi'), g.read(RBX + 0x90, 1)[0], layer2.hex(' ')))
assert g.reg('rdi') == 0x1400192A2 and g.read(RBX + 0x90, 1)[0] & 1; BAD2 = layer2; g.kill()

def route(g, log=True, upto=None):
    """the way to the OEP that the mission gives. Returns the value at 14001A042."""
    r = g.run(stop_exc=True); assert r[:3] == ('exc', 0xC0000005, 0x140019271), r
    if log: print('   exception 1:', '%X at %X' % r[1:3], r[3])
    g.bp(0x1400192A2); assert g.run() == ('bp', 0x1400192A2)
    if log: print('   at 1400192A2: rdi = %X, flag = %X, layer 2 starts %s, junk pieces in layer 2: %d' % (g.reg('rdi'), g.read(RBX + 0x90, 1)[0], g.read(0x14001934D, 12).hex(' '), junk(g.read(0x14001934D, 0x3EF))))
    assert g.reg('rdi') == 0 and g.read(0x14001934D, 12) != BAD2
    if upto == 'layer2': return
    g.bp(0x140019527); assert g.run() == ('bp', 0x140019527)
    if log: print('   at 140019527 (mutex found, no restart): junk pieces in layer 3: %d' % junk(g.read(0x14001973C, 0x305)))
    r = g.run(stop_exc=True); assert r[:3] == ('exc', 0xC0000094, 0x1400197A3), r
    if log: print('   exception 2:', '%X at %X' % r[1:3], r[3])
    g.bp(0x1400197A9); assert g.run() == ('bp', 0x1400197A9)
    if upto == 'layer3': return
    assert g.to(0x14001997B) == ('hw', 0x14001997B); g.reg('rip', 0x140019981)
    assert g.to(0x1400199F4) == ('hw', 0x1400199F4); flag = g.read(RBX + 0x90, 1)[0]
    if log: print('   at 1400199F4: debug port value %X, flag [rbx+90] = %X' % (q(g, RBX + 0x88), flag))
    g.write(RBX + 0x90, b'\x00')
    assert g.to(0x14001A03B) == ('hw', 0x14001A03B)
    return q(g, 0x14001A042), flag

print('== the route to the OEP')
g = dbg(); oep, flag = route(g); print('   [14001A042] = %X' % oep); assert oep == OEP and flag == 4
h1 = sum(int.from_bytes(g.read(0x140019000 + 4 * i, 4), 'little') for i in range(0x2B3)) & 0xFFFFFFFF if False else None
assert g.to(OEP) == ('hw', OEP); print('   at the OEP:', g.read(OEP, 4).hex(' '))
old = W.DWORD(); print('   reading 140019000 at the OEP: ', end='')
try: g.read(0x140019000, 16); print('readable'); noaccess = False
except AssertionError as e: print('fails (%s)' % str(e)[:90]); noaccess = True
assert noaccess
out = os.path.join(WORK, 'wc_dump.exe'); r = scylla(g.pid, 0x140000000, OEP, out, iat=0x140012D90, size=0x220); print('   Scylla with the page unreadable:', r['dump'], r['fix'])
k.VirtualProtectEx(g.hp, ctypes.c_void_p(0x140019000), 0x1000, 0x40, ctypes.byref(old)); print('   page rights were %X, now 40' % old.value)
out2 = os.path.join(WORK, 'wc_dump2.exe'); r2 = scylla(g.pid, 0x140000000, OEP, out2, iat=0x140012D90, size=0x220); g.kill(); assert r2['dump'] and r2['fix'] == 0
killall()
DUMP = open(r2['fixed'], 'rb').read()
p = outside(DUMP); c = clocks(); print('   final dump, nothing else running: clock windows %d, same process: %s' % (len(c), c and c[0][3] == p.pid)); assert len(c) == 1 and c[0][3] == p.pid and p.poll() is None
killall()
if r['dump'] and r['fix'] == 0:
    p = outside(open(r['fixed'], 'rb').read()); c = clocks(); print('   the dump made with the page unreadable: clock windows %d' % len(c)); killall()

print('== with an x64dbg-titled window on the desktop')
class Fake:
    def __init__(s): s.ok = threading.Event(); threading.Thread(target=s.run, daemon=True).start(); s.ok.wait(5)
    def run(s):
        u.SetThreadDesktop.argtypes = [ctypes.c_void_p]; assert u.SetThreadDesktop(hdesk)
        WNDPROC = ctypes.WINFUNCTYPE(ctypes.c_ssize_t, W.HWND, W.UINT, W.WPARAM, W.LPARAM)
        u.DefWindowProcW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]; u.DefWindowProcW.restype = ctypes.c_ssize_t
        s.proc = WNDPROC(lambda h, m, wp, lp: u.DefWindowProcW(h, m, wp, lp))
        class WC(ctypes.Structure):
            _fields_ = [('style', W.UINT), ('proc', WNDPROC), ('ce', ctypes.c_int), ('we', ctypes.c_int), ('hi', W.HANDLE), ('icon', W.HANDLE), ('cur', W.HANDLE), ('br', W.HANDLE), ('menu', W.LPCWSTR), ('name', W.LPCWSTR)]
        k.GetModuleHandleW.restype = W.HANDLE; wc = WC(); wc.proc = s.proc; wc.name = 'ZfFakeQt'; wc.hi = k.GetModuleHandleW(None); u.RegisterClassW(ctypes.byref(wc))
        u.CreateWindowExW.restype = W.HWND
        u.CreateWindowExW.argtypes = [W.DWORD, W.LPCWSTR, W.LPCWSTR, W.DWORD, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, W.HWND, W.HMENU, W.HINSTANCE, ctypes.c_void_p]
        s.hwnd = u.CreateWindowExW(0, 'ZfFakeQt', 'x64dbg - File: worldclock64.exe', 0x10CF0000, 0, 0, 300, 200, None, None, wc.hi, None); s.ok.set()
        msg = W.MSG()
        while u.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0: u.DispatchMessageW(ctypes.byref(msg))
f = Fake(); assert f.hwnd
p = outside(); c = clocks(); print('   no debugger, only the window title: clock windows %d' % len(c)); killall()
assert len(c) == 0
u.PostMessageW(f.hwnd, 0x10, 0, 0); time.sleep(0.5); killall(); outside(); assert len(clocks()) == 1; f = Fake(); assert f.hwnd      # a copy first, then the window
g = dbg(); oep, flag = route(g); print('   debugged: flag = %X, [14001A042] = %X' % (flag, oep)); assert flag == 6 and oep == OEP; g.kill()
u.PostMessageW(f.hwnd, 0x10, 0, 0); time.sleep(0.5); killall(); outside(); assert len(clocks()) == 1

print('== the traps after layer 3')
g = dbg(); route(g, False, 'layer3'); r = g.end(); print('   let the ud2 run under a debugger:', r); g.kill()
g = dbg(); route(g, False, 'layer3'); g.to(0x14001997B); g.reg('rip', 0x140019981); r = g.end(); print('   ud2 skipped, flag left alone:', r); g.kill()
g = dbg(); route(g, False, 'layer3'); g.write(0x140019000, b'\x90'); g.to(0x14001997B); g.reg('rip', 0x140019981); g.to(0x1400199F4); g.write(RBX + 0x90, b'\x00')
assert g.read(0x140019A85, 3) == bytes.fromhex('488905'); assert g.to(0x140019A8C) == ('hw', 0x140019A8C)       # right after mov [14001A042], rax
bad = q(g, 0x14001A042); print('   one byte of the stub changed (9C -> 90 at 140019000): [14001A042] = %X, code at 140001660 = %s' % (bad, g.read(OEP, 4).hex(' '))); assert bad != OEP
out3 = os.path.join(WORK, 'wc_bad.exe'); r3 = scylla(g.pid, 0x140000000, OEP, out3, iat=0x140012D90, size=0x220)
r = g.end(); print('   ...and running on:', r); g.kill()
killall()
home = os.path.expanduser('~')
for nm, data in (('zf_wc_half.exe', H), ('zf_wc_dump.exe', DUMP), ('zf_wc_bad.exe', open(r3['fixed'], 'rb').read() if r3['fix'] == 0 else open(out3, 'rb').read())): open(os.path.join(home, nm), 'wb').write(data)
cleanup(); print('all good')
