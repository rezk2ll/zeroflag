# Proof for mission "Before main": starfield64.exe + lena38.dll. Three places run code before the program's own entry point
# (the stub in the header, the DLL's entry point, a TLS callback) and each looks for a debugger. Here the programs are run
# under a real (small) debugger, so every check fires for real, and every patch the mission names is tried.
import sys, threading
from hidden import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from scylla_at_oep import Dbg, SI, PI, EV
EXE = target('starfield64.exe'); DLL = target('lena38.dll')
enc = lambda va, plain: bytes(p ^ ((0x51 + 0x0F * (va - 0x140001000 + i)) & 0xFF) for i, p in enumerate(plain))
def put(b, off, data): b = bytearray(b); b[off:off + len(data)] = data; return bytes(b)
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
boxtext = lambda w: ' | '.join(x[1] for x in w[3] if x[0] == 'Static' and x[1]).replace('\n', ' / ')
n = 0; seq = 0
def folder(exe, dll):
    global seq; seq += 1; d = os.path.join(WORK, 's%d' % seq); os.makedirs(d); open(os.path.join(d, 'starfield64.exe'), 'wb').write(exe)
    if dll: open(os.path.join(d, 'lena38.dll'), 'wb').write(dll)
    return d
def look(pid, res):
    for w in all_wins():
        if w[4] != pid: continue
        if w[0] == '#32770': res['box'] = '[%s] %s' % (w[1], boxtext(w)); u.PostMessageW(w[2], 0x10, 0, 0)
        if w[0] == 'TStarfield': res['stars'] = w[1]
def run(tag, exe, dll, debugged, secs=4.0):
    """start it (under a debugger or not), watch its windows for a few seconds; returns the box it showed, the star window, the exit code"""
    global n; n += 1; d = folder(exe, dll); res = {}
    si = SI(); si.cb = ctypes.sizeof(SI); si.desk = DESK; pi = PI()
    assert k.CreateProcessW(None, ctypes.create_unicode_buffer('"%s"' % os.path.join(d, 'starfield64.exe')), None, None, False, 2 if debugged else 0, None, d, ctypes.byref(si), ctypes.byref(pi)), ctypes.WinError(ctypes.get_last_error())
    t0 = time.time(); ev = EV(); first = True
    while time.time() - t0 < secs and 'exit' not in res:
        if debugged:
            if k.WaitForDebugEvent(ctypes.byref(ev), 150):
                how = 0x00010002; raw = bytes(ev.u)
                if ev.code == 1:
                    code = int.from_bytes(raw[0:4], 'little')
                    if code == 0x80000003 and first: first = False
                    else: how = 0x80010001; res.setdefault('exceptions', []).append('%X' % code)
                elif ev.code in (3, 6):
                    h = int.from_bytes(raw[0:8], 'little')
                    if h: k.CloseHandle(W.HANDLE(h))
                elif ev.code == 5: res['exit'] = '%X' % int.from_bytes(raw[0:4], 'little')
                k.ContinueDebugEvent(ev.pid, ev.tid, how)
        else:
            time.sleep(0.15)
            if k.WaitForSingleObject(pi.hp, 0) == 0: ec = W.DWORD(); k.GetExitCodeProcess(pi.hp, ctypes.byref(ec)); res['exit'] = '%X' % ec.value
        look(pi.pid, res)
        if 'stars' in res and time.time() - t0 > 2: break
    for w in all_wins():
        if w[0] == '#32770' and 'exit' not in res and w[4] != pi.pid: res['other box'] = '[%s] %s' % (w[1], boxtext(w)); u.PostMessageW(w[2], 0x10, 0, 0)
    k.TerminateProcess(pi.hp, 0)
    if debugged: k.DebugActiveProcessStop(pi.pid)
    k.WaitForSingleObject(pi.hp, 3000); print('   %-58s %s' % (tag, res)); return res
