# Proof for the mission "The key is in the tables". Runs the real program.
#   python test_wbaes64.py ../bin/wbaes64.exe
import os, random, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.dirname(HERE))
import wb_gen as g
import wbaes64_dfa as dfa
import wbaes64_poke as pk

exe = os.path.abspath(sys.argv[1])
data = open(exe, 'rb').read()

# 1. the program is AES-128 with the vendor's key, for the standard's own test and for random blocks
assert g.encrypt(bytes.fromhex('00112233445566778899aabbccddeeff'), bytes(range(16))).hex() == '69c4e0d86a7b0430d8cdb78070b4c55a'
rnd = random.Random(1)
for _ in range(20):
    pt = bytes(rnd.randrange(256) for _ in range(16))
    assert dfa.run(exe, pt.hex()) == g.encrypt(pt)
good = dfa.run(exe)
assert good.hex().upper() == 'A2C01D174283DB8E0AD14DC689219BB2'

# 2. nothing to grep for: no key, no round key, no S-box, no inverse S-box
rk = g.expand(g.KEY)
for needle in [g.KEY, bytes(g.SBOX), bytes(g.INV_SBOX), bytes(g.SBOX[:8])] + rk:
    assert data.find(needle) < 0
T, XT, TL = g.tables()
assert (data.find(T), data.find(XT), data.find(TL)) == (0xD400, 0x31400, 0x41400)
assert (len(T), len(XT), len(TL)) == (0x24000, 0x10000, 0x1000)

# 3. what a broken table does, by round: 1 byte, 4 bytes, all 16
count = lambda r, p, row: sum(a != b for a, b in zip(good, pk.poke(exe, r, p, row)))
assert (count(8, 0, 0), count(7, 0, 0), count(6, 0, 0), count(0, 0, 0)) == (1, 4, 16, 16)
bad = pk.poke(exe, 7, 0, 0)
assert bad.hex().upper() == '63C01D174283DBD50AD13CC6894E9BB2' and [i for i in range(16) if good[i] != bad[i]] == [0, 7, 10, 13]
assert [i for i in range(16) if good[i] != pk.poke(exe, 7, 5, 2)[i]] == [2, 5, 8, 15]

# 4. the equation: one fault leaves 256 candidates for four key bytes, a second one leaves one
pos, c1 = dfa.candidates(good, bad, 0)
_, c2 = dfa.candidates(good, pk.poke(exe, 7, 0, 0, 0x33), 0)
assert pos == (0, 13, 10, 7) and len(c1) == 256 and c1 & c2 == {(0x25, 0x84, 0xAE, 0x3B)}
assert tuple(rk[10][q] for q in pos) == (0x25, 0x84, 0xAE, 0x3B)

# 5. the whole attack
good2, faults = dfa.faulty_outputs(exe)
assert all(dfa.candidates(good2, b, row) for row, b in faults) and len(faults) == 128
k10 = dfa.last_round_key(good2, faults)
assert k10 == rk[10] and k10.hex().upper() == '2517E7B43666773BF75DAE032A8437C8'
key = dfa.master_key(k10)
assert key == g.KEY and key.hex().upper() == '0F5FCB1EEDAFA68252C07A4B88D3A31C'
# one fault per (position, row) is enough too
good3, few = dfa.faulty_outputs(exe, per_byte=1)
assert dfa.last_round_key(good3, few) == rk[10]

# 6. the prize: the vault block decrypts with the recovered key
block = bytes.fromhex('F9BA91E956310C724FC89D541A245C48')
assert g.decrypt(block, key) == b'OFFBY1 owns you!' and dfa.run(exe, b'OFFBY1 owns you!'.hex()) == block
print('all good: key recovered from %d faulty runs' % len(faults))
