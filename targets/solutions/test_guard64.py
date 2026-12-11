# Proves the mission "Guards guarding guards" against the real program. Run from the targets folder:
#   python solutions/test_guard64.py bin/guard64.exe
import itertools, os, shutil, struct, subprocess, sys, tempfile
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
sys.path.insert(0, os.path.dirname(here))
import pefile
import rsa_keys as keys
import guard64_crack as crack
import guard64_reseal as reseal
import rsalic64_sign as signer
import seal_guard64 as sealer

exe = os.path.abspath(sys.argv[1])
orig = open(exe, 'rb').read()
tmp = tempfile.mkdtemp()
count = [0]


def runs(data, name, lic):
    count[0] += 1
    p = os.path.join(tmp, 'g%d.exe' % count[0])
    open(p, 'wb').write(data)
    os.chmod(p, 0o755)
    ok = subprocess.run([p, name, lic], capture_output=True, creationflags=0x08000000, timeout=60).returncode == 0
    os.remove(p)
    return ok


vendor = lambda n: keys.sign(n, keys.VENDOR)
crew = signer.licence
NAMES = ['kestrel', 'patchwork', 'abc']

# 1. the layout the lesson quotes
pe = pefile.PE(data=orig)
_, _, regions, table, fns = sealer.layout(exe)
va = lambda rva: 0x140000000 + rva
assert [va(g[0]) for g in fns['guards']] == crack.GUARDS == [0x140001000, 0x1400010E0, 0x1400011C0, 0x1400012A0]
assert va(fns['check'][0]) == 0x140001820 and va(fns['modexp'][0]) == 0x140001730 and va(fns['mulmod'][0]) == 0x140001380
assert table == reseal.TABLE == 0x12400 and va(pe.get_rva_from_offset(table)) == 0x140015000
assert [(va(r), l) for r, l in regions] == [(0x14000F000, 0x80), (0x1400012A0, 0x768), (0x140001000, 0x1C0), (0x1400011C0, 0xE0)]
assert [struct.unpack_from('<I', orig, table + 12 * k + 8)[0] for k in range(4)] == [0xD09AD39A, 0xC78B637B, 0x8E8F298C, 0x426A6728]
assert all(reseal.offset(r) == pe.get_offset_from_rva(r) for r, _ in regions)
assert reseal.reseal(orig) == orig, 'the reseal script computes what the build sealed'
assert reseal.PARAMS == sealer.GUARDS
# the call sites
for site, target in ((0x14000190A, 0x140001000), (0x1400019A7, 0x1400011C0), (0x1400019CF, 0x1400012A0), (0x140001A2D, 0x1400010E0)):
    b = pe.get_data(site - 0x140000000, 5)
    assert b[0] == 0xE8 and site + 5 + struct.unpack('<i', b[1:])[0] == target, hex(site)

# 2. the untouched program
for n in NAMES:
    assert runs(orig, n, vendor(n)) and not runs(orig, n, crew(n))

# 3. a software breakpoint is a changed byte: CC anywhere in guarded code kills a genuine licence
for spot in (0x1400019E7, 0x140001820, 0x1400013A0, 0x140001000, 0x1400011C0, 0x1400012A0, 0x1400010E0):
    d = bytearray(orig)
    d[spot - 0x140001000 + 0x400] = 0xCC if spot == 0x1400019E7 else d[spot - 0x140001000 + 0x400] ^ 1
    if spot == 0x1400019E7:
        continue        # a CC on the memcmp call would trap without a debugger; x64dbg shows this one (see the lesson)
    assert not runs(bytes(d), 'kestrel', vendor('kestrel')), hex(spot)
# main is outside every region: one changed padding byte after main's code does nothing
# 4. the key swap alone is caught
swapped = crack.crack(orig, guards=[])
assert not runs(swapped, 'kestrel', crew('kestrel')) and not runs(swapped, 'kestrel', vendor('kestrel'))

# 5. the web: every subset of stubbed guards. Only all four work.
G = crack.GUARDS
for r in range(5):
    for subset in itertools.combinations(range(4), r):
        ok = runs(crack.crack(orig, guards=[G[i] for i in subset]), 'kestrel', crew('kestrel'))
        assert ok == (len(subset) == 4), subset
# the chain the lesson walks: guard1, then guard3, then guard4, then guard2
chain = [0, 2, 3, 1]
for i in range(1, 4):
    assert not runs(crack.crack(orig, guards=[G[k] for k in chain[:i]]), 'abc', crew('abc'))
full = crack.crack(orig)
for n in NAMES:
    assert runs(full, n, crew(n)) and not runs(full, n, vendor(n))
    assert not runs(full, n, crew(n)[:-1] + ('0' if crew(n)[-1] != '0' else '1'))
assert sum(a != b for a, b in zip(full, orig)) <= 128 + 12

# 6. the other way: guards alive, table resealed
again = reseal.crack(orig)
for n in NAMES:
    assert runs(again, n, crew(n)) and not runs(again, n, vendor(n))
changed = [k for k in range(4) if again[table + 12 * k:table + 12 * k + 12] != orig[table + 12 * k:table + 12 * k + 12]]
assert changed == [0], 'only the key guard needs a new number when only the key changed'
assert struct.unpack_from('<I', again, table + 8)[0] == sealer.checksum(keys.CREW[0].to_bytes(128, 'little'), *sealer.GUARDS[0])

# 7. stubs plus reseal mixed: stub guard1 and reseal the rest also works (guard3 gets a new number)
mixed = reseal.reseal(crack.crack(orig, guards=[G[0]]))
assert runs(mixed, 'abc', crew('abc'))
shutil.rmtree(tmp, ignore_errors=True)
print('all good: %d runs of the real program' % count[0])
