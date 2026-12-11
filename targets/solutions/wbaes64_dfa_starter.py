# Mission "The key is in the tables": gets the AES key out of wbaes64.exe with faults.
#   python wbaes64_dfa.py wbaes64.exe
# Step 1 breaks the tables of round 8 in a copy of the program, one state byte at a time, and collects wrong outputs.
# Step 2 solves the last round key from the differences. Step 3 runs the key schedule backwards.
import itertools, os, random, shutil, subprocess, sys, tempfile

T_OFFSET = 0xD400                    # file offset of the round tables: T[round][position][value] = 4 bytes
BLOCK = '00' * 16                    # the block we encrypt again and again
MIX = [[2, 3, 1, 1], [1, 2, 3, 1], [1, 1, 2, 3], [3, 1, 1, 2]]


def xtime(a):
    a <<= 1
    return (a ^ 0x11B) & 0xFF if a & 0x100 else a


def gmul(a, b):
    r = 0
    while b:
        if b & 1:
            r ^= a
        a, b = xtime(a), b >> 1
    return r


def make_sbox():
    inv = [0] + [next(b for b in range(1, 256) if gmul(a, b) == 1) for a in range(1, 256)]
    box = []
    for a in range(256):
        x = y = inv[a]
        for s in range(1, 5):
            y ^= ((x << s) | (x >> (8 - s))) & 0xFF
        box.append(y ^ 0x63)
    return box


SBOX = make_sbox()
INV = [SBOX.index(i) for i in range(256)]


def run(exe, block=BLOCK):
    return bytes.fromhex(subprocess.run([exe, block], capture_output=True, timeout=30).stdout.decode().strip())


def faulty_outputs(path, per_byte=2, seed=7):
    """breaks one output byte of one round-8 table at a time. Returns the good output and a list of (row, bad output)."""
    data = open(path, 'rb').read()
    tmp = tempfile.mkdtemp()
    good = run(os.path.abspath(path))
    rnd, out = random.Random(seed), []
    try:
        for p, row, n in itertools.product(range(16), range(4), range(per_byte)):
            bad = bytearray(data)
            flip = rnd.randrange(1, 256)
            base = T_OFFSET + (7 * 16 + p) * 1024           # round index 7: what it writes is the input of the last full round
            for x in range(256):
                bad[base + 4 * x + row] ^= flip
            exe = os.path.join(tmp, 'f%d_%d_%d.exe' % (p, row, n))
            open(exe, 'wb').write(bad)
            out.append((row, run(exe)))
            os.remove(exe)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return good, out


def candidates(good, bad, row):
    """One fault in a byte of row `row` before the last MixColumns changes four output bytes.
    Returns (positions, set of possible 4-byte pieces of the last round key at those positions), or None if the pattern is wrong."""
    diff = [i for i in range(16) if good[i] != bad[i]]
    if len(diff) != 4:
        return None
    col = (diff[0] // 4 + diff[0] % 4) % 4                  # undo the last ShiftRows: all four came from one column
    pos = [r + 4 * ((col - r) % 4) for r in range(4)]       # pos[r]: where row r of that column ends up in the output
    if sorted(pos) != diff:
        return None
    found = set()
    # TODO. For every possible d (1..255) and every row r of the column:
    #   want = gmul(MIX[r][row], d)
    #   keep the key bytes k with  INV[good[q] ^ k] ^ INV[bad[q] ^ k] == want   (q = pos[r])
    # A d for which all four rows have at least one k gives candidates: every combination of the four lists.
    # Add them to found as tuples (k for row 0, k for row 1, k for row 2, k for row 3).
    raise NotImplementedError
    return tuple(pos), found


def last_round_key(good, faults):
    sets = {}
    for row, bad in faults:
        c = candidates(good, bad, row)
        if c:
            sets[c[0]] = sets[c[0]] & c[1] if c[0] in sets else c[1]
    key = [None] * 16
    for pos, s in sets.items():
        assert len(s) == 1, 'need more faults for positions %s: %d candidates left' % (pos, len(s))
        for q, k in zip(pos, next(iter(s))):
            key[q] = k
    assert None not in key, 'a column got no usable fault'
    return bytes(key)


def master_key(k10):
    """the AES-128 key schedule, backwards"""
    w = [None] * 40 + [list(k10[i:i + 4]) for i in range(0, 16, 4)]
    rcon = [1]
    for _ in range(9):
        rcon.append(xtime(rcon[-1]))
    for i in range(43, 3, -1):
        t = list(w[i - 1])
        if i % 4 == 0:
            t = [SBOX[t[1]] ^ rcon[i // 4 - 1], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]
        w[i - 4] = [a ^ b for a, b in zip(w[i], t)]
    return bytes(sum(w[0:4], []))


if __name__ == '__main__':
    good, faults = faulty_outputs(sys.argv[1])
    usable = sum(1 for row, bad in faults if candidates(good, bad, row))
    print('%d faulty runs, %d with the four-byte pattern' % (len(faults), usable))
    k10 = last_round_key(good, faults)
    print('last round key', k10.hex().upper())
    print('AES key       ', master_key(k10).hex().upper())
