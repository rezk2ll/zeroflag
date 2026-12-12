# Everything glasshouse64 (mission "Operation Glasshouse") needs besides its C source:
#   python glass_gen.py      writes src/glasshouse64_code.h, bin/glasshouse.lic and bin/press_box.txt
# Also the model of the game and its protection in Python: boards, solver, licence, vault phrase.
#
# The protection is the one of anchor64 (keys = licence numbers XOR hashes of the machine, used and never compared,
# guards mixed into them, one key built late), around a game, with triggers, and packed afterwards (build.sh).
import os, random, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rsa_keys
from anchor_gen import M, rol, mix, stream, xor, vm, assemble, carray

HERE = os.path.dirname(os.path.abspath(__file__))
KEYS = [0x61A55E5D, 0x0BADC0DE, 0x7E57AB1E, 0x5CA1AB1E, 0xD15EA5ED, 0xFEEDC0DE]      # k[0..5]: only the vendor knows them
SEEDS = [0x811C9DC5, 0x1F3D5B79, 0x9747B28C, 0x2545F491, 0x5BD1E995]                # one per fingerprint source (as anchor64)
STATUS = b'Press licence verified. All five rooms open.'
CODE_LEN = 128
ROOM1 = 0x0023880                                                                    # a plus sign: one move at c3
# the machine the press licence was made for
PRESS = {'vendor': b'AuthenticAMD', 'cpu': 0x00A20F12, 'volume': 0x3E7A10C4, 'computer': b'PRESS-RIG-02',
         'build': 22631, 'major': 10, 'minor': 0, 'processors': 16}

PROGRAM = '''
    pushin 1
    pushin 0
    pushi 0x9E3779B1
    mul
    xor
    store 0             ; r0 = k[2] ^ room * 9E3779B1
    pushi 6
    store 1             ; r1 = 6 rounds
loop:
    load 0
    rol 7
    pushin 2
    add                 ; + k[3]
    pushi 0x01000193
    mul
    load 1
    xor
    store 0
    load 1
    pushi 1
    sub
    dup
    store 1
    jnz loop
    load 0
    dup
    rol 13
    xor
    halt
'''


def hashes(box):
    """the five fingerprint hashes and the late value, as the program computes them"""
    return [mix(SEEDS[0], box['vendor'] + struct.pack('<I', box['cpu'])),
            mix(SEEDS[1], struct.pack('<I', box['volume'])),
            mix(SEEDS[2], box['computer']),
            mix(SEEDS[3], struct.pack('<III', box['build'], box['major'], box['minor'])),
            mix(SEEDS[4], struct.pack('<II', box['processors'], box['build'] & 0xFFFF)),
            ((box['build'] * 0x9E3779B1) & M) ^ rol(box['cpu'], 13)]


def board(room, keys=KEYS):
    """the 25 lights a room starts with: bit row*5+col"""
    if room == 1:
        return ROOM1
    code = xor(xor(assemble(PROGRAM), stream(KEYS[0], CODE_LEN)), stream(keys[0], CODE_LEN))
    return vm(code, bytes(room), keys[2], keys[3]) & 0x1FFFFFF


