# Starter for the mission "Opaque": ask a solver which way a branch can go.
#   pip install z3-solver
#   python opaque64_prove_starter.py
from z3 import BitVec, Solver, sat

a, b, h = BitVec('a', 32), BitVec('b', 32), BitVec('h', 32)   # 32-bit values that wrap like registers do


def can(cond):
    """an example input that makes cond true, or None when no input does"""
    s = Solver()
    s.add(cond)
    if s.check() != sat:
        return None
    m = s.model()
    return ', '.join('%s=%08X' % (v, m[v].as_long()) for v in sorted(m, key=str)) or 'any input'


def report(where, cond):
    print(where)
    print('   can be true :', can(cond) or 'NO')
    print('   can be false:', can(cond == False) or 'NO')


# 1400011FC  je: it jumps when ((~a * a) & 1) == 0
report('1400011FC je', ((~a * a) & 1) == 0)

# TODO: 140001248 jne, 140001296 je, and the cmovb at 14000122C.
# An unsigned "below" is ULT(x, y): add ULT to the import line. A plain < on a BitVec is a SIGNED compare.
