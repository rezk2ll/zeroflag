# Proof for mission "What did they fix?" (notes64_v10.exe and notes64_v11.exe, console programs; Ghidra 12.2 in the VM).
# 1. a plain byte compare of the two files  2. targets/tools/ghidra_diff.py finds the one changed function
# 3. a file with a 33-byte title opens the locked page in v1.0 and not in v1.1
import sys, os, subprocess
from hidden import *
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.join(HERE, '..', 'tools')
OLD, NEW = os.path.join(BIN, 'notes64_v10.exe'), os.path.join(BIN, 'notes64_v11.exe'); OUT = os.path.expanduser('~')
log = open(os.path.join(OUT, 'zf_notes64_runs.txt'), 'w', newline='\n')
def say(s): print('   ' + s); log.write(s + '\n')
a, b = open(OLD, 'rb').read(), open(NEW, 'rb').read(); n = 0
assert len(a) == len(b)
say('## byte compare'); say('%d bytes each, %d bytes differ' % (len(a), sum(1 for x, y in zip(a, b) if x != y))); n += 1
env = dict(os.environ, GHIDRA_INSTALL_DIR=r'C:\Tools\ghidra_12.2_PUBLIC')
r = subprocess.run([sys.executable, os.path.join(TOOLS, 'ghidra_diff.py'), OLD, NEW], capture_output=True, text=True, env=env)
out = r.stdout.replace('\r', '').strip().split('\n'); n += 1
open(os.path.join(OUT, 'zf_notes64_diff.txt'), 'w', newline='\n').write('\n'.join(out) + '\n')
print('\n'.join('   ' + l for l in out[:8]))
assert out[1].endswith('have the same fingerprint in both') and out[3] == '1 left over in the old file, 1 in the new one', out[:5]
assert sum(1 for l in out if l.startswith('==== changed:')) == 1 and '+CMP EDX 0x1f' in out, out
def rec(t, d): return bytes([t, len(d)]) + d
def run(exe, name, data):
    p = os.path.join(WORK, name); os.makedirs(WORK, exist_ok=True); open(p, 'wb').write(data)
    r = subprocess.run([exe, p], capture_output=True, text=True); lines = r.stdout.strip().split('\n')
    say('## %s %s  (%s)' % (os.path.basename(exe), name, data.hex(' ') if len(data) < 60 else '%d bytes' % len(data)))
    for l in lines: say(l)
    return r.returncode, lines
LOCKED, PAGE = '[locked page: this copy of Notes is not licensed]', 'staff door code: 7731-OFFBY1'
welcome = open(os.path.join(BIN, 'welcome.bnote'), 'rb').read()
for exe in (OLD, NEW):
    rc, l = run(exe, 'welcome.bnote', welcome); n += 1; assert rc == 0 and LOCKED in l and PAGE not in l
poc = b'BN01' + rec(1, b'A' * 32 + b'\x01') + rec(4, b'')
rc, l = run(OLD, 'poc.bnote', poc); n += 1; assert rc == 0 and PAGE in l and LOCKED not in l
rc, l = run(NEW, 'poc.bnote', poc); n += 1; assert rc == 0 and LOCKED in l and PAGE not in l
for title, opens in ((b'A' * 31, False), (b'A' * 32, False), (b'A' * 32 + b'\x00', False), (b'A' * 33, True), (b'B' * 200, True)):
    rc, l = run(OLD, 't%d.bnote' % len(title), b'BN01' + rec(1, title) + rec(4, b'')); n += 1; assert (PAGE in l) == opens, (len(title), l)
    rc, l = run(NEW, 't%d.bnote' % len(title), b'BN01' + rec(1, title) + rec(4, b'')); n += 1; assert PAGE not in l
rc, l = run(OLD, 'seal.bnote', b'BN01' + rec(3, bytes(16)) + rec(4, b'')); n += 1; assert LOCKED in l     # a made-up seal does nothing
log.close(); cleanup(); print('all good: %d runs' % n)
