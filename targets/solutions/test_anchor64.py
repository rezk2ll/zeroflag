# Proof for the mission "Denuvo-style: bound to the machine". Runs the real programs.
#   python -I test_anchor64.py ../bin/anchor64.exe
import itertools, os, re, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.dirname(HERE))
import anchor_gen as g
import anchor64_fp as fp
import anchor64_crack as cr

exe = os.path.abspath(sys.argv[1])
bindir = os.path.dirname(exe)
orig = open(exe, 'rb').read()
lic = open(os.path.join(bindir, 'blinknote.lic'), 'rb').read()
tmp = tempfile.mkdtemp()
runs = 0
WORDS = ['hello', 'kestrel', 'a', 'OFFBY1 rules', 'x' * 40]


def run(data, licence, word):
    global runs
    runs += 1
    p = os.path.join(tmp, 'a.exe')
    open(p, 'wb').write(data)
    lp = os.path.join(tmp, 'blinknote.lic')
    if licence is None:
        if os.path.exists(lp): os.remove(lp)
    else:
        open(lp, 'wb').write(licence)
    out = subprocess.run([p, word], cwd=tmp, capture_output=True, timeout=60).stdout.decode('latin-1')
    st = re.search(r'Status: (.*)\r?\n', out)
    ex = re.search(r'Export code: (\S+)', out)
    return out, st and st.group(1).rstrip('\r'), ex and ex.group(1)


# 1. the model: the licence opens with the public key, and kestrel's hashes turn it into the keys
e, name = g.read_licence(lic)
assert name == 'kestrel'
assert fp.HASHES == g.hashes(g.KESTREL)[:5]
assert [a ^ b for a, b in zip(e, g.hashes(g.KESTREL))] == g.KEYS
assert e[5] ^ fp.LATE_BUILD ^ fp.rol(fp.CPU, 13) == g.KEYS[5]
assert open(os.path.join(bindir, 'kestrel_box.txt')).read().count('KESTREL-PC') == 1

# 2. this box is not kestrel's: no error, just garbage
out, st, ex = run(orig, lic, 'hello')
assert 'Licensed to: kestrel' in out and st != g.STATUS.decode() and ex != g.export('hello'), out
assert 'nvalid' not in out

# 3. no licence, damaged licence
assert 'No valid licence' in run(orig, None, 'hello')[0]
bad = bytearray(lic); bad[77] ^= 1
assert 'No valid licence' in run(orig, bytes(bad), 'hello')[0]

# 4. a genuine licence for THIS box (made with the vendor key, as Blinksoft would): everything is right
dump = subprocess.run([os.path.join(bindir, 'fpdump64.exe')], capture_output=True).stdout.decode('latin-1')
f = lambda pat: re.search(pat, dump).group(1)
box = {'vendor': f(r'cpu vendor\s+(\S+)').encode(), 'cpu': int(f(r'cpu signature\s+(\w+)'), 16), 'volume': int(f(r'volume serial\s+(\w+)'), 16),
       'computer': f(r'computer name\s+(\S+)').encode(), 'build': int(f(r'windows build\s+(\d+)')), 'major': int(f(r'version (\d+)')),
       'minor': int(f(r'version \d+\.(\d+)')), 'processors': int(f(r'processors\s+(\d+)'))}
assert int(f(r'peb build\s+(\d+)')) == box['build'] & 0xFFFF
mine = g.licence('patchwork', g.hashes(box))
for w in WORDS:
    out, st, ex = run(orig, mine, w)
    assert 'Licensed to: patchwork' in out and st == g.STATUS.decode() and ex == g.export(w), (w, out)

# 5. the crack: kestrel's licence works here
full = cr.crack(orig)
for w in WORDS:
    out, st, ex = run(full, lic, w)
    assert st == g.STATUS.decode() and ex == g.export(w), (w, out)

# 6. every subset of the six patches (resealed): text and export code are right only with all six
for n in range(6):
    for sub in itertools.combinations(range(6), n):
        out, st, ex = run(cr.crack(orig, sub), lic, 'hello')
        assert (ex == g.export('hello')) == ({0, 2, 3, 4, 5} <= set(sub)), sub   # the export maths uses every key but the text key
        assert (st == g.STATUS.decode()) == (1 in sub), sub        # the status text hangs on the volume key alone
# the five collectors without the late read: text right, export code wrong
out, st, ex = run(cr.crack(orig, range(5)), lic, 'hello')
assert st == g.STATUS.decode() and ex != g.export('hello')
late_only = ex

# 7. all six patches but the guards not resealed: garbage again
out, st, ex = run(cr.crack(orig, seal=False), lic, 'hello')
assert ex != g.export('hello'), out

# 8. all six patches, guards stubbed (31 C0 C3) instead of resealed: works
stub = bytearray(cr.crack(orig, seal=False))
for va in (0x140001000, 0x1400010E0, 0x1400011C0, 0x1400012A0):
    stub[cr.off(va):cr.off(va) + 3] = b'\x31\xC0\xC3'
out, st, ex = run(bytes(stub), lic, 'hello')
assert st == g.STATUS.decode() and ex == g.export('hello'), out

# 9. the lesson's way to open the licence, with the modulus from the earlier mission
from rsalic64_vendor import N as VN
import rsa_keys
block = pow(int.from_bytes(lic, 'big'), 65537, VN).to_bytes(128, 'big')
assert block[:3] == b'\x00\x01\xff' and b'BN5\0' in block and block.endswith(b'kestrel')
assert ['%08X' % x for x in e] == ['13B08048', '8E20D11F', '0CF2CD0D', '1DB0E24D', '826416F5', '49266C0E']

# 10. the keygen route: crew key in, guards resealed, a licence signed by the crew for THIS box
kg = bytearray(orig)
at = kg.find(rsa_keys.VENDOR[0].to_bytes(128, 'little'))
kg[at:at + 128] = rsa_keys.CREW[0].to_bytes(128, 'little')
kg = cr.reseal(kg)
keys = [a ^ b for a, b in zip(e, fp.HASHES + [fp.LATE_BUILD ^ fp.rol(fp.CPU, 13)])]
assert keys == g.KEYS
crewlic = g.licence('you', g.hashes(box), rsa_keys.CREW)
out, st, ex = run(kg, crewlic, 'hello')
assert 'Licensed to: you' in out and st == g.STATUS.decode() and ex == g.export('hello'), out
assert 'No valid licence' in run(kg, lic, 'hello')[0]            # Blinksoft's own licence no longer opens

shutil.rmtree(tmp, ignore_errors=True)
print('all good: %d runs of the real program' % runs)
print('export hello =', g.export('hello'), ' kestrel =', g.export('kestrel'), ' five-patch hello =', late_only)
