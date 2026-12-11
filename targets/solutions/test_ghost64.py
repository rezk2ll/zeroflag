# Proof for the mission "No imports, no strings":
#   python test_ghost64.py ../bin/ghost64.exe
import os, subprocess, sys, zlib
HERE = os.path.dirname(os.path.abspath(__file__))
import pefile
sys.path.insert(0, os.path.join(HERE, '..'))
import ghost_gen as g

exe = os.path.abspath(sys.argv[1])
runs = 0


def run(*args):
    global runs
    runs += 1
    p = subprocess.run([exe, *args], capture_output=True, timeout=60)
    return p.returncode, p.stdout.decode('latin-1').replace('\r', '').strip().split('\n')[-1]


# 1. the keygen, on the real program. The name is upper-cased before it is hashed.
for n in ['kestrel', 'KESTREL', 'KeStReL', 'offby1', 'mov_eax', 'patchwork', 'x', 'Z' * 32, 'under_score-1']:
    s = g.serial(n)
    assert g.crc32(n.upper().encode()) == zlib.crc32(n.upper().encode())
    assert run(n, s) == (0, 'Registered to %s. Thank you.' % n.upper()), (n, s, run(n, s))
    assert run(n, s.lower())[0] == 0
    a, b = s.split('-')
    for bad in ('%08X-%s' % (int(a, 16) ^ 1, b), '%s-%08X' % (a, int(b, 16) ^ 4), b + '-' + a, a + '+' + b, a + '-' + b[:7] + 'G'):
        assert run(n, bad)[0] in (1, 2), (n, bad)
    assert run(n, '%08X-%s' % (int(a, 16) ^ 1, b)) == (1, 'Wrong serial.')
assert g.serial('kestrel') == g.serial('KESTREL') == '4965C104-33E8CEDD'
assert run()[0] == 2 and run('kestrel')[0] == 2 and run('kestrel', g.serial('kestrel'), 'extra')[0] == 2 and run('Z' * 33, g.serial('Z' * 33))[0] == 2

# 2. the file: no import directory, none of the names or messages readable
pe = pefile.PE(exe)
f = open(exe, 'rb').read()
assert not hasattr(pe, 'DIRECTORY_ENTRY_IMPORT') and pe.OPTIONAL_HEADER.DATA_DIRECTORY[1].Size == 0
for word in g.APIS + ['ntdll', 'Wrong', 'Registered', 'usage', 'Blink'] + ['n\0t\0d\0l\0l']:
    assert word.encode('latin-1') not in f and word.lower().encode('latin-1') not in f, word
assert f.count(b'\x0f\x05') == 1                       # one syscall instruction in the whole file
at = lambda va, n: pe.get_data(va - 0x140000000, n)
assert at(0x140001000 + f[0x400:].index(b'\x0f\x05'), 2) == b'\x0f\x05'

# 3. the hashes in the file resolve to exactly the five names, against this machine's ntdll
ntdll = pefile.PE(os.path.join(os.environ['WINDIR'], 'System32', 'ntdll.dll'), fast_load=True)
ntdll.parse_data_directories([pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_EXPORT']])
names = [e.name.decode() for e in ntdll.DIRECTORY_ENTRY_EXPORT.symbols if e.name]
table = {}
for n in names:
    table.setdefault(g.api_hash(n), []).append(n)
for api in g.APIS:
    assert table[g.api_hash(api)] == [api], api         # no collision in %d names
    assert g.api_hash(api).to_bytes(4, 'little') in f
assert g.module_hash('ntdll.dll').to_bytes(4, 'little') in f and g.module_hash('NTDLL.DLL') == g.module_hash('ntdll.dll')
# 4. the neighbour rule the program falls back on: on this ntdll the stubs are 20h apart, numbers one apart
img = ntdll.get_memory_mapped_image()
rva = {e.name.decode(): e.address for e in ntdll.DIRECTORY_ENTRY_EXPORT.symbols if e.name}
for api in g.APIS[:3]:
    r = rva[api]
    assert img[r:r + 4] == bytes.fromhex('4C8BD1B8')
    nr = int.from_bytes(img[r + 4:r + 8], 'little')
    for i in range(1, 8):
        assert img[r + 0x20 * i:r + 0x20 * i + 4] == bytes.fromhex('4C8BD1B8') and int.from_bytes(img[r + 0x20 * i + 4:r + 0x20 * i + 8], 'little') == nr + i, (api, i)
print('all good: %d runs of the real program, %d ntdll export names hashed' % (runs, len(names)))
print('syscall instruction at %X' % (0x140001000 + f[0x400:].index(b'\x0f\x05')))
