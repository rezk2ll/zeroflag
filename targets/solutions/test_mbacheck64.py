# Proves the mission "Arithmetic that lies" against the real program. Run from the targets folder:
#   python solutions/test_mbacheck64.py bin/mbacheck64.exe
# It emulates nothing: the four hidden functions are read from the C source and compared with what
# x64dbg logged for the shipped binary (the numbers in PROBES were copied from that log).
import itertools, os, random, re, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import mba_simplify as s
import mbacheck64_keygen as k

exe = os.path.abspath(sys.argv[1])
M = 0xFFFFFFFF


def real(name, serial):
    return subprocess.run([exe, name, serial], capture_output=True, creationflags=0x08000000, timeout=30).returncode == 0


# 1. the serials
for n in ['kestrel', 'mov_eax', 'patchwork', 'abc', 'n0p', 'a' * 32, 'The quick brown fox']:
    ser = k.serial(n)
    assert real(n, ser), (n, ser)
    for bad in (ser[:-1] + ('0' if ser[-1] != '0' else '1'), ('0' if ser[0] != '0' else '1') + ser[1:]):
        assert not real(n, bad), (n, bad)
assert k.name_hash('kestrel') == 0xEFE545E2          # EDX at 1400011E7 in x64dbg
assert k.serial('kestrel') == '0F6817B8-8E5E56FF' and k.serial('abc') == 'FD73593E-0B9373D3'

# 2. the four functions as the C source writes them
src = open(os.path.join(here, '..', 'src', 'mbacheck64.c')).read()
funcs = {}
for name, body in re.findall(r'MBA (f\d)\(u32 x, u32 y\) \{ return (.+?); \}', src):
    funcs[name] = eval('lambda x, y: (' + body + ') & 0xFFFFFFFF')
assert sorted(funcs) == ['f1', 'f2', 'f3', 'f4']

# 3. what x64dbg logged at each call (f(0,0), f(0,1), f(1,0), f(1,1), f(12345678, 9ABCDEF0)) and what it must mean
PROBES = {
    'f1': ([0x0, 0x1, 0x1, 0x2, 0xACF13568], 'x + y', lambda x, y: x + y),
    'f2': ([0x0, 0x1, 0x1, 0x0, 0x88888888], 'x ^ y', lambda x, y: x ^ y),
    'f3': ([0x0, 0xFFFFFFFF, 0x1, 0x0, 0x77777788], 'x - y', lambda x, y: x - y),
    'f4': ([0x1337, 0x1339, 0x1338, 0x133A, 0x47AE278F], 'x + 2*y + 0x1337', lambda x, y: x + 2 * y + 0x1337),
}
rnd = random.Random(1)
for name, (vals, want, plain) in PROBES.items():
    f = funcs[name]
    assert [f(0, 0), f(0, 1), f(1, 0), f(1, 1), f(s.CHECK_X, s.CHECK_Y)] == vals, name
    coef = s.solve(*vals[:4])
    assert s.text(coef) == want, (name, s.text(coef))
    assert s.evaluate(coef, s.CHECK_X, s.CHECK_Y) == vals[4]
    for _ in range(20000):
        x, y = rnd.getrandbits(32), rnd.getrandbits(32)
        assert f(x, y) == s.evaluate(coef, x, y) == plain(x, y) & M

# 4. the claim behind the method: every bitwise function of two bits is a + b*x + c*y + d*x*y
for table in itertools.product((0, 1), repeat=4):          # all 16 truth tables: t(0,0) t(0,1) t(1,0) t(1,1)
    a = table[0]; c = table[1] - a; b = table[2] - a; d = table[3] - a - b - c
    for x, y in itertools.product((0, 1), repeat=2):
        assert a + b * x + c * y + d * x * y == table[2 * x + y]
# and the limit of the method: a product of two bitwise terms is not linear, and the fifth probe shows it
g = lambda x, y: ((x & y) * (x | y)) & M
coef = s.solve(g(0, 0), g(0, 1), g(1, 0), g(1, 1))
assert s.evaluate(coef, s.CHECK_X, s.CHECK_Y) != g(s.CHECK_X, s.CHECK_Y)
g = lambda x, y: ((x ^ 0x55) + y) & M                    # a constant inside a bitwise term: also outside the method
coef = s.solve(g(0, 0), g(0, 1), g(1, 0), g(1, 1))
assert s.evaluate(coef, s.CHECK_X, s.CHECK_Y) != g(s.CHECK_X, s.CHECK_Y)
# three variables: eight unknowns over (1, x, y, z, x&y, x&z, y&z, x&y&z), eight probes with 0 and 1
g3 = lambda x, y, z: (3 * (x | z) - 2 * (~y & z) + 5 * (x ^ y ^ z) - (x & ~z) + 7) & M
c = {}
for bits in itertools.product((0, 1), repeat=3):          # Moebius transform over the subsets
    c[bits] = (g3(*bits) - sum(v for k2, v in c.items() if k2 != bits and all(a <= b for a, b in zip(k2, bits)))) & M
for _ in range(5000):
    v = [rnd.getrandbits(32) for _ in range(3)]
    tot = 0
    for bits, co in c.items():
        term = M
        for bit, val in zip(bits, v):
            if bit: term &= val
        tot += co * (term if any(bits) else 1)
    assert tot & M == g3(*v)
# numbers the lesson uses in its worked examples
assert (5 ^ 3) + 2 * (5 & 3) == 8 and (5 | 3) + (5 & 3) == 8
assert s.text(s.solve(0, 1, 1, 1)) == 'x | y'
print('all good')
