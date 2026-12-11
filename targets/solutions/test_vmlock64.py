# Proves the mission "Break a better VM" against the real program. Run from the targets folder:
#   python solutions/test_vmlock64.py bin/vmlock64.exe
import contextlib, io, os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import vmlock64_disasm as d
import vmlock64_keygen as k
sys.path.insert(0, os.path.dirname(here))
import vm2_asm

exe = os.path.abspath(sys.argv[1])


def real(name, serial):
    return subprocess.run([exe, name, serial], capture_output=True, creationflags=0x08000000, timeout=30).returncode == 0


def out_of(script, *args):
    return subprocess.run([sys.executable, os.path.join(here, script), *args], capture_output=True, text=True).stdout


code = d.read_va(exe, d.BYTECODE_VA, d.BYTECODE_SIZE)
plain, enc, starts = vm2_asm.assemble()
assert code == enc, 'the bytecode in the program is not what vm2_asm.py makes'
ins = list(d.instructions(code))
assert [i[0] for i in ins] == starts and b''.join(i[4] for i in ins) == plain
for name, (codes, fmt) in vm2_asm.OPS.items():
    for c in codes:
        assert d.OPS[c] == (name, fmt)
names = ['kestrel', 'mov_eax', 'patchwork', 'abc', 'n0p', 'a' * 32, 'The quick brown fox']
for n in names:
    s = k.serial(n)
    assert real(n, s), (n, s)
    assert d.run(code, n, s)[0] == 1
    for bad in (s[:-1] + ('0' if s[-1] != '0' else '1'), ('0' if s[0] != '0' else '1') + s[1:]):
        assert not real(n, bad), (n, bad)
        assert d.run(code, n, bad)[0] == 0
# numbers the lesson quotes (the trace lengths were also counted in x64dbg)
assert len(ins) == 49
assert d.run(code, 'kestrel', k.serial('kestrel'))[1] == 165
assert d.run(code, 'kestrel', '11111111-22222222')[1] == 154
assert d.run(code, 'abc', '11111111-22222222')[1] == 78
assert k.name_hash('kestrel') == 0xE384B040 and k.name_hash('abc') == 0x23E06ACA
assert (0x10DCD * pow(0x10DCD, -1, 1 << 32)) % (1 << 32) == 1 and pow(0x10DCD, -1, 1 << 32) == 0xA5E2A705
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    d.lift(code)
lifted = buf.getvalue().splitlines()
assert lifted[3] == '0027  r0 = ((rol((r0 ^ name[r1]), 9) + r1) * 0x45D9F3B)', lifted
assert len(lifted) == 10
out = out_of('vmlock64_starter.py', exe)
assert out.startswith('91 47 4A 30 CB 1E DB') and out.splitlines()[1] == '0000  54  PUSHI', out
out = out_of('vmlock64_lift_starter.py')
assert out.splitlines() == ['0005  r0 = 0xC0FFEE11', '000C  r1 = 0', '0013  if (r1 - len) == 0: goto 0036'], out
print('all good:', len(names), 'names')
