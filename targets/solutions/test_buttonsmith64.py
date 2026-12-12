# Proof for mission "Polymorphic": buttonsmith64.exe. The stub is decrypted by a generated loop, wipes itself and
# reaches the OEP through an exception, and checks the CRC32 of its own file. Everything the mission says is run here.
import sys, subprocess, zlib
from hidden import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from scylla_at_oep import Dbg
from polyenc import loop1, dec1, encrypt_at, put          # reads the loop out of the file with a disassembler
TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')
T = target('buttonsmith64.exe'); OEP = 0x1400017F0
def h1(nm):
    h = 0x811C9DC5
    for c in nm: h = ((h ^ ord(c.upper())) * 0x01000193) & 0xFFFFFFFF
    return h
def h2(nm):
    h = 0x35
    for c in nm: h = (h * 31 + ord(c.upper())) & 0xFFFFFFFF
    return h & 0xFFFF
bskey = lambda nm: 'BS64-%08X-%04X' % (h1(nm), h2(nm))
keyfile = lambda nm, c: '[Key]\r\nName=%s\r\nCode=%s\r\n' % (nm, c)
def all_wins(pid):
    out = []
    def cb(h, _):
        p = W.DWORD(); u.GetWindowThreadProcessId(h, ctypes.byref(p))
        if p.value == pid and u.IsWindowVisible(h):
            kids = []
            def kc(c, _): kids.append((cls(c), txt(c), c)); return True
            u.EnumChildWindows(h, EnumProc(kc), 0); out.append((cls(h), txt(h), h, kids))
        return True
    u.EnumDesktopWindows(hdesk, EnumProc(cb), 0); return out
boxtext = lambda w: ' | '.join(x[1] for x in w[3] if x[0] == 'Static' and x[1])
n = 0
def watch(tag, p):
    """title, Make with the Rounded and the Neon style, About"""
    global n; n += 1
    res = {'boxes': []}; t0 = time.time(); main = None
    while time.time() - t0 < 12:
        time.sleep(0.3)
        for w in all_wins(p.pid):
            if w[0] == '#32770': res['boxes'].append(boxtext(w)); u.PostMessageW(w[2], 0x10, 0, 0)
            if w[0] == 'TButtonForm': main = w
        if main and time.time() - t0 > 2: break
        if p.poll() is not None: res['exit'] = True; break
    if main:
        m = [w for w in all_wins(p.pid) if w[0] == 'TButtonForm'][0]; res['title'] = m[1]
        lb = [h for c, t, h in m[3] if c == 'ListBox'][0]
        for idx in (1, 4):
            u.SendMessageW(lb, 0x186, idx, None); u.PostMessageW(m[2], 0x111, 12, 0); time.sleep(1.0)
            for w in all_wins(p.pid):
                if w[0] == '#32770': res['boxes'].append('make %d: ' % idx + boxtext(w)); u.PostMessageW(w[2], 0x10, 0, 0)
            m = [w for w in all_wins(p.pid) if w[0] == 'TButtonForm'][0]
            res['status%d' % idx] = [t for c, t, h in m[3] if c == 'Static' and t][0]; time.sleep(0.3)
        u.PostMessageW(m[2], 0x111, 102, 0); time.sleep(1.0)
        for w in all_wins(p.pid):
            if w[0] == '#32770': res['about'] = boxtext(w); u.PostMessageW(w[2], 0x10, 0, 0)
        time.sleep(0.3)
    p.kill(); print('   %-46s %s' % (tag, res)); return res
def sess(tag, data, files={}): p, d = launch(data, files, name='buttonsmith64.exe'); return watch(tag, p)
TRIAL = lambda r: r.get('title') == 'ButtonSmith 64 - Trial' and 'Rounded' in r.get('status1', '') and any('make 4: This style is locked' in b for b in r['boxes']) and 'Trial version' in r.get('about', '')
REG = lambda r: r.get('title') == 'ButtonSmith 64' and 'Neon' in r.get('status4', '') and not r['boxes'] and 'Registered version' in r.get('about', '')
GONE = lambda r: 'title' not in r and not r['boxes'] and r.get('exit')

print('== the original')
assert TRIAL(sess('no key', T))
for nm in ('Lena', 'kestrel', 'mov_eax', 'patchwork'):
    assert REG(sess('keygen: %s %s' % (nm, bskey(nm)), T, {'buttonsmith.key': keyfile(nm, bskey(nm))}))
assert GONE(sess('first half of the key right, second half 0000', T, {'buttonsmith.key': keyfile('Lena', bskey('Lena')[:-4] + '0000')}))
b = bytearray(T); b[0x400 + 0x5000] ^= 1
r = sess('one byte changed in the file', bytes(b)); assert any('Protection error' in x for x in r['boxes']) and 'title' not in r
assert zlib.crc32(T[:-4]) == struct.unpack('<I', T[-4:])[0]

