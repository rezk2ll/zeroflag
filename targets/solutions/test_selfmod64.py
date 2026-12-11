# Proof for the mission "Code that changes itself": python test_selfmod64.py   (from targets/solutions)
import os, struct, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import selfmod64_keygen as kg
import seal_selfmod64 as seal

EXE = os.path.join(HERE, '..', 'bin', 'selfmod64.exe')
f = open(EXE, 'rb').read()
runs = 0


def run(exe, *args):
    global runs
    runs += 1
    p = subprocess.run([exe, *args], capture_output=True, timeout=30)
    return p.returncode, p.stdout.decode('latin-1').replace('\r', '').strip().split('\n')


# 1. the file: .blink is not code until it is decrypted with the checksum of .stub
s = seal.sections(f)
(_, stub_va, stub_len, stub_ro), (bo, blink_va, blink_len, blink_ro) = s['.stub'], s['.blink']
assert (0x140000000 + blink_va, blink_len, 0x140000000 + stub_va, stub_len) == (0x140016000, 0x94, 0x140017000, 0x105)
assert struct.unpack_from('<I', f, bo + 36)[0] == 0xE0000020                  # writable code
key = seal.selfsum(f[stub_ro:stub_ro + stub_len])
assert key == 0xF67DAE00, hex(key)
sealed = f[blink_ro:blink_ro + blink_len]
plain = seal.crypt(sealed, key)
assert plain[:6] == bytes.fromhex('B811111111C3') and plain[0x10] == 0x55 and plain[-1] == 0xC3
assert sealed[:6] != plain[:6] and bytes.fromhex('DEC0FE5A') in plain and bytes.fromhex('DEC0FE5A') not in sealed
assert bytes.fromhex('0DF0DEC0') in plain                                      # the constant that gets rotated
assert f.count(b'SMCLAY01') == 0

# 2. the keygen against the real program
for n in ['kestrel', 'offby1', 'mov_eax', 'nfo', 'abc', 'Z' * 31, 'KESTREL', 'patchwork']:
    ser = kg.serial(n)
    rc, out = run(EXE, n, ser)
    assert rc == 0 and out[-1] == 'Registered to %s. Thank you.' % n, (n, ser, out)
    a, b = ser.split('-')
    for bad in ('%08X-%s' % (int(a, 16) ^ 1, b), '%s-%08X' % (a, int(b, 16) ^ 0x80000000), b + '-' + a):
        rc, out = run(EXE, n, bad)
        assert rc == 1 and out[-1] == 'Wrong serial.', (n, bad, out)
assert run(EXE, 'ab', kg.serial('ab'))[0] == 1
assert kg.serial('kestrel') != kg.serial('KESTREL')
# the decoy constant gives a serial the program refuses
h = int(kg.serial('kestrel').split('-')[0], 16) ^ kg.constant(7)
decoy = '%08X-%08X' % (h ^ 0x11111111, (kg.rol(h, 13) + 0x11111111) & 0xFFFFFFFF)
assert run(EXE, 'kestrel', decoy)[0] == 1

tmp = tempfile.mkdtemp()


def variant(name, edits):
    g = bytearray(f)
    for off, data in edits:
        g[off:off + len(data)] = data
    p = os.path.join(tmp, name)
    open(p, 'wb').write(g)
    return p


at = lambda va: va - 0x140017000 + stub_ro          # file offset of an address in .stub
# 3. one changed byte in .stub (what a software breakpoint does) changes the key: the check becomes garbage
#    (1400170BD is padding behind a ret: never executed, only summed. The banner is lost with the crash: the pipe never gets flushed.)
codes = {}
for va, byte in ((0x1400170BD, b'\x90'), (0x1400170BD, b'\xCC'), (0x1400170BF, b'\x01'), (0x140017059, b'\xCC')):
    rc, out = run(variant('bp.exe', [(at(va), byte)]), 'kestrel', kg.serial('kestrel'))
    assert rc not in (0, 1) and 'Registered' not in ' '.join(out), (hex(va), rc, out)
    codes['%X=%s' % (va, byte.hex().upper())] = '%08X' % rc
    g = bytearray(f); g[at(va)] = byte[0]
    assert seal.selfsum(g[stub_ro:stub_ro + stub_len]) != key
print('exit codes with one byte of .stub changed:', codes)
# ...and a changed byte outside .stub does not matter (here: a padding byte in .text)
pad = f.find(b'\xCC' * 4, 0x400, 0xD000)
assert pad > 0
assert run(variant('pad.exe', [(pad, b'\x90')]), 'kestrel', kg.serial('kestrel'))[0] == 0

# 4. unsealed copies: plain code in the file, decryption switched off
nop5 = b'\x90' * 5
assert f[at(0x14001704C)] == 0xE8 and f[at(0x14001706C)] == 0xE8 and f[at(0x1400170C0)] == 0x55
for label, edits in (('two calls removed', [(at(0x14001704C), nop5), (at(0x14001706C), nop5)]), ('crypt returns at once', [(at(0x1400170C0), b'\xC3')])):
    p = variant('unsealed.exe', [(blink_ro, plain)] + edits)
    for n in ('kestrel', 'nfo'):
        assert run(p, n, kg.serial(n)) == (0, ['BlinkSafe 1.0 (c) Blinksoft', 'Registered to %s. Thank you.' % n]), label
        assert run(p, n, '11111111-22222222')[0] == 1, label
# plain code but decryption still on: it gets scrambled, the program dies
rc, out = run(variant('half.exe', [(blink_ro, plain)]), 'kestrel', kg.serial('kestrel'))
assert rc not in (0, 1), rc
# 5. the reference unpacker gives the same file as the first variant, and it runs
out_p = os.path.join(tmp, 'ref.exe')
subprocess.run([sys.executable, '-I', os.path.join(HERE, 'selfmod64_unseal.py'), EXE, out_p], check=True, capture_output=True)
ref = open(out_p, 'rb').read()
want = bytearray(f); want[blink_ro:blink_ro + blink_len] = plain; want[at(0x14001704C):at(0x14001704C) + 5] = nop5; want[at(0x14001706C):at(0x14001706C) + 5] = nop5
assert ref == bytes(want)
assert run(out_p, 'offby1', kg.serial('offby1'))[0] == 0
open(os.path.join(HERE, 'selfmod64_blink_plain.hex'), 'w').write(plain.hex().upper() + '\n')
for n in os.listdir(tmp):
    os.remove(os.path.join(tmp, n))
os.rmdir(tmp)
print('all good: %d runs of the real program' % runs)
