# Proves the mission "Flattened" against the real program. Run from the targets folder:
#   python solutions/test_flat64.py bin/flat64.exe
# The three flat64_trace_*.txt files are Log output of x64dbg running solutions/flat64_trace.txt on the shipped binary.
import os, re, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import flat64_graph as g
import flat64_keygen as k

exe = os.path.abspath(sys.argv[1])
M = 0xFFFFFFFF


def real(name, serial):
    return subprocess.run([exe, name, serial], capture_output=True, creationflags=0x08000000, timeout=30).returncode == 0


# 1. the serials
for n in ['kestrel', 'mov_eax', 'patchwork', 'abc', 'n0p', 'a' * 32, 'The quick brown fox']:
    s = k.serial(n)
    assert real(n, s), (n, s)
    for bad in (s[:-1] + ('0' if s[-1] != '0' else '1'), ('0' if s[0] != '0' else '1') + s[1:]):
        assert not real(n, bad), (n, bad)
assert k.name_hash('kestrel') == 0x049F5EAC                      # R10D at 14000130F in x64dbg
assert k.serial('kestrel') == '405AB1EF-1E0BBE2B' and k.serial('abc') == '39D34D87-5938946B'
assert k.rol(0x049F5EAC, 7) ^ 0x11111111 == 0x5EBE4713           # R15D at 140001319 in x64dbg, with a = 11111111

# 2. the states and blocks, as the C source names them
src = open(os.path.join(here, '..', 'src', 'flat64.c')).read()
S = {name: int(val, 16) for name, val in re.findall(r'S_(\w+)\s*=\s*0x([0-9A-F]+)', src)}
assert len(S) == 11
BLOCK = {'INIT': 0x14000132F, 'HEAD': 0x140001387, 'BODY': 0x140001343, 'ODD': 0x1400013B6, 'EVEN': 0x1400012FA, 'NEXT': 0x140001378,
         'CHKA': 0x14000130F, 'CHKB': 0x140001399, 'GOOD': 0x140001368, 'BAD': 0x1400013D0, 'END': 0x1400013DB}


def model(name, a, b):
    """the state sequence of the original function"""
    h = k.name_hash(name)
    seq = ['INIT']
    for i in range(len(name)):
        seq += ['HEAD', 'BODY', 'ODD' if i & 1 else 'EVEN', 'NEXT']
    seq += ['HEAD', 'CHKA']
    if a == k.rol(h, 7) ^ 0x0FF5E7ED:
        seq += ['CHKB', 'GOOD' if b == ((a + h) * 0x9E3779B1) & M else 'BAD']
    else:
        seq += ['BAD']
    return [(S[s], BLOCK[s]) for s in seq + ['END']]


runs = {'bad': (0x11111111, 0x22222222, 33), 'good': (0x405AB1EF, 0x1E0BBE2B, 34), 'half': (0x405AB1EF, 0x22222222, 34)}
traces = {}
for tag, (a, b, n) in runs.items():
    traces[tag] = g.read_trace(os.path.join(here, 'flat64_trace_%s.txt' % tag))
    assert traces[tag] == model('kestrel', a, b) and len(traces[tag]) == n, tag

# 3. the graph the lesson builds
blocks, edges = g.graph([traces['bad']])
assert len(blocks) == 9 and sum(map(len, edges.values())) == 10
assert S['CHKB'] not in blocks and S['GOOD'] not in blocks
blocks, edges = g.graph([traces['bad'], traces['good'], traces['half']])
assert blocks == {S[n]: BLOCK[n] for n in S} and sum(map(len, edges.values())) == 14
want = {'INIT': ['HEAD'], 'HEAD': ['BODY', 'CHKA'], 'BODY': ['EVEN', 'ODD'], 'ODD': ['NEXT'], 'EVEN': ['NEXT'], 'NEXT': ['HEAD'],
        'CHKA': ['BAD', 'CHKB'], 'CHKB': ['GOOD', 'BAD'], 'GOOD': ['END'], 'BAD': ['END'], 'END': []}
assert edges == {S[a]: [S[b] for b in bs] for a, bs in want.items()}
assert g.show(*g.graph([traces['bad']]))[1] == '1D94E7B2  block 140001387  ->  C3A05F17, E60B7A91'
print('all good')
