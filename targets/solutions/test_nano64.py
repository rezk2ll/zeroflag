# Proof for the mission "Nanomites":
#   python test_nano64.py ../bin/nano64.exe
import os, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import nano64_fix as fx
import nano64_keygen as kg

exe = os.path.abspath(sys.argv[1])
tmp = tempfile.mkdtemp()
runs = 0


def run(path, *args):
    global runs
    runs += 1
    p = subprocess.run([path, *args], capture_output=True, timeout=60)
    out = p.stdout.decode('latin-1').strip().splitlines()
    return p.returncode, out[-1] if out else ''


f = open(exe, 'rb').read()
# 1. the table: seven real nanomites and three that point into dead code
t = fx.table(f)
assert [(hex(s), fx.JCC[c], hex(g)) for s, c, g in t] == [
    ('0x14000100e', 'je', '0x140001059'), ('0x140001016', 'jb', '0x140001026'), ('0x14000101e', 'ja', '0x140001026'),
    ('0x14000103b', 'jne', '0x14000104a'), ('0x14000105d', 'jl', '0x14000108d'), ('0x14000106d', 'jne', '0x14000108d'),
    ('0x140001081', 'jne', '0x14000108d'), ('0x140001090', 'je', '0x140001051'), ('0x140001098', 'jl', '0x140001009'),
    ('0x1400010a0', 'jg', '0x140001059')], t
assert b'NANOTBL1' not in f and f.count(bytes.fromhex('CC9090909090')) == 10

fixed = os.path.join(tmp, 'nano64_fixed.exe')
open(fixed, 'wb').write(fx.fix(f))
half = bytearray(fx.fix(f))                                   # one jump left out: the child must die at it
o = fx.off(0x14000103B, fx.TEXT)
half[o:o + 6] = bytes.fromhex('CC9090909090')
halfp = os.path.join(tmp, 'nano64_half.exe')
open(halfp, 'wb').write(half)

names = ['kestrel', 'KESTREL', 'offby1', 'mov_eax', 'patchwork', 'abc', 'Z' * 32, 'a b c']
for n in names:
    s = kg.serial(n)
    a, b = s.split('-')
    bads = ['%08X-%s' % (int(a, 16) ^ 1, b), '%s-%08X' % (a, int(b, 16) ^ 2), b + '-' + a]
    # the program as shipped: parent debugs child
    assert run(exe, n, s) == (0, 'Registered to %s. Thank you.' % n), (n, s, run(exe, n, s))
    for bad in bads:
        assert run(exe, n, bad) == (1, 'Wrong serial.'), (n, bad)
    # the fixed copy, run as the child directly, with nobody debugging it
    assert run(fixed, n, s, '#')[0] == 0, (n, s)
    for bad in bads:
        assert run(fixed, n, bad, '#')[0] == 1
    # the fixed copy still works the normal way too
    assert run(fixed, n, s)[0] == 0
assert kg.serial('kestrel') == kg.serial('KESTREL')
assert run(exe, 'ab', kg.serial('ab')) == (1, 'Wrong serial.')            # under three letters: never
# the unfixed child alone dies at the first breakpoint (exit code 80000003); so does a half-fixed one
assert run(exe, 'kestrel', kg.serial('kestrel'), '#')[0] == 0x80000003
assert run(halfp, 'kestrel', kg.serial('kestrel'), '#')[0] == 0x80000003
shutil.rmtree(tmp, ignore_errors=True)
print('all good: %d runs of the real program' % runs)
print('kestrel', kg.serial('kestrel'), [kg.serial(n) for n in ('offby1', 'mov_eax', 'nfo')])
