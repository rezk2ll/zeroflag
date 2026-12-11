# Proves the mission "Opaque" against the real program. Run from the targets folder, with a Python that has z3:
#   python solutions/test_opaque64.py bin/opaque64.exe
import os, shutil, subprocess, sys, tempfile
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import opaque64_keygen as k

exe = os.path.abspath(sys.argv[1])
M = 0xFFFFFFFF
NAMES = ['kestrel', 'mov_eax', 'patchwork', 'abc', 'n0p', 'a' * 32, 'The quick brown fox'] + ['user%d' % i for i in range(40)]


def real(name, serial, prog=exe):
    return subprocess.run([prog, name, serial], capture_output=True, timeout=30).returncode == 0


# 1. the serials, and the trap: a keygen that drops the cmovb is wrong exactly for the names that take it
trapped = 0
for n in NAMES:
    s = k.serial(n)
    assert real(n, s), (n, s)
    assert not real(n, s[:-1] + ('0' if s[-1] != '0' else '1'))
    h = k.name_hash(n)
    takes = ((h * h) & M) % 7 == 3
    trapped += takes
    naive = k.serial(n, trust_the_maths=True)
    assert (naive == s) == (not takes) and real(n, naive) == (not takes), n
assert trapped >= 3, trapped
assert [((k.name_hash(n) ** 2) & M) % 7 == 3 for n in ('kestrel', 'mov_eax', 'patchwork', 'abc')] == [False, False, True, False]
assert k.name_hash('kestrel') == 0x237E629B and k.name_hash('patchwork') == 0xB64EAB26
assert k.serial('patchwork') == 'E73F8DB2-C6738728' and k.serial('patchwork', True) == '82787020-D7229F76'
assert k.serial('abc') == '0DE62F5B-4121A153' and k.serial('kestrel') == 'E3EB0B0A-C09FC56F'

# 2. numbers the lesson quotes
assert [i * i % 7 for i in range(7)] == [0, 1, 4, 2, 2, 4, 1]                  # no 3: true for whole numbers
assert 0x10005 ** 2 == 0x1000A0019 and 0x1000A0019 % 7 == 0 and 0xA0019 % 7 == 3  # and false after the wrap
assert next(x for x in range(1, 1 << 20) if ((x * x) & M) % 7 == 3) == 0x10005
assert (0xB6DB6DB7 * 7) & M == 1                                              # the magic number is 1/7 modulo 2**32
for x in list(range(5000)) + [M - i for i in range(5000)]:
    assert (((x * 0xB6DB6DB7 + 0xDB6DB6DB) & M) < 0x24924925) == (x % 7 == 3)
assert {x * x % 8 for x in range(8)} == {0, 1, 4} and {(7 * y * y - 1) % 8 for y in range(8)} == {3, 6, 7}

# 3. the patch the lesson asks for: three conditional jumps become plain jumps, and the program behaves the same
PATCH = {0x5FC: (0x74, 0xEB), 0x648: (0x75, 0xEB), 0x696: (0x74, 0xEB)}
data = bytearray(open(exe, 'rb').read())
for off, (old, new) in PATCH.items():
    assert data[off] == old, hex(off)
    data[off] = new
tmp = tempfile.mkdtemp()
patched = os.path.join(tmp, 'opaque64_clean.exe')
open(patched, 'wb').write(data)
os.chmod(patched, 0o755)
for n in NAMES[:12]:
    assert real(n, k.serial(n), patched) and not real(n, k.serial(n)[:-1] + 'G', patched)
assert not real('patchwork', k.serial('patchwork', True), patched)
shutil.rmtree(tmp, ignore_errors=True)

# 4. the solver's verdicts (needs z3)
import opaque64_prove as p
assert p.r1 == (True, False) and p.r3 == (True, False) and p.r4 == (True, False) and p.r2 == (True, True) and p.same is None
print('all good: %d names, %d of them take the cmovb' % (len(NAMES), trapped))