STARS = lambda r: r.get('stars', '').startswith('Starfield 64') and 'box' not in r
BOX = lambda r, title, part='': r.get('box', '').startswith('[%s]' % title) and part in r['box'] and 'stars' not in r

# ---- the patches the mission names
D_RET1 = put(DLL, 0x400, bytes.fromhex('b801000000c3'))       # mov eax, 1 / ret at the DLL's entry point
D_JMP = put(DLL, 0x414, bytes.fromhex('eb'))                  # jne -> jmp: "not DLL_PROCESS_ATTACH" every time
D_RET0 = put(DLL, 0x400, bytes.fromhex('33c0c3'))             # xor eax, eax / ret: DllMain says "failed"
assert DLL[0x400:0x416].hex() == '55564881ecd8000000488dac248000000083fa01756b'
assert EXE[:9].hex() == '4d5a4152e9f78f0100' and EXE[0x193B6:0x193B8] == b'\xff\xd0' and EXE[0x195FD:0x195FF] == b'\xff\xd0'
HIDE = (0x193B6, b'\x90\x90'); TLSCALL = (0x195FD, b'\x90\x90'); TLSRET = (0x1000, enc(0x140001000, b'\xc3')); PROG = (0x1093, enc(0x140001093, b'\x90' * 6))
print('   encrypted bytes: ret at 140001000 = %s, six nops at 140001093 = %s' % (TLSRET[1].hex(), PROG[1].hex(' ')))
assert TLSRET[1] == b'\x92' and PROG[1].hex() == '7e6d9c8bbaa9'
def ex(*ps):
    b = EXE
    for off, data in ps: b = put(b, off, data)
    return b

print('== no debugger: everything runs')
assert STARS(run('original exe + original dll', EXE, DLL, False))
assert STARS(run('fully patched exe + patched dll', ex(HIDE, TLSCALL, PROG), D_RET1, False))
r = run('original exe, no lena38.dll', EXE, None, False, 5.0)
r = run('original exe, dll whose entry point returns 0', EXE, D_RET0, False, 5.0); assert not STARS(r)

print('== under a debugger: three checks, in the order they fire')
assert BOX(run('original exe + original dll', EXE, DLL, True), 'lena38.dll', '(IsDebuggerPresent)')
for tag, d in (('mov eax,1 / ret', D_RET1), ('jne -> jmp at 10001014', D_JMP)):
    assert BOX(run('dll patched (%s): next check' % tag, EXE, d, True), 'Starfield 64 (TLS)', 'Debugger detected')
for tag, p in (('stub call nopped', TLSCALL), ('ret at the callback, encrypted', TLSRET)):
    assert BOX(run('+ TLS (%s): next check' % tag, ex(p), D_RET1, True), 'Starfield 64', 'Debugger detected')
    assert STARS(run('+ TLS (%s) + program check: runs debugged' % tag, ex(p, PROG), D_RET1, True))
assert STARS(run('all three exe patches + patched dll: runs debugged', ex(HIDE, TLSCALL, PROG), D_RET1, True))
assert BOX(run('program check patched, TLS not', ex(PROG), D_RET1, True), 'Starfield 64 (TLS)')
r = run('six PLAIN nops at file offset 1093', ex((0x1093, b'\x90' * 6), TLSCALL), D_RET1, True); assert r.get('exit') == 'C0000005'