def press(b, pos):
    r, c = divmod(pos, 5)
    for rr, cc in ((r, c), (r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
        if 0 <= rr < 5 and 0 <= cc < 5:
            b ^= 1 << (rr * 5 + cc)
    return b


def solve(b):
    """the shortest list of presses that switches every light off, or None. Lights Out is linear over GF(2)"""
    rows = [press(0, p) for p in range(25)]                  # column p of the matrix: what press p flips
    mat = [[(rows[p] >> i) & 1 for p in range(25)] + [(b >> i) & 1] for i in range(25)]
    piv, r = [], 0
    for c in range(25):
        p = next((i for i in range(r, 25) if mat[i][c]), None)
        if p is None: continue
        mat[r], mat[p] = mat[p], mat[r]
        for i in range(25):
            if i != r and mat[i][c]: mat[i] = [x ^ y for x, y in zip(mat[i], mat[r])]
        piv.append(c); r += 1
    if any(mat[i][25] for i in range(r, 25)): return None
    free = [c for c in range(25) if c not in piv]
    best = None
    for mask in range(1 << len(free)):
        x = [0] * 25
        for n, c in enumerate(free): x[c] = (mask >> n) & 1
        for i, c in enumerate(piv): x[c] = mat[i][25] ^ (sum(mat[i][f] & x[f] for f in free) & 1)
        if best is None or sum(x) < sum(best): best = x
    return [p for p in range(25) if best[p]]


def triggers(keys=KEYS):
    """18 small tests on the keys, spread over three functions; (site, when, i, rot, j, want, damage)"""
    rnd = random.Random(0x6C455)
    out = []
    for n in range(18):
        site = ('toggle', 'enter', 'vault')[n % 3]
        i, j = rnd.sample(range(5), 2); rot = rnd.randint(1, 31)
        want = (rol(keys[i], rot) ^ keys[j]) & 0xFF
        when = {'toggle': 'g_room >= %d && g_moves %% %d == %d' % (rnd.randint(3, 5), rnd.choice((3, 5, 7)), rnd.randint(0, 2)),
                'enter': 'room >= %d' % rnd.randint(3, 5), 'vault': '1'}[site]
        out.append((site, when, i, rot, j, want, rnd.getrandbits(32) | 1))
    return out


def phrase(keys=KEYS):
    """the vault phrase after room 5 when every key is right and no trigger fired"""
    acc = 0x6A09E667
    for room in range(1, 6):
        acc = ((rol(acc, 7) ^ board(room, keys)) * 0x01000193) & M
    a = (((keys[4] ^ rol(keys[5], 7)) * 0x85EBCA6B) & M) ^ acc
    b = ((rol(a, 9) + keys[5]) * 0xC2B2AE35) & M
    b ^= b >> 13
    return '%08X-%08X' % (a, b)


def status(keys=KEYS):
    return xor(xor(STATUS, stream(KEYS[1], len(STATUS))), stream(keys[1], len(STATUS)))


def licence(name, h, key=rsa_keys.VENDOR):
    payload = b'GH1\0' + struct.pack('<6I', *[k ^ x for k, x in zip(KEYS, h)]) + name.encode('latin-1')
    block = b'\x00\x01' + b'\xff' * (125 - len(payload)) + b'\x00' + payload
    return pow(int.from_bytes(block, 'big'), key[1], key[0]).to_bytes(128, 'big')


def read_licence(data, n=rsa_keys.VENDOR[0]):
    block = pow(int.from_bytes(data, 'big'), rsa_keys.E, n).to_bytes(128, 'big')
    assert block[:2] == b'\x00\x01'
    i = block.index(0, 2)
    assert block[i + 1:i + 5] == b'GH1\0'
    return list(struct.unpack_from('<6I', block, i + 5)), block[i + 29:].decode('latin-1')


def moves_text(rooms=(1, 2, 3, 4, 5), keys=KEYS):
    """a moves file that plays the given rooms to the end"""
    return '\n'.join(' '.join('abcde'[p % 5] + '12345'[p // 5] for p in solve(board(r, keys))) for r in rooms) + '\n'


BOX_TEXT = '''fpdump 1.0 / OFFBY1
box of: press rig 02

cpu vendor      {vendor}
cpu signature   {cpu:08X}        (cpuid leaf 1, EAX)
volume serial   {volume:08X}        (drive C:)
computer name   {computer}
windows build   {build}           (hex {build:X})
windows version {major}.{minor}
processors      {processors}
'''

for _ in range(4096):                                    # pick k[3] so that rooms 2..5 can be solved
    if all(solve(board(r)) is not None for r in range(2, 6)): break
    KEYS[3] = (KEYS[3] + 0x10001) & M
else: raise SystemExit('no solvable set')

if __name__ == '__main__':
    with open(os.path.join(HERE, 'src', 'glasshouse64_code.h'), 'w', newline='\n') as f:
        f.write('/* written by glass_gen.py: bytecode and status text (both encrypted with keys only a licence holds), room 1, the triggers */\n')
        f.write(carray('vm_code', xor(assemble(PROGRAM), stream(KEYS[0], CODE_LEN))))
        f.write(carray('status_enc', xor(STATUS, stream(KEYS[1], len(STATUS)))))
        f.write('#define ROOM1 0x%07Xu\n' % ROOM1)
        for site in ('toggle', 'enter', 'vault'):
            f.write('#define TRIGGERS_%s \\\n' % site.upper())
            for s, when, i, rot, j, want, damage in triggers():
                if s == site:
                    f.write('    if ((%s) && ((rol(g_k[%d], %d) ^ g_k[%d]) & 0xFF) != 0x%02X) HIT(0x%08Xu); \\\n' % (when, i, rot, j, want, damage))
            f.write('\n')
    os.makedirs(os.path.join(HERE, 'bin'), exist_ok=True)
    open(os.path.join(HERE, 'bin', 'glasshouse.lic'), 'wb').write(licence('press copy 0114', hashes(PRESS)))
    box = dict(PRESS, vendor=PRESS['vendor'].decode(), computer=PRESS['computer'].decode())
    open(os.path.join(HERE, 'bin', 'press_box.txt'), 'w', newline='\r\n').write(BOX_TEXT.format(**box))
    print('k3 %08X' % KEYS[3], 'hashes', ' '.join('%08X' % x for x in hashes(PRESS)))
    for r in range(1, 6): print('room', r, '%07X' % board(r), len(solve(board(r))), 'presses')
    print('phrase', phrase())
