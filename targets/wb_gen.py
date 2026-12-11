# Makes the tables of wbaes64 (mission "The key is in the tables") and writes src/wbaes64_tables.h.
#   python wb_gen.py
# Also a plain AES-128 in Python, used as the reference in the proof.
#
# The white box. Every byte that moves between two tables is encoded with one secret bijection F.
#   T[r][p][x]  rounds 0..8: the four bytes that state byte p gives to its column after
#               AddRoundKey, SubBytes, ShiftRows and MixColumns, each F-encoded. Round 0 takes plain input.
#   XT[a][b]    F(F^-1(a) ^ F^-1(b)): xor of two encoded bytes
#   TL[p][x]    last round: S(F^-1(x) ^ k9[p]) ^ k10[...], the plain ciphertext byte
# The round keys are inside T and TL, mixed with the S-box and hidden behind F. They are nowhere as bytes.
import hashlib, os, random

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = hashlib.sha256(b'blinksoft-vault-master').digest()[:16]
SECRET = b'OFFBY1 owns you!'                      # the 16 bytes the mission's vault block decrypts to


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
    inv = [0] * 256
    for a in range(1, 256):
        for b in range(1, 256):
            if gmul(a, b) == 1:
                inv[a] = b
                break
    box = []
    for a in range(256):
        x = inv[a]
        y = x
        for s in range(1, 5):
            y ^= ((x << s) | (x >> (8 - s))) & 0xFF
        box.append(y ^ 0x63)
    return box


SBOX = make_sbox()
INV_SBOX = [SBOX.index(i) for i in range(256)]
MIX = [[2, 3, 1, 1], [1, 2, 3, 1], [1, 1, 2, 3], [3, 1, 1, 2]]      # MIX[row out][row in]


def expand(key):
    """the eleven round keys of AES-128, 16 bytes each"""
    w = [list(key[i:i + 4]) for i in range(0, 16, 4)]
    rcon = 1
    for i in range(4, 44):
        t = list(w[i - 1])
        if i % 4 == 0:
            t = [SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]
            rcon = xtime(rcon)
        w.append([a ^ b for a, b in zip(w[i - 4], t)])
    return [bytes(sum(w[4 * r:4 * r + 4], [])) for r in range(11)]


def unexpand(k10):
    """the master key from the last round key: the key schedule run backwards"""
    w = [None] * 40 + [list(k10[i:i + 4]) for i in range(0, 16, 4)]
    rcons = [1]
    for _ in range(9):
        rcons.append(xtime(rcons[-1]))
    for i in range(43, 3, -1):
        t = list(w[i - 1])
        if i % 4 == 0:
            t = [SBOX[t[1]] ^ rcons[i // 4 - 1], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]]
        w[i - 4] = [a ^ b for a, b in zip(w[i], t)]
    return bytes(sum(w[0:4], []))


def src(p_out):
    """ShiftRows: which input byte lands at output position p_out (bytes are numbered row + 4 * column)"""
    r, c = p_out % 4, p_out // 4
    return r + 4 * ((c + r) % 4)


def encrypt(block, key=KEY):
    rk = expand(key)
    s = [a ^ b for a, b in zip(block, rk[0])]
    for r in range(1, 11):
        s = [SBOX[s[src(p)]] for p in range(16)]
        if r < 10:
            s = [gmul(MIX[p % 4][0], s[p - p % 4]) ^ gmul(MIX[p % 4][1], s[p - p % 4 + 1]) ^ gmul(MIX[p % 4][2], s[p - p % 4 + 2]) ^ gmul(MIX[p % 4][3], s[p - p % 4 + 3]) for p in range(16)]
        s = [a ^ b for a, b in zip(s, rk[r])]
    return bytes(s)


def decrypt(block, key=KEY):
    rk = expand(key)
    s = [a ^ b for a, b in zip(block, rk[10])]
    for r in range(9, -1, -1):
        t = [0] * 16
        for p in range(16):
            t[src(p)] = INV_SBOX[s[p]]
        s = [a ^ b for a, b in zip(t, rk[r])]
        if r:
            inv = [[14, 11, 13, 9], [9, 14, 11, 13], [13, 9, 14, 11], [11, 13, 9, 14]]
            s = [gmul(inv[p % 4][0], s[p - p % 4]) ^ gmul(inv[p % 4][1], s[p - p % 4 + 1]) ^ gmul(inv[p % 4][2], s[p - p % 4 + 2]) ^ gmul(inv[p % 4][3], s[p - p % 4 + 3]) for p in range(16)]
    return bytes(s)


def tables(key=KEY, seed='blinksoft-whitebox'):
    rnd = random.Random(seed)
    F = list(range(256))
    rnd.shuffle(F)
    Finv = [F.index(i) for i in range(256)]
    rk = expand(key)
    T = bytearray()
    for r in range(9):
        for p in range(16):                      # p: position of the byte BEFORE ShiftRows
            for x in range(256):
                v = SBOX[(x if r == 0 else Finv[x]) ^ rk[r][p]]
                T += bytes(F[gmul(MIX[row][p % 4], v)] for row in range(4))
    XT = bytes(F[Finv[a] ^ Finv[b]] for a in range(256) for b in range(256))
    TL = bytearray()
    for q in range(16):                          # q: position in the ciphertext
        p = src(q)
        TL += bytes(SBOX[Finv[x] ^ rk[9][p]] ^ rk[10][q] for x in range(256))
    return bytes(T), XT, bytes(TL)


def carray(name, dims, data):
    rows = [', '.join('0x%02X' % b for b in data[i:i + 16]) for i in range(0, len(data), 16)]
    return 'static const unsigned char %s%s = {\n    %s,\n};\n' % (name, dims, ',\n    '.join(rows))


if __name__ == '__main__':
    assert encrypt(bytes.fromhex('00112233445566778899aabbccddeeff'), bytes(range(16))).hex() == '69c4e0d86a7b0430d8cdb78070b4c55a'   # FIPS-197, appendix C.1
    assert unexpand(expand(KEY)[10]) == KEY and decrypt(encrypt(SECRET)) == SECRET
    T, XT, TL = tables()
    with open(os.path.join(HERE, 'src', 'wbaes64_tables.h'), 'w', newline='\n') as f:
        f.write('/* written by wb_gen.py: AES-128 with one fixed key, dissolved into lookup tables */\n')
        f.write(carray('WB_T', '[9][16][256][4]', T))
        f.write(carray('WB_XT', '[256][256]', XT))
        f.write(carray('WB_TL', '[16][256]', TL))
    print('vault block', encrypt(SECRET).hex().upper())
