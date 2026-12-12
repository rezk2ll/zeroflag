# Fills in the guard table of glasshouse64.exe after linking.
#   python seal_glass64.py bin/glasshouse64.exe
# Function bounds come from the exception table (.pdata); each guard is found by its seed constant.
# Regions:  guard1 -> the modulus          guard2 -> guard4 and all code up to the end of open_licence
#           guard3 -> guard1 and guard2    guard4 -> guard3
import os, struct, sys
import pefile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rsa_keys

GUARDS = [(0x6A09E667, 5, 0x9E37), (0xBB67AE85, 7, 0x7F4A), (0x3C6EF372, 3, 0x1B87), (0xA54FF53A, 11, 0x85EB)]


def checksum(data, seed, rot, add):
    s = seed
    for b in data:
        s = (((s << rot) | (s >> (32 - rot))) & 0xFFFFFFFF) ^ b
        s = (s + add) & 0xFFFFFFFF
    return s


def layout(path):
    data = bytearray(open(path, 'rb').read())
    pe = pefile.PE(data=bytes(data))                 # from memory, so the file stays writable
    fns = sorted((e.struct.BeginAddress, e.struct.EndAddress) for e in pe.DIRECTORY_ENTRY_EXCEPTION)

    def fn_with(const):
        raw = struct.pack('<I', const)
        hits = [pe.get_rva_from_offset(i) for i in range(len(data)) if data[i:i + 4] == raw]
        found = {(a, b) for h in hits for a, b in fns if a <= h < b}
        assert len(found) == 1, hex(const)
        return found.pop()

    g = [fn_with(c[0]) for c in GUARDS]
    check = fn_with(0x10001)                         # open_licence: the exponent is loaded there
    i = fns.index(g[3])
    mulmod, modexp = fns[i + 1], fns[i + 2]
    order = [g[0], g[1], g[2], g[3], mulmod, modexp, check]
    assert order == sorted(order) and fns.index(check) == i + 13, 'functions are not in source order'
    n_off = data.find(rsa_keys.VENDOR[0].to_bytes(128, 'little'))
    regions = [(pe.get_rva_from_offset(n_off), 128), (g[3][0], check[1] - g[3][0]), (g[0][0], g[2][0] - g[0][0]), (g[2][0], g[3][0] - g[2][0])]
    table = data.find(struct.pack('<I', 0x5EA10001))
    if table < 0:                                    # already sealed: the table is where the first region is written
        table = data.find(struct.pack('<II', *regions[0]))
    assert table > 0
    return pe, data, regions, table, {'guards': g, 'mulmod': mulmod, 'modexp': modexp, 'check': check}


def seal(path):
    pe, data, regions, table, names = layout(path)
    out = []
    for k, (rva, length) in enumerate(regions):
        off = pe.get_offset_from_rva(rva)
        expect = checksum(data[off:off + length], *GUARDS[k])
        data[table + 12 * k:table + 12 * k + 12] = struct.pack('<III', rva, length, expect)
        out.append((rva, length, expect))
    open(path, 'wb').write(data)
    return out, table, names, pe


if __name__ == '__main__':
    out, table, names, pe = seal(sys.argv[1])
    print('table at file offset %X, va %X' % (table, 0x140000000 + pe.get_rva_from_offset(table)))
    for k, (rva, length, expect) in enumerate(out):
        print('guard%d  fn %X  region %X len %X  expect %08X' % (k + 1, 0x140000000 + names['guards'][k][0], 0x140000000 + rva, length, expect))
    i = sorted(e.struct.BeginAddress for e in pe.DIRECTORY_ENTRY_EXCEPTION).index(names['guards'][3][0])
    fns = sorted((e.struct.BeginAddress, e.struct.EndAddress) for e in pe.DIRECTORY_ENTRY_EXCEPTION)
    for k, n in enumerate(('mulmod', 'modexp', 'fp_cpu', 'fp_vol', 'fp_name', 'fp_kusd', 'fp_peb', 'vm_run', 'room_board', 'enter_room', 'toggle', 'vault', 'open_licence', 'main')):
        print('%s %X..%X' % (n, 0x140000000 + fns[i + 1 + k][0], 0x140000000 + fns[i + 1 + k][1]))
