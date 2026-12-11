# Proof for mission "Not native": crackme64net.exe. The three tasks, the IL patches byte for byte, a recompiled copy,
# and the debugger check (peek64.exe starts the program as a debuggee, the way a native debugger does).
from hidden import *
T = target('crackme64net.exe'); PEEK = target('peek64.exe')
REC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tests', 'fixtures', 'crackme64net_recompiled.exe'), 'rb').read() if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'tests', 'fixtures', 'crackme64net_recompiled.exe')) else None
def form(p):
    for _ in range(40):
        ws = [w for w in wins(p.pid) if w[3] and w[0].startswith('WindowsForms')]
        if ws: return ws[0]
        time.sleep(0.5)
def click(p, b):
    u.PostMessageW(b, 0xF5, 0, 0); r = wait_boxes(p); return r[0].split('" ', 1)[1] if r else ''
def serial(n): return str(sum(ord(c) * 3 for c in n.upper()) % 90000 + 10000)
def run(tag, data, tasks=True):
    p, d = launch(data); first = wait_boxes(p, 12, 'x'); time.sleep(0.5)
    r = dict(first=[x.split('" ', 1)[1] for x in first], alive=p.poll() is None)
    m = form(p) if r['alive'] else None; r['form'] = bool(m)
    if m and tasks:
        edits = [k for k in m[3] if 'EDIT' in k[0].upper()]; btn = {k[1]: k[2] for k in m[3] if 'BUTTON' in k[0].upper()}
        def t1(v): settext(edits[0][2], v); return click(p, btn['Check code'])
        def t2(n, s): settext(edits[1][2], n); settext(edits[2][2], s); return click(p, btn['Check serial'])
        r['t1'] = [t1('HARDCODEDISNOTSAFE'), t1('HARDCODED-NOT-SAFE')]
        r['t2'] = [t2(n, serial(n)) for n in ('Lena', 'kestrel', 'mov_eax', 'patchwork')] + [t2('Lena', '12345'), t2('Len', '10000')]
    p.kill(); print(tag, r); return r
assert serial('Lena') == '10864'
assert T[0x68C:0x69C] == bytes.fromhex('722d020070726d020070281600000a26') and T[0x65E:0x66E] == bytes.fromhex('3e281b00000a2d0628010000062a172a')
r = run('original', T); assert r['first'] == ['Task 3: remove this nag screen!'] and r['form']
assert r['t1'] == ['Wrong code.', 'Task 1 solved!'] and r['t2'] == ['Task 2 solved!'] * 4 + ['Wrong serial.', 'Name must be at least 4 characters.']
n = 1
b = bytearray(T); b[0x68C:0x69C] = bytes(16)
r = run('nag: 16 nops', bytes(b), False); assert r['first'] == [] and r['form']; n += 1
b = bytearray(T); b[0x68C:0x69B] = bytes(15)
r = run('nag: pop left in', bytes(b), False); assert not r['form']; print('   -> the runtime refuses it'); n += 1
if REC: r = run('recompiled without the nag line', REC); assert r['first'] == [] and r['form'] and r['t1'][1] == 'Task 1 solved!'; n += 1
# under a debugger
def dbg(tag, data):
    d = os.path.join(WORK, 'd%d' % len(os.listdir(WORK))); os.makedirs(d); open(os.path.join(d, 't.exe'), 'wb').write(data); open(os.path.join(d, 'peek64.exe'), 'wb').write(PEEK)
    q = start(os.path.join(d, 'peek64.exe'), d, 'dbg t.exe'); time.sleep(6)
    seen = []
    def cb(h, _):
        if u.IsWindowVisible(h) and cls(h) == '#32770':
            kids = []
            def kc(c, _): kids.append(txt(c)); return True
            u.EnumChildWindows(h, EnumProc(kc), 0); seen.append([k for k in kids if k and k != 'OK'])
        return True
    u.EnumDesktopWindows(hdesk, EnumProc(cb), 0); q.kill()
    os.system('taskkill /f /im t.exe >nul 2>&1'); print(tag, seen); return str(seen)
assert 'Debugger detected' in dbg('original as a debuggee', T); n += 1
b = bytearray(T); b[0x65F:0x661] = bytes.fromhex('162a')
assert 'Task 3' in dbg('BeingDebugged = ldc.i4.0, ret; as a debuggee', bytes(b)); n += 1
cleanup(); print('all good: %d runs' % n)
