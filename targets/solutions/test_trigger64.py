# Proof for the mission "Triggers". Runs the real program.
#   python test_trigger64.py ../bin/trigger64.exe
import os, re, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import trigger64_xrefs as xr          # first: capstone must load before targets/ (which has a dis.py) is on the path
import trigger64_crack as cr
sys.path.insert(0, os.path.dirname(HERE))
import trig_gen as g

exe = os.path.abspath(sys.argv[1])
bindir = os.path.dirname(exe)
orig = open(exe, 'rb').read()
tmp = tempfile.mkdtemp()
runs = 0
JUNK = '11111111-22222222-33333333-44444444'


def run(data, name, lic, session):
    global runs
    runs += 1
    p = os.path.join(tmp, 't.exe')
    open(p, 'wb').write(data)
    out = subprocess.run([p, name, lic, os.path.join(bindir, session)], capture_output=True, timeout=60).stdout.decode('latin-1')
    m = re.search(r'Session digest: (\w+)', out)
    return out, m and m.group(1)


# 1. the files on disk are the generator's
assert open(os.path.join(bindir, 'workload.txt')).read().split() == g.WORKLOAD and len(g.WORKLOAD) == 900
assert open(os.path.join(bindir, 'short.txt')).read().split() == g.SHORT
assert g.keygen('kestrel') == 'A985DB6B-2BF0304C-F2AEF304-DFF5D500'

# 2. genuine licences: the program and the model agree, short session and long
for name in ('kestrel', 'mov_eax', 'patchwork', 'offby1', 'nuked'):
    for session, tokens in (('short.txt', g.SHORT), ('workload.txt', g.WORKLOAD)):
        out, d = run(orig, name, g.keygen(name), session)
        assert 'Licensed to: ' + name in out and d == g.run(tokens, name), (name, session, out[-200:])
assert g.run(g.WORKLOAD, 'kestrel') == 'C9F53678' and g.run(g.SHORT, 'kestrel') == '732E178C'

# 3. a wrong licence: the visible check refuses it
assert 'Unregistered copy' in run(orig, 'offby1', JUNK, 'short.txt')[0]
assert 'Unregistered copy' in run(orig, 'offby1', g.keygen('kestrel'), 'short.txt')[0]

# 4. the first crack (visible check removed): the short session is perfect, the long one is wrong
naive = cr.naive(orig)
out, d = run(naive, 'offby1', JUNK, 'short.txt')
assert 'Licensed to: offby1' in out and d == g.run(g.SHORT, 'offby1')
out, d = run(naive, 'offby1', JUNK, 'workload.txt')
assert 'Licensed to: offby1' in out and d != g.run(g.WORKLOAD, 'offby1')
naive_digest = d

# 5. the static scan: who reads the licence
refs = xr.scan(exe)
fns = sorted({r[3] for r in refs})
keyrefs = [r for r in refs if r[1] == 'KEY']
trig = g.triggers()
want = sum(1 if t[1] == 0 else 2 for t in trig)
assert len(fns) == 15 and fns[-1] == 0x140002F40                      # fourteen operations and main
assert len([r for r in keyrefs if r[3] != 0x140002F40]) == want == 83   # one read per licence byte a trigger tests
assert len([r for r in keyrefs if r[3] == 0x140002F40]) == 2            # main: the address for decode, and the visible check
per_fn = {f: 0 for f in fns}
# triggers per operation, from the generator, against the functions in address order (op_add .. op_min, op_num, op_sto, op_rcl)
order = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 12, 13]
for f, op in zip(fns[:14], order):
    assert len([r for r in keyrefs if r[3] == f]) == sum(1 if t[1] == 0 else 2 for t in trig if t[0] == op), hex(f)

# 6. the crack: two functions replaced. Any name, any licence text, long session right
full = cr.crack(orig)
for name in ('offby1', 'patchwork', 'nuked', 'kestrel'):
    for lic in (JUNK, 'x'):
        out, d = run(full, name, lic, 'workload.txt')
        assert 'Licensed to: ' + name in out and d == g.run(g.WORKLOAD, name), (name, lic, out[-200:])
# one stub alone does not do it
half = bytearray(orig); c = cr.stub(cr.NH, False); half[cr.off(cr.NAME_HASH):cr.off(cr.NAME_HASH) + len(c)] = c
assert 'Unregistered copy' in run(bytes(half), 'offby1', JUNK, 'short.txt')[0]
assert bytes(g.name_hash('kestrel')) == cr.NH and len(cr.stub(cr.NH, False)) == 28 and len(cr.stub(cr.KEY, True)) == 33

shutil.rmtree(tmp, ignore_errors=True)
print('all good: %d runs of the real program' % runs)
print('naive crack, long session, offby1:', naive_digest, ' right:', g.run(g.WORKLOAD, 'offby1'), ' short:', g.run(g.SHORT, 'offby1'))
print('digests', {n: g.run(g.WORKLOAD, n) for n in ('offby1', 'patchwork', 'nuked')})
