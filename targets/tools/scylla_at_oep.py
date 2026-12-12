# Does what you do by hand in x64dbg + Scylla, without a window, so the unpacking missions can be proven by a script:
#   run the packed program under a small debugger with a hardware breakpoint on the OEP,
#   and when it stops there, call Scylla's own library (Scylla.dll, shipped with x64dbg) for
#   IAT Autosearch, Dump and Fix Dump: the same three buttons.
# usage: python scylla_at_oep.py <packed.exe> <OEP hex> <out_dump.exe> [IAT VA hex] [IAT size hex]
# writes <out_dump.exe> (Dump) and <out_dump>_SCY.exe (Fix Dump); prints what Scylla found.
import ctypes, ctypes.wintypes as W, os, sys

k = ctypes.WinDLL('kernel32', use_last_error=True)
SCYLLA = r'C:\Tools\x64dbg\release\x64\Scylla.dll'


class SI(ctypes.Structure):
    _fields_ = [('cb', W.DWORD), ('r', W.LPWSTR), ('desk', W.LPWSTR), ('title', W.LPWSTR)] + [('d%d' % i, W.DWORD) for i in range(8)] + \
               [('w1', W.WORD), ('w2', W.WORD), ('p', ctypes.c_void_p), ('h1', W.HANDLE), ('h2', W.HANDLE), ('h3', W.HANDLE)]


class PI(ctypes.Structure):
    _fields_ = [('hp', W.HANDLE), ('ht', W.HANDLE), ('pid', W.DWORD), ('tid', W.DWORD)]


class EV(ctypes.Structure):  # DEBUG_EVENT, 64-bit: code, pid, tid, then a union that starts at offset 16
    _fields_ = [('code', W.DWORD), ('pid', W.DWORD), ('tid', W.DWORD), ('pad', W.DWORD), ('u', ctypes.c_ubyte * 160)]


k.WaitForDebugEvent.argtypes = [ctypes.c_void_p, W.DWORD]
k.ContinueDebugEvent.argtypes = [W.DWORD, W.DWORD, W.DWORD]
k.GetThreadContext.argtypes = [W.HANDLE, ctypes.c_void_p]
k.SetThreadContext.argtypes = [W.HANDLE, ctypes.c_void_p]
k.TerminateProcess.argtypes = [W.HANDLE, W.UINT]
k.ReadProcessMemory.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p]
k.WriteProcessMemory.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t, ctypes.c_void_p]
k.VirtualProtectEx.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_size_t, W.DWORD, ctypes.c_void_p]
k.FlushInstructionCache.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_size_t]


def context(ht, change=None):
    """read the thread's CONTEXT (1232 bytes, 16-aligned); change = {offset: qword} writes it back"""
    raw = ctypes.create_string_buffer(1232 + 16)
    base = (ctypes.addressof(raw) + 15) & ~15
    buf = (ctypes.c_ubyte * 1232).from_address(base)
    ctypes.c_uint32.from_address(base + 0x30).value = 0x10001F  # CONTEXT_ALL on AMD64
    assert k.GetThreadContext(ht, base), ctypes.WinError(ctypes.get_last_error())
    if change:
        for off, v in change.items():
            ctypes.c_uint64.from_address(base + off).value = v
        assert k.SetThreadContext(ht, base), ctypes.WinError(ctypes.get_last_error())
    return bytes(buf), raw