print('== what the stub does, watched from a debugger')
src, cnt, body = loop1(T); print('   loop 1: from %X, %X bytes, operations %s' % (src, cnt, body)); assert (src, cnt) == (0x14001902B, 0x1581)
assert [m for m, _ in body if m not in ('nop', 'stc', 'cmc', 'clc')] == ['xor', 'sub', 'xor', 'sub', 'xor', 'rol', 'ror', 'not']
def dbg_at(addr, kind='x'):
    global seq; seq += 1; d = os.path.join(WORK, 'd%d' % seq); os.makedirs(d); open(os.path.join(d, 'buttonsmith64.exe'), 'wb').write(T)
    g = Dbg(os.path.join(d, 'buttonsmith64.exe'), desktop=DESK); rip = g.go(addr, kind); return g, rip
seq = 0
g, rip = dbg_at(0x14001902B); assert rip == 0x14001902B
print('   after loop 1, at 14001902B:', g.read(0x14001902B, 13).hex(' ')); assert g.read(0x14001902B, 4) == bytes.fromhex('4883ec28')
assert g.go(0x140019038) == 0x140019038; l2 = g.read(0x140019038, 0x28); print('   at 140019038 (loop 2):', l2[:11].hex(' '))
assert g.read(0x1400017F0, 1) == b'\x55' and g.read(0x1400011C7, 4) == bytes.fromhex('c6453700') and g.read(0x140001023, 2) == bytes.fromhex('7405')
g.kill()
g, rip = dbg_at(0x1400190A6, 'w'); print('   first write to 1400190A6 comes from %X' % rip); rip2 = g.go(0x1400190A6, 'w'); print('   second write from %X' % rip2); g.kill()
seq += 1; d = os.path.join(WORK, 'd%d' % seq); os.makedirs(d); open(os.path.join(d, 'buttonsmith64.exe'), 'wb').write(T)
g = Dbg(os.path.join(d, 'buttonsmith64.exe'), desktop=DESK)
try: g.go(OEP); missed = False
except AssertionError as e: missed = True; print('   hardware breakpoint on execution AT the OEP: never fires (%s)' % e)
g.pending = None; g.kill()
assert missed      # the handler changes RIP in the context of a fault; the resume flag in that context skips the breakpoint once
g, rip = dbg_at(OEP + 1); assert rip == OEP + 1; print('   ...one instruction later, at %X: fires. rsp = %X' % (rip, g.reg('rsp')))
z = g.read(0x140019000, 0x60); z2 = g.read(0x1400190F0, 0x100); print('   at the OEP: 140019000..5F all zero: %s, stub at 1400190F0 all zero: %s' % (z == bytes(0x60), z2 == bytes(0x100)))
assert z == bytes(0x60) and z2 == bytes(0x100)
g.write(0x1400011CA, b'\x01'); g.detach(); assert GONE(watch('memory: registered flag only', Proc(g.pid, g.hp)))
g, rip = dbg_at(OEP + 1); g.write(0x1400011CA, b'\x01'); g.write(0x140001023, b'\xEB'); g.detach(); assert REG(watch('memory: both patches at the OEP', Proc(g.pid, g.hp)))
g, rip = dbg_at(0x140019038); INL = bytes.fromhex('c6058b81feff01' 'c605dd7ffeffeb' 'e9a587feff'); g.write(0x140019038, INL); g.detach()
assert REG(watch('memory: inline assembled over loop 2', Proc(g.pid, g.hp)))

print('== the inline, written by the protector')
enc = encrypt_at(T, 0x140019038, INL); print('   19 bytes encrypted:', enc.hex(' ').upper()); assert enc == bytes.fromhex('DB48E667A5E644B24372CBACEDF372621BB2F3')
encj = encrypt_at(T, 0x140019709, bytes.fromhex('90E9C9000000')); print('   CRC jump encrypted:', encj.hex(' ').upper()); assert encj == bytes.fromhex('1DAEA9F6F5F4')
b = bytearray(T); put(b, 0x140019038, enc)
r = sess('inline only', bytes(b)); assert any('Protection error' in x for x in r['boxes'])
b2 = bytearray(b); put(b2, 0x140019709, encj); assert REG(sess('inline + CRC jump patched (25 bytes)', bytes(b2)))
b3 = bytearray(b); b3[-4:] = struct.pack('<I', zlib.crc32(bytes(b3[:-4]))); assert REG(sess('inline + new CRC at the end (23 bytes)', bytes(b3)))
src_ = os.path.join(WORK, 'in.exe'); out = os.path.join(WORK, 'out.exe'); open(src_, 'wb').write(T)
print(subprocess.run([sys.executable, os.path.join(TOOLS, 'buttonsmith_inline.py'), src_, out], capture_output=True, text=True).stdout.strip())
O = open(out, 'rb').read(); assert O == bytes(b3); assert REG(sess('tools/buttonsmith_inline.py output', O))
assert REG(sess('...with a real key next to it', O, {'buttonsmith.key': keyfile('Lena', bskey('Lena'))}))
open(os.path.join(os.path.expanduser('~'), 'zf_buttonsmith_inline.exe'), 'wb').write(O); open(os.path.join(os.path.expanduser('~'), 'zf_buttonsmith_inline25.exe'), 'wb').write(bytes(b2))
cleanup(); print('all good: %d runs' % n)
