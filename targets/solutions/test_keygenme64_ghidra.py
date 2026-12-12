# Proof for mission "Ghidra, first contact": the decompiler's real output for keygenme64.exe, before and after wsprintfA gets
# the signature it is really called with, and serials from the algorithm read out of that C, typed into the real program.
import sys, subprocess
from hidden import *
os.environ.setdefault('GHIDRA_INSTALL_DIR', r'C:\Tools\ghidra_12.2_PUBLIC')
TOOL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools', 'ghidra_decompile.py')
EXE = os.path.join(BIN, 'keygenme64.exe'); OUT = os.path.expanduser('~')
def ghidra(*what):
    r = subprocess.run([sys.executable, TOOL, EXE, *what], capture_output=True, text=True); return '\n'.join(l for l in r.stdout.splitlines() if l.strip())
before = ghidra('str:%u-%X'); open(os.path.join(OUT, 'zf_keygenme64_before.c'), 'w', newline='\n').write(before + '\n')
print(before[:300]); assert 'FUN_140001350' in before and 'wsprintfA(local_88,"%u-%X");' in before and '>> 1' not in before
after = ghidra('sig:int wsprintfA(char *out, char *fmt, uint a, uint b)', '140001350'); open(os.path.join(OUT, 'zf_keygenme64_after.c'), 'w', newline='\n').write(after + '\n')
for line in ('iVar35 = (uint)(bVar48 >> 1) + iVar35 + (uint)bVar48 * (uint)bVar48;', 'uVar36 = iVar35 * uVar33 ^ 0x151;', 'wsprintfA(local_88,"%u-%X",uVar36,uVar33 * 100);'):
    assert line in after, line
print('   before: %d lines, after: %d lines' % (before.count('\n') + 1, after.count('\n') + 1))

def serial(name):                      # written from the decompiler's C
    total = 0
    for c in name.encode(): total += (c >> 1) + c * c
    return '%u-%X' % ((total * len(name) ^ 0x151) & 0xFFFFFFFF, len(name) * 100)
T = target('keygenme64.exe'); n = 0
for name, ser, want in [(x, serial(x), 'Well done') for x in ('Lena', 'kestrel', 'patchwork', 'OFFBY1', 'All Reversers Everywhere', 'a', 'ab')] + [('kestrel', serial('kestrel') + '0', 'wrong serial'), ('patchwork', serial('Patchwork'), 'wrong serial')]:
    p, d = launch(T); m = main_of(p, 'KeygenMe64'); time.sleep(0.3)
    settext(u.GetDlgItem(m[2], 106), name); settext(u.GetDlgItem(m[2], 107), ser); r = press(p, m[2], 108); p.kill(); n += 1
    print('   %-26s %-22s %s' % (name, ser, r)); assert want in str(r), r
cleanup(); print('all good: %d runs' % n)