class Dbg:
    """a very small debugger: start a program, and run it until a hardware breakpoint fires"""
    def __init__(self, exe, cwd=None, desktop=None):
        si = SI(); si.cb = ctypes.sizeof(SI); si.desk = desktop; pi = PI()
        ok = k.CreateProcessW(None, ctypes.create_unicode_buffer('"%s"' % exe), None, None, False, 2, None, cwd or os.path.dirname(exe), ctypes.byref(si), ctypes.byref(pi))
        assert ok, ctypes.WinError(ctypes.get_last_error())
        self.hp, self.pid, self.threads, self.pending, self.ht, self.dr = pi.hp, pi.pid, {}, None, None, None
        self._pump(until_created=True)

    def _arm(self, ht):
        if self.dr: context(ht, {0x48: self.dr[0], 0x70: self.dr[1]})

    def _pump(self, until_created=False):
        ev = EV()
        while True:
            if self.pending: k.ContinueDebugEvent(self.pending[0], self.pending[1], self.pending[2]); self.pending = None
            assert k.WaitForDebugEvent(ctypes.byref(ev), 20000), 'nothing happened for 20 seconds'
            u = bytes(ev.u); self.pending = (ev.pid, ev.tid, 0x00010002)  # DBG_CONTINUE
            if ev.code == 3:  # CREATE_PROCESS: hFile, hProcess, hThread
                hfile, _, hthread = [int.from_bytes(u[i:i + 8], 'little') for i in (0, 8, 16)]
                self.threads[ev.tid] = hthread; self.ht = hthread
                if hfile: k.CloseHandle(W.HANDLE(hfile))
                if until_created: return
            elif ev.code == 2:  # CREATE_THREAD
                self.threads[ev.tid] = int.from_bytes(u[0:8], 'little'); self._arm(self.threads[ev.tid])
            elif ev.code == 6:  # LOAD_DLL
                h = int.from_bytes(u[0:8], 'little')
                if h: k.CloseHandle(W.HANDLE(h))
            elif ev.code == 5:  # EXIT_PROCESS
                self.pending = None; raise SystemExit('the program ended (exit code %X)' % int.from_bytes(u[0:4], 'little'))
            elif ev.code == 1:  # EXCEPTION: code at 0, address at 16
                code = int.from_bytes(u[0:4], 'little'); addr = int.from_bytes(u[16:24], 'little')
                if code == 0x80000004:
                    self.ht = self.threads[ev.tid]; return addr
                if code != 0x80000003: self.pending = (ev.pid, ev.tid, 0x80010001)  # not ours: the program's own handlers get it

    def go(self, addr, kind='x', size=1):
        """run until the hardware breakpoint fires. kind: x = execute at addr, w = write to addr, a = read or write. Returns RIP."""
        rw = {'x': 0, 'w': 1, 'a': 3}[kind]; ln = {1: 0, 2: 1, 8: 2, 4: 3}[size if kind != 'x' else 1]
        self.dr = (addr, 1 | (rw << 16) | (ln << 18))
        for ht in self.threads.values(): self._arm(ht)
        self._pump()
        return self.reg('rip')

    def reg(self, name, value=None):
        off = dict(rax=0x78, rcx=0x80, rdx=0x88, rbx=0x90, rsp=0x98, rbp=0xA0, rsi=0xA8, rdi=0xB0, rip=0xF8)[name]
        ctx, _ = context(self.ht, {off: value} if value is not None else None)
        return int.from_bytes(ctx[off:off + 8], 'little')

    def read(self, addr, n):
        b = ctypes.create_string_buffer(n); got = ctypes.c_size_t()
        assert k.ReadProcessMemory(self.hp, ctypes.c_void_p(addr), b, n, ctypes.byref(got)), ctypes.WinError(ctypes.get_last_error())
        return b.raw

    def write(self, addr, data):
        old = W.DWORD(); k.VirtualProtectEx(self.hp, ctypes.c_void_p(addr), len(data), 0x40, ctypes.byref(old))
        got = ctypes.c_size_t()
        assert k.WriteProcessMemory(self.hp, ctypes.c_void_p(addr), data, len(data), ctypes.byref(got)), ctypes.WinError(ctypes.get_last_error())
        k.VirtualProtectEx(self.hp, ctypes.c_void_p(addr), len(data), old.value, ctypes.byref(old))
        k.FlushInstructionCache(self.hp, ctypes.c_void_p(addr), len(data))

    def detach(self):
        """take the breakpoint away and let the program run on its own"""
        for ht in self.threads.values(): context(ht, {0x48: 0, 0x70: 0})
        k.DebugSetProcessKillOnExit(False)
        if self.pending: k.ContinueDebugEvent(*self.pending); self.pending = None
        k.DebugActiveProcessStop(self.pid)

    def kill(self):
        k.TerminateProcess(self.hp, 0)
        try: k.DebugActiveProcessStop(self.pid)
        except Exception: pass


def _scylla(pid, base, oep, out, dll=SCYLLA, iat=None, size=None):
    s = ctypes.WinDLL(dll)
    s.ScyllaIatSearch.argtypes = [W.DWORD, ctypes.POINTER(ctypes.c_uint64), ctypes.POINTER(W.DWORD), ctypes.c_uint64, W.BOOL]
    s.ScyllaDumpProcessW.argtypes = [ctypes.c_uint64, W.LPCWSTR, ctypes.c_uint64, ctypes.c_uint64, W.LPCWSTR]
    s.ScyllaIatFixAutoW.argtypes = [ctypes.c_uint64, W.DWORD, W.DWORD, W.LPCWSTR, W.LPCWSTR]
    r = 0
    if iat is None:
        a = ctypes.c_uint64(0); n = W.DWORD(0)
        r = s.ScyllaIatSearch(pid, ctypes.byref(a), ctypes.byref(n), oep, False); iat, size = a.value, n.value
        print('IAT Autosearch: result %d, VA %X, size %X' % (r, iat, size))
    else:
        print('IAT typed in: VA %X, size %X' % (iat, size))
    ok = s.ScyllaDumpProcessW(pid, None, base, oep, out)
    print('Dump -> %s: %s' % (os.path.basename(out), 'ok' if ok else 'FAILED'))
    fixed = out[:-4] + '_SCY.exe'
    r2 = s.ScyllaIatFixAutoW(iat, size, pid, out, fixed) if r == 0 else -1
    print('Fix Dump -> %s: result %d' % (os.path.basename(fixed), r2))
    return dict(iat=iat, size=size, search=r, dump=bool(ok), fix=r2, fixed=fixed)


def scylla(pid, base, oep, out, dll=SCYLLA, iat=None, size=None):
    """IAT Autosearch (or the range you give: Scylla's VA and Size boxes), Dump, Fix Dump.
    Each call runs in a process of its own: Scylla.dll does not survive being used twice from one process."""
    import json, subprocess
    r = subprocess.run([sys.executable, os.path.abspath(__file__), '--pid', json.dumps([pid, base, oep, out, dll, iat, size])], capture_output=True, text=True)
    lines = r.stdout.strip().splitlines()
    assert r.returncode == 0 and lines, 'Scylla failed: ' + r.stdout + r.stderr[-400:]
    print('\n'.join(lines[:-1])); return json.loads(lines[-1])


if __name__ == '__main__' and sys.argv[1] == '--pid':
    import json
    print(json.dumps(_scylla(*json.loads(sys.argv[2])))); sys.exit(0)

if __name__ == '__main__':
    exe = os.path.abspath(sys.argv[1]); oep = int(sys.argv[2], 16); out = os.path.abspath(sys.argv[3])
    d = Dbg(exe)
    print('stopped at RIP %X, RSP %X' % (d.go(oep), d.reg('rsp')))
    try:
        scylla(d.pid, 0x140000000, oep, out, iat=int(sys.argv[4], 16) if len(sys.argv) > 5 else None, size=int(sys.argv[5], 16) if len(sys.argv) > 5 else None)
    finally:
        d.kill()
