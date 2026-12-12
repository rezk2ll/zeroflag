# Proof for mission "Phone home": rankspy64.exe asks a licence server on 127.0.0.1:15128.
# Runs in the lab VM (needs x64dbg's Scylla.dll for the unpacked copy). A listener in this script plays the server
# and counts how often the program calls it.
import sys, socket, threading, subprocess
from hidden import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from scylla_at_oep import Dbg, scylla
TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')
T = target('rankspy64.exe'); L = target('loader64.exe')
cfg = T.index(b'LENACFG!'); OEP = 0x140000000 + struct.unpack_from('<I', T, cfg + 8)[0]
KEY, STEP, START = T[cfg + 24], T[cfg + 25], 0x140000000 + struct.unpack_from('<I', T, cfg + 16)[0]
enc = lambda va, hx: ''.join('%02x' % (b ^ ((KEY + STEP * (va + i - START)) & 0xff)) for i, b in enumerate(bytes.fromhex(hx)))
k.OpenProcess.restype = ctypes.c_void_p

class Server:
    """answers every request with `reply`; remembers what it was asked"""
    def __init__(self, reply):
        self.asked = []; self.s = socket.socket(); self.s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.s.bind(('127.0.0.1', 15128)); self.s.listen(5); self.s.settimeout(0.3); self.on = True
        self.t = threading.Thread(target=self.loop, args=(reply,), daemon=True); self.t.start()
    def loop(self, reply):
        while self.on:
            try: c, _ = self.s.accept()
            except OSError: continue
            self.asked.append(c.recv(256)); c.sendall(reply); c.close()
    def stop(self): self.on = False; self.t.join(); self.s.close(); return self.asked

n = 0
def session(tag, p, email=None, d=None):
    """start-up title, then Verify with an e-mail (if given), then Check rankings. Returns what was on screen."""
    global n; n += 1
    m = main_of(p, 'RankSpy64'); h = m[2]; time.sleep(0.5); r = dict(title0=txt(h))
    if email is not None:
        settext(u.GetDlgItem(h, 101), email); u.PostMessageW(h, 0x111, 102, 0)
        b = wait_boxes(p, 12, None); t = time.time()
        while not b and time.time() - t < 6 and 'Contacting' in gettext(u.GetDlgItem(h, 100)): time.sleep(0.2)
        r['verify'] = b[0].split('" ', 1)[1] if b else ''; r['title1'] = txt(h)
    u.PostMessageW(h, 0x111, 103, 0); b = wait_boxes(p, 3); r['rank'] = b[0].split('" ', 1)[1] if b else gettext(u.GetDlgItem(h, 100))
    r['enabled'] = bool(u.IsWindowEnabled(u.GetDlgItem(h, 103)))
    if d: r['ini'] = open(os.path.join(d, 'rankspy.ini')).read().split() if os.path.exists(os.path.join(d, 'rankspy.ini')) else None
    p.kill(); print('   %-44s %s' % (tag, r)); return r
RANK = 'Rankings:'; NOCONF = 'Your licence could not be confirmed.'

