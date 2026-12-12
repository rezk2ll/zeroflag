# Proof for mission "Name things": Ghidra's C for weekplanner64.exe as it comes out, and again after the names, the struct
# and the signatures of the mission are applied (same tool, same arguments as in the mission text). Then keys from the
# algorithm read out of the renamed C, given to the real program: typed into its registration box and as a key file.
import sys, subprocess
from hidden import *
os.environ.setdefault('GHIDRA_INSTALL_DIR', r'C:\Tools\ghidra_12.2_PUBLIC')
TOOL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools', 'ghidra_decompile.py')
EXE = os.path.join(BIN, 'weekplanner64.exe'); OUT = os.path.expanduser('~')
def ghidra(*what):
    r = subprocess.run([sys.executable, TOOL, EXE, *what], capture_output=True, text=True); return '\n'.join(l for l in r.stdout.splitlines() if l.strip())
SHOW = ('140001290', '140001620', '140001650', '140001690', '140001750')
NAMES = ('sig:int wsprintfA(char *out, char *fmt, uint a)',
         'c:struct Registration { char name[64]; char serial[64]; int letters; };',
         'c:struct Product { char abbr[4]; uint k; };',
         'data:1400150c4=Registration g_reg', 'data:140015040=char[64] g_in_name', 'data:140015080=char[64] g_in_serial',
         'data:140015150=char[64] g_about_name', 'data:140015190=char[64] g_work', 'data:140015030=char[4] g_product',
         'data:140015000=Product * g_table',
         'proto:140001620=int CountLetters(void)', 'proto:140001650=void ToUpper(char *s)', 'proto:140001750=uint ProductConstant(void)',
         'proto:140001690=void MakeSerial(char *out)', 'proto:140001290=int CheckSerial(void)')
before = ghidra(*SHOW); open(os.path.join(OUT, 'zf_weekplanner64_before.c'), 'w', newline='\n').write(before + '\n')
for l in ('lstrcpynA(&DAT_1400150c4,&DAT_140015040,0x40);', '_DAT_140015144 = FUN_140001620();', 'FUN_140001690(local_58);', 'wsprintfA(local_38,"%lu");'): assert l in before, l
assert '* uVar' not in before                                   # the multiplication is not in the first output at all
after = ghidra(*NAMES, *SHOW); open(os.path.join(OUT, 'zf_weekplanner64_after.c'), 'w', newline='\n').write(after + '\n')
for l in ('lstrcpynA(g_reg.name,g_in_name,0x40);', 'g_reg.letters = CountLetters();', 'if (2 < g_reg.letters) {', 'ToUpper(g_reg.serial);', 'MakeSerial(local_58);',
          'a = (a + (byte)*pcVar3 * uVar2) - 1;', 'if (*pcVar3 != 0x20) {', 'wsprintfA(local_38,"%lu",a);', 'return pPVar1->k;', 'pPVar1 = g_table + 3;'): assert l in after, l
def func(text, name): return text.split('// ---- ' + name)[1].split('// ----')[0].strip()
# the shorter command of the mission's struct step prints the same CheckSerial
STEP = [x for x in NAMES if 'Registration' in x or 'g_in_' in x or 'g_about' in x or x.startswith('proto:') and 'Product' not in x]
part = ghidra(*STEP, '140001290'); assert func(part, 'CheckSerial') == func(after, 'CheckSerial'), part
print('   %d arguments give the same CheckSerial as all %d' % (len(STEP), len(NAMES)))
print('   before: %d lines, after: %d lines' % (before.count('\n') + 1, after.count('\n') + 1))

b = target('weekplanner64.exe'); t = b.find(b'MC\0\0'); table = {b[t + 8 * i:t + 8 * i + 2].decode(): struct.unpack_from('<I', b, t + 8 * i + 4)[0] for i in range(5)}
print('   table at file offset %X:' % t, {k: '%X' % v for k, v in table.items()}); assert table == {'MC': 0x7A2, 'PB': 0x5F1, 'TC': 0x3E9, 'WP': 0x9C4, 'AX': 0x2B7}
def serial(name, k=0x9C4):                # written from the renamed C
    a = 0
    for c in name.upper().encode():
        if c != 0x20: a = (a + c * k - 1) & 0xFFFFFFFF
    return 'WPK-%u' % a
def typed(name, ser):
    p, d = launch(b); time.sleep(1.5); dl = boxes(p); assert dl, 'no registration box'
    h = dl[0][2]; settext(u.GetDlgItem(h, 1001), name); settext(u.GetDlgItem(h, 1002), ser); u.PostMessageW(h, 0x111, 1, 0); time.sleep(1.2)
    r = ' / '.join(show(boxes(p))); p.kill(); return r
def keyfile(name, ser):
    p, d = launch(b, {'weekplanner.key': '[Key]\r\nName=%s\r\nSerial=%s\r\n' % (name, ser)}); time.sleep(1.5)
    r = ' / '.join('[%s] "%s"' % (w[0], w[1]) for w in wins(p.pid)); p.kill(); return r
n = 0
for name in ('Lena', 'kestrel', 'mov_eax', 'patchwork', 'Off By One', 'abc'):
    r = typed(name, serial(name)); n += 1; print('   %-12s %-16s %s' % (name, serial(name), r)); assert 'Thank you for registering, %s!' % name in r, r
r = typed('kestrel', serial('kestrel').lower()); n += 1; print('   lower-case serial:', r); assert 'Thank you' in r    # the typed serial is put in capitals first
r = typed('kestrel', serial('Kestrel', 0x3E9)); n += 1; print('   TimeClock constant:', r); assert 'Wrong serial' in r
r = typed('kestrel', serial('kestrel')[:-1]); n += 1; print('   one digit short:', r); assert 'Wrong serial' in r
r = typed('a b', serial('a b')); n += 1; print('   two letters:', r); assert 'at least 3 letters' in r
assert serial('Off By One') == serial('OFFBYONE') == serial('offbyone')
r = keyfile('patchwork', serial('patchwork')); n += 1; print('   key file:', r); assert '[TWeekPlanner] "WeekPlanner 64"' in r
r = keyfile('patchwork', 'WPK-1'); n += 1; print('   bad key file:', r); assert 'TWeekPlanner' not in r and '#32770' in r
cleanup(); print('all good: %d runs' % n)
