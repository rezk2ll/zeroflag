"""bf_tables.py: writes src/blowfish_pi.h, Blowfish's initial P-array and S-boxes (lesson 39).
Blowfish fills them with the fractional part of pi in hex: 18 + 4*256 words = 8336 hex digits.
We compute pi here (Machin's formula, integers only) instead of copying a table."""
import sys
def pi_hex_digits(n):
    bits = 4 * n + 64; one = 1 << bits
    def arctan_inv(x):
        s = t = one // x; x2 = x * x; k = 1; sign = -1
        while t:
            t //= x2; s += sign * (t // (2 * k + 1)); sign = -sign; k += 1
        return s
    pi = 16 * arctan_inv(5) - 4 * arctan_inv(239)
    frac = pi - (3 << bits)
    return format(frac >> 64, '0%dx' % n)[:n]
words = 18 + 4 * 256
h = pi_hex_digits(8 * words)
w = [int(h[8 * i:8 * i + 8], 16) for i in range(words)]
assert w[0] == 0x243F6A88 and w[17] == 0x8979FB1B and w[18] == 0xD1310BA6 and w[-1] == 0x3AC372E6
out = ['/* Blowfish initial values: the hex digits of pi (made by tools/bf_tables.py) */',
       'static const unsigned int BF_P0[18] = {']
out += ['    ' + ', '.join('0x%08X' % x for x in w[i:i + 6]) + ',' for i in range(0, 18, 6)]
out += ['};', 'static const unsigned int BF_S0[4][256] = {']
for s in range(4):
    sw = w[18 + 256 * s:18 + 256 * (s + 1)]
    out += ['  {'] + ['    ' + ', '.join('0x%08X' % x for x in sw[i:i + 6]) + ',' for i in range(0, 256, 6)] + ['  },']
out += ['};', '']
open(sys.argv[1] if len(sys.argv) > 1 else 'src/blowfish_pi.h', 'w').write('\n'.join(out))
print('written', len(w), 'words; first', hex(w[0]), 'last', hex(w[-1]))