print('== the original'); print('   OEP %X, key %02X step %02X' % (OEP, KEY, STEP))
p, d = launch(T); r = session('no server', p, 'me@example.com', d)
assert r['title0'].endswith('Not licensed') and r['verify'].startswith('Cannot reach the RankSpy licence server.') and r['rank'] == NOCONF and not r['enabled'] and r['ini'] is None
s = Server(b'NO\n'); p, d = launch(T); r = session('server says NO', p, 'me@example.com', d); asked = s.stop(); print('   the server was asked:', asked)
assert r['verify'] == 'This e-mail address is not registered.' and asked == [b'CHECK me@example.com RS64-1E2A7C51\n']
s = Server(b'OK\n'); p, d = launch(T); r = session('server says OK', p, 'me@example.com', d); asked = s.stop()
assert r['title1'].endswith('- Licensed') and r['rank'].startswith(RANK) and r['ini'] == ['[Licence]', 'Email=me@example.com', 'Status=PRO'] and len(asked) == 1
s = Server(b'OKAY whatever'); p, d = launch(T); r = session('server says "OKAY whatever"', p, 'x', d); s.stop(); assert r['title1'].endswith('- Licensed')
s = Server(b'ok\n'); p, d = launch(T); r = session('server says lower-case "ok"', p, 'x', d); s.stop(); assert r['verify'] == 'This e-mail address is not registered.'
# the printed fake server, as a real process
fs = subprocess.Popen([sys.executable, os.path.join(TOOLS, 'fake_license_server.py')], stdout=subprocess.PIPE, creationflags=0x08000000); time.sleep(1.5)
p, d = launch(T); r = session('tools/fake_license_server.py running', p, 'nobody@nowhere', d); fs.kill()
assert r['title1'].endswith('- Licensed') and r['rank'].startswith(RANK)
# the cached licence: a file anybody can type
INI = '[Licence]\r\nEmail=nobody@nowhere\r\nStatus=PRO\r\n'
s = Server(b'NO\n'); p, d = launch(T, {'rankspy.ini': INI}); r = session('hand-written rankspy.ini, server would say NO', p, None, d); asked = s.stop()
assert r['title0'].endswith('- Licensed') and r['rank'].startswith(RANK) and asked == []

print('== unpacked with Scylla')
d0 = os.path.join(WORK, 'unp'); os.makedirs(d0); open(os.path.join(d0, 'rankspy64.exe'), 'wb').write(T)
dbg = Dbg(os.path.join(d0, 'rankspy64.exe'), desktop=DESK)
assert dbg.go(0x14001900C) == 0x14001900C; stop = dbg.go(dbg.reg('rsp'), 'a', 8); assert stop == 0x140019617, hex(stop)
assert dbg.go(0x140019622) == 0x140019622 and dbg.reg('rcx') == OEP and dbg.go(OEP) == OEP
pe = struct.unpack_from('<I', T, 0x3c)[0]; nsec = struct.unpack_from('<H', T, pe + 6)[0]; so = pe + 24 + struct.unpack_from('<H', T, pe + 20)[0]
rd = [struct.unpack_from('<II', T, so + 40 * i + 8) for i in range(nsec) if T[so + 40 * i:so + 40 * i + 6] == b'.rdata'][0]
mem = dbg.read(0x140000000 + rd[1], rd[0] & ~7); q = [int.from_bytes(mem[i:i + 8], 'little') for i in range(0, len(mem), 8)]
isapi = [0x7FF000000000 <= v < 0x800000000000 for v in q]
runs_ = []; i = 0
while i < len(q):          # a run of API addresses with single zero slots in between: that is what an IAT looks like
    if isapi[i]:
        j = i
        while j + 1 < len(q) and (isapi[j + 1] or (q[j + 1] == 0 and j + 2 < len(q) and isapi[j + 2])): j += 1
        runs_.append((j - i, i, j)); i = j + 1
    else: i += 1
