# Proof for mission "Keygen from pseudo-code": Ghidra's C for timeclock64.exe before and after the names of the mission,
# and targets/tools/timeclock_keygen.py (the Python port of that C) against the real program: for this machine's ID
# as the registration box shows it, and for a second ID written into the program's memory before the check.
import sys, subprocess
from hidden import *
os.environ.setdefault('GHIDRA_INSTALL_DIR', r'C:\Tools\ghidra_12.2_PUBLIC')
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.join(HERE, '..', 'tools'); sys.path.insert(0, TOOLS)
import timeclock_keygen as kg
EXE = os.path.join(BIN, 'timeclock64.exe'); OUT = os.path.expanduser('~')
def ghidra(*what):
    r = subprocess.run([sys.executable, os.path.join(TOOLS, 'ghidra_decompile.py'), EXE, *what], capture_output=True, text=True); return '\n'.join(l for l in r.stdout.splitlines() if l.strip())
SHOW = ('1400012f0', '140001700', '140001760', '1400017d0', 'str:%08X')
NAMES = ('sig:int wsprintfA(char *out, char *fmt, uint a)',
         'c:struct Registration { char name[64]; char serial[64]; int letters; };',
         'c:struct Product { char abbr[4]; uint k; };',
         'data:1400150d4=Registration g_reg', 'data:140015040=char[16] g_id', 'data:140015050=char[64] g_in_name', 'data:140015090=char[64] g_in_serial',
         'data:140015160=char[64] g_about_name', 'data:1400151a0=char[64] g_work', 'data:140015030=char[4] g_product', 'data:140015000=Product * g_table',
         'proto:140001690=int CountLetters(void)', 'proto:1400016c0=void ToUpper(char *s)', 'proto:1400018d0=uint ProductConstant(void)',
         'proto:140001760=uint NamePart(void)', 'proto:1400017d0=void IdPart(char *out)',
         'proto:140001700=void MakeSerial(char *out)', 'proto:1400012f0=int CheckSerial(void)')
before = ghidra(*SHOW); open(os.path.join(OUT, 'zf_timeclock64_before.c'), 'w', newline='\n').write(before + '\n')
after = ghidra(*NAMES, *SHOW); open(os.path.join(OUT, 'zf_timeclock64_after.c'), 'w', newline='\n').write(after + '\n')
for l in ('a = NamePart();', 'wsprintfA(out,"%lu",a);', 'lstrcatA(out,"-TC-");', 'IdPart(local_48);', 'uVar4 = iVar3 * 0x101 + 0x1505;', 'uVar4 = (uint)pbVar2[-1] ^ uVar4 * 0x21;',
          'out[4] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[uVar4 >> 0x14 & 0x1f];', 'if (iVar3 == 4) break;', '* uVar2) - 1;'): assert l in after, l
print('   before: %d lines, after: %d lines' % (before.count('\n') + 1, after.count('\n') + 1))
print('\n'.join(l for l in after.splitlines() if '%08X' in l or 'GetVolumeInformationA' in l))

b = target('timeclock64.exe'); t = b.find(b'MC\0\0'); assert b[t + 16:t + 18] == b'TC' and struct.unpack_from('<I', b, t + 20)[0] == 0x3E9 == kg.K
assert b.find(kg.ALPHABET.encode()) > 0
k.OpenProcess.restype = ctypes.c_void_p; k.WriteProcessMemory.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t, ctypes.c_void_p]
def typed(name, ser, fake_id=None):
    """-> (the machine ID in the box, the message boxes after OK)"""
    p, d = launch(b); time.sleep(1.5); dl = boxes(p); assert dl, 'no registration box'
    h = dl[0][2]; mid = gettext(u.GetDlgItem(h, 1003))
    if ser is None: p.kill(); return mid, ''
    if fake_id:
        hp = k.OpenProcess(0x1F0FFF, False, p.pid); assert k.WriteProcessMemory(hp, 0x140015040, fake_id.encode() + b'\0', len(fake_id) + 1, None)
    settext(u.GetDlgItem(h, 1001), name); settext(u.GetDlgItem(h, 1002), ser); u.PostMessageW(h, 0x111, 1, 0); time.sleep(1.2)
    r = ' / '.join(x for x in show(boxes(p)) if 'Machine ID' not in x); p.kill(); return mid, r
mid, _ = typed('', None); print('   machine ID of this box: %d hex digits' % len(mid)); assert len(mid) == 8 and int(mid, 16) >= 0
n = 1
for name in ('Lena', 'kestrel', 'mov_eax', 'Off By One'):
    out = subprocess.run([sys.executable, os.path.join(TOOLS, 'timeclock_keygen.py'), name, mid], capture_output=True, text=True).stdout.strip()
    assert out == kg.serial(name, mid) and len(out.split('-TC-')[1]) == 29
    _, r = typed(name, out); n += 1; print('   %-11s this box        %s' % (name, r)); assert 'Thank you for registering, %s!' % name in r, r
for name, fid in (('kestrel', 'C0DE5EED'), ('patchwork', '0BADF00D'), ('Lena', '00000000')):
    s = kg.serial(name, fid); _, r = typed(name, s, fid); n += 1; print('   %-11s %s %s  %s' % (name, fid, s, r)); assert 'Thank you' in r, r
_, r = typed('kestrel', kg.serial('kestrel', 'C0DE5EED')); n += 1; print('   serial for another machine:', r); assert 'Wrong serial' in r
_, r = typed('kestrel', kg.serial('kestrel', mid).lower()); n += 1; print('   lower case:', r); assert 'Thank you' in r
_, r = typed('kestrel', '%u-TC-%s' % (sum(c * 0x9C4 - 1 for c in b'KESTREL'), kg.id_part(mid))); n += 1; print('   WeekPlanner constant:', r); assert 'Wrong serial' in r
p, d = launch(b, {'timeclock.key': '[Key]\r\nName=patchwork\r\nSerial=%s\r\n' % kg.serial('patchwork', mid)}); time.sleep(1.5)
r = ' / '.join('[%s] "%s"' % (w[0], w[1]) for w in wins(p.pid)); p.kill(); n += 1; print('   key file:', r); assert '#32770' not in r and 'TimeClock 64' in r
cleanup(); print('all good: %d runs' % n)
