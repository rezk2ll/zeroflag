# Proof for the mission "Debugger detected", the part that needs no debugger:
#   python test_antidebug64.py ../bin/antidebug64.exe
# The debugger half (what each check sees, what each fix does) was run in headless x64dbg; the serials
# those runs showed are pinned below against the model in antidebug64_keygen.py.
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import antidebug64_keygen as g

exe = os.path.abspath(sys.argv[1])
runs = 0


def run(*args):
    global runs
    runs += 1
    p = subprocess.run([exe, *args], capture_output=True, timeout=60)
    return p.returncode, p.stdout.decode('latin-1').strip().splitlines()[-1]


names = ['kestrel', 'offby1', 'mov_eax', 'patchwork', 'x', 'a name with spaces', 'Z' * 32]
for n in names:
    s = g.serial(n)
    assert run(n, s) == (0, 'Registered to %s. Thank you.' % n), (n, s, run(n, s))
    a, b = s.split('-')
    for bad in ('%08X-%s' % (int(a, 16) ^ 1, b), '%s-%08X' % (a, int(b, 16) ^ 0x80000000), b + '-' + a, '00000000-00000000'):
        assert run(n, bad) == (1, 'Wrong serial.'), (n, bad)
assert run('kestrel')[0] == 2 and run('kestrel', '123')[0] == 2 and run('Z' * 33, g.serial('Z' * 33))[0] == 2

# the serials the debugger sessions showed for kestrel, and that a clean run refuses every poisoned one
assert g.serial('kestrel') == '6103C230-02D73E3C' and g.serial('offby1') == '01A30AD5-CBFAE749'
seen = {
    'only the loud check and the thread fixed': (g.key(flag=0x70, force=0x40000060, port=g.M, status=0, flags=0), '692C310E-65DD4B8D', 0x2E18470E),
    'hide, thread fixed, kernel not': (g.key(port=g.M, status=0, flags=0), '12001040-7F093173', 0x8925D11E),
    'all fixed, hardware breakpoint on 14000113E': (g.key(drx=0x14000113E), '7942179F-ACDF97DD', None),
}
for what, (k, s, kk) in seen.items():
    assert g.serial('kestrel', k) == s and (kk is None or k == kk), what
    assert run('kestrel', s) == (1, 'Wrong serial.'), what
# the stall inside the stopwatch window ended with key 7E99B800: that is K0 plus a whole number of penalties
assert any(g.key(ms=200 * n) == 0x7E99B800 for n in range(1, 200))

# the bytes the lesson quotes
f = open(exe, 'rb').read()
at = lambda va, n: f[va - 0x140001000 + 0x400: va - 0x140001000 + 0x400 + n].hex(' ').upper()
assert at(0x140001022, 10) == 'FF 15 48 1E 01 00 85 C0 74 16'
assert at(0x140001164, 9) == '65 48 8B 04 25 60 00 00 00' and at(0x14000116D, 6) == '8B 88 BC 00 00 00'
assert at(0x14000113E, 4) == '31 FA 31 F1' and at(0x14000111E, 5) == 'E8 BD 02 00 00'
assert f[0x11E00:0x11E04] == (0xB11C50F7).to_bytes(4, 'little')
print('all good: %d runs of the real program' % runs)
