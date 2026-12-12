# Proof for mission "Emulate the hard part" (relay64.exe, a console program; Unicorn in the lab VM).
# targets/tools/relay_emu.py makes serials without the program ever running; the real program then judges them:
# alone, and under a debugger (where it silently works with another table).
import sys, os, subprocess
from hidden import *
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.join(HERE, '..', 'tools'); sys.path.insert(0, TOOLS)
from scylla_at_oep import Dbg
import unicorn; print('   unicorn', unicorn.__version__)
EXE = os.path.join(BIN, 'relay64.exe'); OUT = os.path.expanduser('~'); b = open(EXE, 'rb').read()
assert b[va2off(b, 0x140001004):va2off(b, 0x140001004) + 9] == bytes.fromhex('65488b042560000000')      # mov rax, gs:[60h]
assert b[va2off(b, 0x140001079):va2off(b, 0x140001079) + 6] == bytes.fromhex('ff15490d0100') and 0x14000107F + 0x10D49 == 0x140011DC8
assert b[va2off(b, 0x140001054)] == 0xC3 and b[va2off(b, 0x14000116D)] == 0xC3
log = open(os.path.join(OUT, 'zf_relay64_emu.txt'), 'w', newline='\n')
def emu(name, *flags):
    r = subprocess.run([sys.executable, os.path.join(TOOLS, 'relay_emu.py'), EXE, name, *flags], capture_output=True, text=True)
    out = (r.stdout + r.stderr).strip(); line = 'relay_emu.py %s %s  ->  %s' % (name, ' '.join(flags), out); print('   ' + line); log.write(line + '\n'); return out
def real(name, serial):
    r = subprocess.run([EXE, name, serial], capture_output=True, text=True); return r.returncode, r.stdout.strip().split('\n')[-1]
def debugged(name, serial):
    """the same program started under a debugger (ours): its exit code"""
    d = DbgArgs(EXE, '%s %s' % (name, serial))
    try: d.go(0x140001000 - 1)
    except SystemExit as e: code = str(e)
    d.kill(); return code
class DbgArgs(Dbg):
    def __init__(self, exe, args):
        import scylla_at_oep as m
        si = m.SI(); si.cb = ctypes.sizeof(m.SI); si.desk = DESK; pi = m.PI()
        ok = k.CreateProcessW(None, ctypes.create_unicode_buffer('"%s" %s' % (exe, args)), None, None, False, 2, None, os.path.dirname(exe), ctypes.byref(si), ctypes.byref(pi))
        assert ok; self.hp, self.pid, self.threads, self.pending, self.ht, self.dr = pi.hp, pi.pid, {}, None, None, None
        self._pump(until_created=True)
n = 0; good = {}
for name in ('kestrel', 'mov_eax', 'patchwork', 'Lena', 'a', 'Off By One'):
    s = emu(name); assert len(s) == 14 and s[4] == s[9] == '-', s; good[name] = s
    rc, last = real(name, s); n += 1; print('      the program alone: %d %s' % (rc, last)); assert rc == 0 and last == 'Registered to %s.' % name
rc, last = real('kestrel', good['mov_eax']); n += 1; assert rc == 1 and last == 'Invalid serial.'
rc, last = real('kestrel', good['kestrel'].lower()); n += 1; assert rc == 0
# under a debugger the right serial is refused, and the serial the emulator makes with BeingDebugged = 1 is accepted
code = debugged('kestrel', good['kestrel']); n += 1; print('   right serial, program under a debugger:', code); assert 'exit code 1' in code
sd = emu('kestrel', '--debugged'); assert sd != good['kestrel']
code = debugged('kestrel', sd); n += 1; print('   the --debugged serial, program under a debugger:', code); assert 'exit code 0' in code
rc, last = real('kestrel', sd); n += 1; print('   the --debugged serial, program alone: %d %s' % (rc, last)); assert rc == 1
# leave one piece out
e1 = emu('kestrel', '--no-teb'); assert 'emulation stopped at 140001004' in e1 and 'UC_ERR_READ_UNMAPPED' in e1, e1
e2 = emu('kestrel', '--no-iat'); assert 'emulation stopped at' in e2 and 'UNMAPPED' in e2, e2
e3 = emu('kestrel', '--no-init'); assert len(e3) == 14 and e3 != good['kestrel'] and e3 != sd, e3
rc, last = real('kestrel', e3); n += 1; print('   the --no-init serial, program alone: %d %s' % (rc, last)); assert rc == 1
log.close(); cleanup(); print('all good: %d runs' % n)
