# Proves the mission "Break a VM" against the real program. Run from the targets folder:
#   python solutions/test_vmcrack64.py bin/vmcrack64.exe
import os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import vmcrack64_disasm as d
import vmcrack64_keygen as k
sys.path.insert(0, os.path.dirname(here))
import vm_asm

exe = os.path.abspath(sys.argv[1])


def real(name, serial):
    return subprocess.run([exe, name, serial], capture_output=True, creationflags=0x08000000, timeout=30).returncode == 0


code = d.read_va(exe, d.BYTECODE_VA, d.BYTECODE_SIZE)
assert code == vm_asm.assemble(), 'the bytecode in the program is not what vm_asm.py makes'
assert [n for n, _ in d.OPS] == [n for n, _ in sorted(vm_asm.OPS.items(), key=lambda kv: kv[1][0])]
names = ['kestrel', 'mov_eax', 'patchwork', 'abc', 'n0p', 'a' * 32, 'The quick brown fox']
for n in names:
    s = k.serial(n)
    assert real(n, s), (n, s)
    assert d.run(code, n, s)[0] == 1
    for bad in (s[:-1] + ('0' if s[-1] != '0' else '1'), ('0' if s[0] != '0' else '1') + s[1:]):
        assert not real(n, bad), (n, bad)
        assert d.run(code, n, bad)[0] == 0
# the trace lengths the lesson quotes (also seen in x64dbg with a logging breakpoint)
assert d.run(code, 'kestrel', k.serial('kestrel'))[1] == 89
assert d.run(code, 'kestrel', '00000000-00000000')[1] == 81
assert d.run(code, 'abc', '00000000-00000000')[1] == 45
out = subprocess.run([sys.executable, os.path.join(here, 'vmcrack64_starter.py'), exe], capture_output=True, text=True).stdout
assert out.startswith('0A 01 00 03 02 34 12 ED 5E') and 'opcode A: not decoded yet' in out, out
print('all good:', len(names), 'names')
