# Proof for mission "Script the tools" (whisper64.exe, a console program: 22 strings, all encrypted, one decryptor).
# 1. The program itself: password, wrong password, the hidden switch, the leftover "? ?", and what it says under a debugger.
# 2. The Ghidra script targets/tools/whisper_strings.py, run headless: every string, and its comments at the call sites.
# 3. The two debugger scripts of the mission, replayed with our small debugger (same addresses, same registers):
#    logging at the decryptor's ret sees only what runs; calling the decryptor 22 times ourselves gets all of them.
import sys, subprocess, importlib.util
from hidden import *
os.environ.setdefault('GHIDRA_INSTALL_DIR', r'C:\Tools\ghidra_12.2_PUBLIC')
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.join(HERE, '..', 'tools'); sys.path.insert(0, TOOLS)
spec = importlib.util.spec_from_file_location('whisper_gen', os.path.join(HERE, 'whisper_strings_truth.py')); truth = importlib.util.module_from_spec(spec); spec.loader.exec_module(truth)
STRINGS = truth.STRINGS; assert len(STRINGS) == 22
EXE = os.path.join(BIN, 'whisper64.exe'); OUT = os.path.expanduser('~'); b = open(EXE, 'rb').read()
for s in STRINGS: assert s.encode() not in b, s                     # nothing readable in the file
DECRYPT, RET, TABLE, BLOB = 0x1400011C0, 0x14000125A, 0x14000E280, 0x14000E010
assert b[va2off(b, RET)] == 0xC3 and b[va2off(b, DECRYPT):va2off(b, DECRYPT) + 4] == bytes.fromhex('55565753')
t = va2off(b, TABLE); last = struct.unpack_from('<HBB', b, t + 4 * 21); print('   last table entry: offset %X, length %X, key %X; blob size %X' % (*last, TABLE - BLOB))
assert last[0] + last[1] == 0x26A and struct.unpack_from('<HBB', b, t) == (0, len(STRINGS[0]), 0x3D)

def run(args=(), text=''):
    r = subprocess.run([EXE, *args], input=text, capture_output=True, text=True, timeout=20); return r.returncode, r.stdout.splitlines()
n = 0
rc, o = run(text='tuesday-is-patch-day\n'); n += 1; print('   password:', rc, o[3:]); assert rc == 0 and o[:3] == STRINGS[:3] and o[3] == STRINGS[3] + STRINGS[5] and o[4:] == STRINGS[13:17]
rc, o = run(text='letmein\n'); n += 1; print('   wrong:', rc, o[3:]); assert rc == 1 and o[3] == STRINGS[3] + STRINGS[4]
rc, o = run(['--crew-diag']); n += 1; print('   switch:', rc, o[3:]); assert rc == 0 and o[3:] == STRINGS[8:13]
rc, o = run(['--help']); n += 1; print('   other option:', rc, o[3:]); assert rc == 2 and o[3:] == [STRINGS[19]]
rc, o = run(['?', '?']); n += 1; print('   ? ?:', rc, o[3:]); assert rc == 2 and o[3:] == [STRINGS[20], STRINGS[21], STRINGS[19]]

# ---- 2. the Ghidra script
r = subprocess.run([sys.executable, '-c', 'import pyghidra; pyghidra.run_script(%r, %r)' % (EXE, os.path.join(TOOLS, 'whisper_strings.py'))], capture_output=True, text=True)
out = [l for l in r.stdout.splitlines() if l.strip()]; open(os.path.join(OUT, 'zf_whisper64_ghidra.txt'), 'w', newline='\n').write('\n'.join(out) + '\n')
print('\n'.join('      ' + l for l in out)); n += 1
const = [l for l in out if l.startswith('1400') and '?' not in l.split('"')[0]]; unk = [l for l in out if '?  the number is not a constant' in l]; rest = [l for l in out if l.startswith('no constant call')]
assert len(const) == 17 and len(unk) == 3 and len(rest) == 5, (len(const), len(unk), len(rest), r.stderr[-1500:].replace(chr(10), ' | '))
got = {int(l.split()[1]): l.split('"', 1)[1][:-1] for l in const}; got.update({int(l.split()[3]): l.split('"', 1)[1][:-1] for l in rest})
assert [got[i] for i in range(22)] == STRINGS
assert sorted(int(l.split()[3]) for l in rest) == [0, 1, 2, 20, 21] and sorted(l.split()[0] for l in unk) == ['140001022', '1400012e1', '1400012f5']

# ---- 3. the debugger scripts, replayed
sys.path.insert(0, TOOLS); from scylla_at_oep import Dbg
def cstr(d, a): return d.read(a, 96).split(b'\0')[0].decode('latin-1')
d = Dbg(EXE, desktop=DESK); seen = []
try:
    while len(seen) < 40:
        d.go(RET); seen.append(cstr(d, d.reg('rax')))
        sp = d.reg('rsp'); d.reg('rip', int.from_bytes(d.read(sp, 8), 'little')); d.reg('rsp', sp + 8)   # do the ret ourselves: the breakpoint sits on it
except SystemExit as e: ended = str(e); print('   log at the ret, program under a debugger:', seen, '|', ended)
n += 1; assert seen == STRINGS[:3] + [STRINGS[18]] and 'exit code 4' in ended
d.kill()                                    # or its last debug event stays in the queue of the next one
d = Dbg(EXE, desktop=DESK); sp = d.reg('rsp'); allof = []
for i in range(22):
    d.reg('rip', DECRYPT); d.reg('rsp', sp); d.reg('rcx', i); assert d.go(RET) == RET; allof.append(cstr(d, d.reg('rax')))
d.kill(); n += 1; print('   calling the decryptor 22 times from a stopped program: %d strings, all right: %s' % (len(allof), allof == STRINGS)); assert allof == STRINGS
print('all good: %d runs' % n)