_, first, last = max(runs_); api = [i for i in range(first, last + 1) if isapi[i]]
iat = 0x140000000 + rd[1] + first * 8; size = (last - first + 2) * 8
print('   IAT in memory: %X, size %X, %d addresses, %d zero slots' % (iat, size, len(api), last - first + 2 - len(api)))
r = scylla(dbg.pid, 0x140000000, OEP, os.path.join(d0, 'rankspy64_dump.exe'), iat=iat, size=size); dbg.kill()
U = open(r['fixed'], 'rb').read()
open(os.path.join(os.path.expanduser('~'), 'zf_rankspy_dump_SCY.exe'), 'wb').write(U)   # kept as a fixture for the site's tests
p, d = launch(U); r = session('the dump, no server', p, 'me@example.com', d); assert r['verify'].startswith('Cannot reach')
assert U[va2off(U, 0x1400013AE):][:6] == bytes.fromhex('0f848a000000') and U[va2off(U, 0x140001408):][:6] == bytes.fromhex('0f85c7000000') and U[va2off(U, 0x1400012C6):][:2] == bytes.fromhex('750c')
B1 = {0x1400013AE: 'e98b00000090'}; B2 = {0x140001408: 'e9c800000090'}; KILL = {0x1400012C6: '9090'}
p, d = launch(patched(U, B1)); r = session('bypass 1 (jmp at 1400013AE), no server', p, 'me@example.com', d)
assert r['title1'].endswith('- Licensed') and r['rank'] == NOCONF and r['enabled'] and r['ini'] == ['[Licence]', 'Email=me@example.com', 'Status=PRO']
s = Server(b'NO\n'); p, d = launch(patched(U, {**B1, **B2})); r = session('bypass 1 + 2, server says NO', p, 'me@example.com', d); asked = s.stop()
assert r['title1'].endswith('- Licensed') and r['rank'].startswith(RANK) and len(asked) == 1; print('   ...and it still phoned home:', asked)
p, d = launch(patched(U, {0x140001550: 'b802000000c3'})); r = session('server_check returns 2 at once', p, 'me@example.com', d); assert r['title1'].endswith('- Licensed') and r['rank'] == NOCONF
s = Server(b'NO\n'); p, d = launch(patched(U, KILL)); r = session('kill (nop the jne at 1400012C6)', p, None, d); asked = s.stop()
assert r['title0'].endswith('- Licensed') and r['rank'].startswith(RANK) and asked == [] and r['ini'] is None
s = Server(b'NO\n'); p, d = launch(patched(U, {0x1400012C6: 'eb00'})); r = session('kill (EB 00)', p, None, d); assert s.stop() == [] and r['rank'].startswith(RANK)

print('== without unpacking')
s = Server(b'NO\n'); p, d = launch(patched(T, {0x1400012C6: enc(0x1400012C6, '9090')})); r = session('packed file, kill patch encrypted (%s)' % enc(0x1400012C6, '9090'), p, None, d); asked = s.stop()
assert r['title0'].endswith('- Licensed') and r['rank'].startswith(RANK) and asked == []
def by_class(c, secs=20):
    t = time.time()
    while time.time() - t < secs:
        found = []
        def cb(h, _):
            if cls(h) == c and u.IsWindowVisible(h): q = W.DWORD(); u.GetWindowThreadProcessId(h, ctypes.byref(q)); found.append(q.value)
            return True
        u.EnumDesktopWindows(hdesk, EnumProc(cb), 0)
        if found: return Proc(found[0], k.OpenProcess(0x1F0FFF, False, found[0]))
        time.sleep(0.25)
def loader(ini):
    global seq; seq += 1; d = os.path.join(WORK, 'L%d' % seq); os.makedirs(d)
    open(os.path.join(d, 'rankspy64.exe'), 'wb').write(T); open(os.path.join(d, 'loader64.exe'), 'wb').write(L); open(os.path.join(d, 'loader.ini'), 'w').write(ini)
    lp = start(os.path.join(d, 'loader64.exe'), d); k.WaitForSingleObject(lp.hp, 9000); b = boxes(lp); msg = show(b); close_box(b); return by_class('RankSpy64'), msg
seq = 0
PATCH = 'Address1=1400012C6\nExpect1=75 0C\nPatch1=90 90\n'
p, msg = loader('[Loader]\nTarget=rankspy64.exe\nHold=140019622\nHoldBytes=48 FF E1\n' + PATCH); assert not msg, msg
r = session('loader with Hold', p); assert r['title0'].endswith('- Licensed') and r['rank'].startswith(RANK)
late = 0
for i in range(5):
    p, msg = loader('[Loader]\nTarget=rankspy64.exe\n' + PATCH); r = session('loader without Hold, try %d' % (i + 1), p); late += not r['title0'].endswith('- Licensed')
print('   loader without Hold: too late in %d of 5 starts' % late)
cleanup(); print('all good: %d runs' % n)
