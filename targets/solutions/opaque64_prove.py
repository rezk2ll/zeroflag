# Solution for the mission "Opaque": ask a solver about every branch in the check of opaque64.exe.
#   pip install z3-solver
#   python opaque64_prove.py
# For each branch we ask two questions: can it go one way? can it go the other way?
# "unsat" means: no input exists. A branch with one "unsat" always goes the same way.
from z3 import BitVec, BitVecVal, Solver, ULT, URem, sat

a, b, h = BitVec('a', 32), BitVec('b', 32), BitVec('h', 32)   # the two serial halves and the name hash


def can(cond):
    """an example input that makes cond true, or None when no input does"""
    s = Solver()
    s.add(cond)
    if s.check() != sat:
        return None
    m = s.model()
    return ', '.join('%s=%08X' % (v, m[v].as_long()) for v in sorted(m, key=str)) or 'any input'


def report(where, cond):
    yes, no = can(cond), can(cond == False)
    if yes is None:
        verdict = 'never true: opaque'
    elif no is None:
        verdict = 'always true: opaque'
    else:
        verdict = 'REAL. true for %s; false for %s' % (yes, no)
    print('%s  %s' % (where, verdict))
    return yes is not None, no is not None


# 1400011FC  je: jumps when ((~a * a) & 1) == 0
r1 = report('1400011FC je   ', ((~a * a) & 1) == 0)
# 14000122C  cmovb: moves when h*h*B6DB6DB7 + DB6DB6DB is below 24924925 (unsigned)
r2 = report('14000122C cmovb', ULT(h * h * BitVecVal(0xB6DB6DB7, 32) + BitVecVal(0xDB6DB6DB, 32), BitVecVal(0x24924925, 32)))
# 140001248  jne: jumps when ~(b*b) + 8*(b*b) is not a*a
r3 = report('140001248 jne  ', ~(b * b) + 8 * (b * b) != a * a)
# 140001296  je: jumps when ((b * a) * (a + b) & 1) == 0
r4 = report('140001296 je   ', ((b * a) * (a + b) & 1) == 0)

# what the cmovb condition means: it is the compiler's way to write (x % 7 == 3)
x = BitVec('x', 32)
same = can(ULT(x * BitVecVal(0xB6DB6DB7, 32) + BitVecVal(0xDB6DB6DB, 32), BitVecVal(0x24924925, 32)) != (URem(x, 7) == 3))
print('cmovb condition is "h*h % 7 == 3":', 'proven' if same is None else 'NO, differs for ' + same)

if __name__ == '__main__':
    assert r1 == (True, False) and r3 == (True, False) and r4 == (True, False) and r2 == (True, True) and same is None
