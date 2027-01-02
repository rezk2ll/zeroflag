# usage: python tumbler_z3.py NAME [--signed-shift]
# Finds the key Tumbler 64 accepts for NAME with the Z3 solver (pip install z3-solver).
# check_key() is written down once, forwards, the way Ghidra shows it. Nobody inverts anything.
import sys
from z3 import BitVec, BitVecVal, RotateLeft, LShR, Solver, sat

ROUND_KEYS = [0x243F6A88, 0x85A308D3, 0x13198A2E, 0x03707344, 0xA4093822, 0x299F31D0]   # the 6 dwords at 14000E000

def name_hash(name):                       # FUN_140001000: plain arithmetic on a known input, so plain Python
    h = 0x811C9DC5
    for c in name.upper().encode():
        if c != 0x20: h = ((h ^ c) * 0x01000193) & 0xFFFFFFFF
    return h

def rounds(h, x, y, shift):                # FUN_140001050, with x and y as unknowns
    for r in range(6):
        k = ROUND_KEYS[r] ^ RotateLeft(h, r * 5 + 1)
        f = ((RotateLeft(y, 5) * 0x9E3779B1) ^ shift(y, 7)) + k
        x, y = y, x ^ f
    return x, y

name = sys.argv[1]
# the trap: on a Z3 bit-vector  >>  is the SIGNED shift. The program does shr, the unsigned one: LShR
shift = (lambda v, n: v >> n) if '--signed-shift' in sys.argv else LShR
x, y = BitVec('x', 32), BitVec('y', 32)    # the two halves of the key: 32 unknown bits each
end_x, end_y = rounds(BitVecVal(name_hash(name), 32), x, y, shift)

s = Solver()
s.add(end_x == 0x0FFB1E55, end_y == 0xC0DEF00D)          # the only thing the program checks
if s.check() != sat: sys.exit('no key exists')
m = s.model()
print('%08X-%08X' % (m[x].as_long(), m[y].as_long()))
s.add((x != m[x]) | (y != m[y]))                         # forbid that answer and ask again
print('another key exists' if s.check() == sat else 'and it is the only one')
