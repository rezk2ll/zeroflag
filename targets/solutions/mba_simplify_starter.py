# Starter for the mission "Arithmetic that lies": simplify a linear MBA of two 32-bit variables.
#   python mba_simplify_starter.py F00 F01 F10 F11
# F00 = f(0, 0), F01 = f(0, 1), F10 = f(1, 0), F11 = f(1, 1), in hex, as the probe script logs them.
import sys

M = 0xFFFFFFFF


def solve(f00, f01, f10, f11):
    """K, cx, cy, cxy with  f(x, y) = K + cx*x + cy*y + cxy*(x & y)  modulo 2**32"""
    k = f00
    cx = (f10 - k) & M
    cy = 0    # TODO: from f01
    cxy = 0   # TODO: from f11 and the three above
    return k, cx, cy, cxy


def signed(v):
    return v - (1 << 32) if v >> 31 else v


if __name__ == '__main__':
    k, cx, cy, cxy = solve(*(int(a, 16) for a in sys.argv[1:5]))
    print('f(x, y) = %d*x + %d*y + %d*(x & y) + 0x%X' % (signed(cx), signed(cy), signed(cxy), k))
