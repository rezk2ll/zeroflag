# Simplify a linear MBA of two 32-bit variables from four probe values.
#   python mba_simplify.py F00 F01 F10 F11 [CHECK]
# F00 = f(0, 0), F01 = f(0, 1), F10 = f(1, 0), F11 = f(1, 1), all in hex.
# CHECK (optional) = f(12345678, 9ABCDEF0): the formula is tested against it.
#
# Why four values are enough: every linear MBA of x and y equals
#     K + cx*x + cy*y + cxy*(x & y)        (mod 2^32)
# for some constants K, cx, cy, cxy. Four unknowns, four probes:
#     f(0,0) = K    f(1,0) = K + cx    f(0,1) = K + cy    f(1,1) = K + cx + cy + cxy
import sys

M = 0xFFFFFFFF
CHECK_X, CHECK_Y = 0x12345678, 0x9ABCDEF0


def solve(f00, f01, f10, f11):
    """the four constants (K, cx, cy, cxy)"""
    k = f00 & M
    cx = (f10 - k) & M
    cy = (f01 - k) & M
    cxy = (f11 - k - cx - cy) & M
    return k, cx, cy, cxy


def evaluate(coef, x, y):
    k, cx, cy, cxy = coef
    return (k + cx * x + cy * y + cxy * (x & y)) & M


def signed(v):
    return v - (1 << 32) if v >> 31 else v


# shapes worth a name: (cx, cy, cxy) -> text
KNOWN = {
    (1, 1, 0): 'x + y',
    (1, -1, 0): 'x - y',
    (-1, 1, 0): 'y - x',
    (1, 1, -2): 'x ^ y',
    (1, 1, -1): 'x | y',
    (0, 0, 1): 'x & y',
    (1, 0, 0): 'x',
    (0, 1, 0): 'y',
    (1, 0, -1): 'x & ~y',
    (0, 1, -1): '~x & y',
}


def text(coef):
    k, cx, cy, cxy = (signed(v) for v in coef)
    core = KNOWN.get((cx, cy, cxy))
    if core is None:
        parts = []
        for c, name in ((cx, 'x'), (cy, 'y'), (cxy, '(x & y)')):
            if c:
                parts.append(('%s' if c == 1 else '-%s' if c == -1 else '%d*%%s' % c) % name)
        core = ' + '.join(parts).replace('+ -', '- ') or '0'
    if k:
        core += ' + 0x%X' % k if k > 0 else ' - 0x%X' % -k
    return core


if __name__ == '__main__':
    if len(sys.argv) not in (5, 6):
        sys.exit('usage: python mba_simplify.py F00 F01 F10 F11 [CHECK]   (hex)')
    v = [int(a, 16) for a in sys.argv[1:]]
    coef = solve(*v[:4])
    print('K=%X  cx=%X  cy=%X  cxy=%X' % coef)
    print('f(x, y) = ' + text(coef))
    if len(v) == 5:
        got = evaluate(coef, CHECK_X, CHECK_Y)
        print('check: formula gives %08X, program gave %08X: %s' % (got, v[4], 'same' if got == v[4] else 'DIFFERENT, so this function is not a linear MBA'))
