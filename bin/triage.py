# usage: python triage.py FILE
# First look at an unknown Windows program, without running it and without any library.
import hashlib, math, re, struct, sys

data = open(sys.argv[1], 'rb').read()
u16 = lambda o: struct.unpack_from('<H', data, o)[0]
u32 = lambda o: struct.unpack_from('<I', data, o)[0]

def entropy(chunk):
    """bits per byte: 0 = one value repeated, 8 = no pattern at all (compressed or well encrypted)"""
    if not chunk: return 0.0
    counts = [0] * 256
    for byte in chunk: counts[byte] += 1
    return abs(-sum(c / len(chunk) * math.log2(c / len(chunk)) for c in counts if c))

print('sha256   ', hashlib.sha256(data).hexdigest())
print('size     ', len(data))
pe = u32(0x3C); opt = pe + 24; count = u16(pe + 6); table = opt + u16(pe + 20)
print('machine  ', {0x8664: 'x64', 0x14C: 'x86'}.get(u16(pe + 4), hex(u16(pe + 4))))
print('subsystem', {2: 'windows (no console)', 3: 'console'}.get(u16(opt + 68), u16(opt + 68)))
entry = u32(opt + 16)
print('sections  name      size  entropy  flags')
for i in range(count):
    h = table + 40 * i
    name = data[h:h + 8].rstrip(b'\0').decode('latin-1')
    vsize, rva, rawsize, raw = struct.unpack_from('<IIII', data, h + 8)
    flags = u32(h + 36)
    marks = ''.join(letter for bit, letter in ((0x20000000, 'X'), (0x40000000, 'R'), (0x80000000, 'W')) if flags & bit)
    here = '   <- entry point' if rva <= entry < rva + max(vsize, rawsize) else ''
    print('          %-8s %5X  %.2f     %s%s' % (name, rawsize, entropy(data[raw:raw + rawsize]), marks, here))
import_rva, import_size = u32(opt + 112 + 8), u32(opt + 112 + 12)
print('imports  ', 'none: the import directory is empty' if not import_rva else 'directory at RVA %X' % import_rva)
texts = re.findall(rb'[\x20-\x7e]{6,}', data)
print('strings  ', len(texts), 'of 6 or more characters')
for word in (b'http', b'.dll', b'pack', b'debug', b'cmd', b'Software\\'):
    hits = [t.decode() for t in texts if word.lower() in t.lower()]
    if hits: print('   with %-10s %s' % (word.decode(), ' | '.join(hits[:4])[:110]))