print('== a window of class OLLYDBG on the desktop, no debugger')
class Fake:
    def __init__(s):
        s.ok = threading.Event(); threading.Thread(target=s.run, daemon=True).start(); s.ok.wait(5)
    def run(s):
        u.SetThreadDesktop.argtypes = [ctypes.c_void_p]; assert u.SetThreadDesktop(hdesk)
        WNDPROC = ctypes.WINFUNCTYPE(ctypes.c_ssize_t, W.HWND, W.UINT, W.WPARAM, W.LPARAM)
        u.DefWindowProcW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]; u.DefWindowProcW.restype = ctypes.c_ssize_t
        s.proc = WNDPROC(lambda h, m, wp, lp: u.DefWindowProcW(h, m, wp, lp))
        class WC(ctypes.Structure):
            _fields_ = [('style', W.UINT), ('proc', WNDPROC), ('ce', ctypes.c_int), ('we', ctypes.c_int), ('hi', W.HANDLE), ('icon', W.HANDLE), ('cur', W.HANDLE), ('br', W.HANDLE), ('menu', W.LPCWSTR), ('name', W.LPCWSTR)]
        k.GetModuleHandleW.restype = W.HANDLE; wc = WC(); wc.proc = s.proc; wc.name = 'OLLYDBG'; wc.hi = k.GetModuleHandleW(None); u.RegisterClassW(ctypes.byref(wc))
        u.CreateWindowExW.restype = W.HWND
        u.CreateWindowExW.argtypes = [W.DWORD, W.LPCWSTR, W.LPCWSTR, W.DWORD, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, W.HWND, W.HMENU, W.HINSTANCE, ctypes.c_void_p]
        s.hwnd = u.CreateWindowExW(0, 'OLLYDBG', 'OllyDbg', 0x10CF0000, 0, 0, 300, 200, None, None, wc.hi, None); s.ok.set()
        msg = W.MSG()
        while u.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0: u.DispatchMessageW(ctypes.byref(msg))
f = Fake(); assert f.hwnd
assert BOX(run('original exe + original dll', EXE, DLL, False), 'lena38.dll', '(FindWindowA)')
assert BOX(run('original exe + patched dll: the program finds it itself', EXE, D_RET1, False), 'Starfield 64', 'Debugger detected')
assert STARS(run('fully patched exe + patched dll', ex(HIDE, TLSCALL, PROG), D_RET1, False))
u.PostMessageW(f.hwnd, 0x10, 0, 0); time.sleep(0.5)

print('== the hidden thread')
def dbg(exe, dll): d = folder(exe, dll); return Dbg(os.path.join(d, 'starfield64.exe'), desktop=DESK)
g = dbg(EXE, D_RET1); rip = g.go(0x1400193B6); print('   stopped at %X, rax = %X' % (rip, g.reg('rax')))
try: g.go(0x14001952F); print('   breakpoint after the call: stopped?!'); hidden_ok = False
except SystemExit as e: print('   breakpoint after the hiding call:', e); hidden_ok = True
except AssertionError as e: print('   breakpoint after the hiding call:', e); hidden_ok = True; g.pending = None
g.kill(); assert hidden_ok
g = dbg(EXE, D_RET1); g.go(0x1400193B6); g.reg('rip', 0x1400193B8); rip = g.go(0x14001952F); print('   call skipped (rip moved to 1400193B8): breakpoint at %X fires, rcx -> %r' % (rip, g.read(g.reg('rcx'), 10))); assert rip == 0x14001952F
calls = []
for i in range(3):
    g.go(0x1400195FD); calls.append('%X' % g.reg('rax'))
    if i < 2: g.go(0x1400195FF)
    else: g.reg('rip', 0x1400195FF)      # ours: step over it, or it finds this debugger
print('   TLS callbacks the stub calls:', calls); assert calls == ['140001A00', '140001A80', '140001000']
rip = g.go(0x140019683); oep = g.reg('rcx'); print('   jmp rcx at %X, rcx = %X' % (rip, oep)); assert oep == 0x1400015B0
print('   IAT slot 140012DC0 -> %X -> %X' % (int.from_bytes(g.read(0x140012DC0, 8), 'little'), int.from_bytes(g.read(0x100021B0, 8), 'little'))); assert int.from_bytes(g.read(0x140012DC0, 8), 'little') == 0x100021B0
g.kill()
g = dbg(ex(HIDE), D_RET1); rip = g.go(0x14001952F); print('   call nopped in the file: breakpoint at %X fires' % rip); assert rip == 0x14001952F; g.kill()
cleanup(); print('all good: %d runs' % n)
