# nano64.exe (mission "Nanomites"): read the parent's table, put the jumps back into the child's code.
#   python nano64_fix.py nano64.exe nano64_fixed.exe
import struct, sys

BASE, CHECK = 0x140000000, 0x140001000            # image base, start of the check (offsets in the table count from here)
TABLE = 0x14000F000                               # count at +8, entries at +C: three dwords each
TEXT = (0x1000, 0x400)                            # .text: RVA, file offset
RDATA = (0xF000, 0xD800)
JCC = ['jo', 'jno', 'jb', 'jae', 'je', 'jne', 'jbe', 'ja', 'js', 'jns', 'jp', 'jnp', 'jl', 'jge', 'jle', 'jg']


def off(va, sec):
    return va - BASE - sec[0] + sec[1]


def table(f):
    """every entry as (address of the breakpoint, condition code, address the jump goes to)"""
    # TODO: read the count, then for entry i: key = (9E3779B9 * (i + 1)) ^ 4E414E4F, cut to 32 bits.
    # Each of the three dwords is xored with that key: offset of the breakpoint, condition code, offset of the target.
    raise NotImplementedError


def fix(f):
    f = bytearray(f)
    for site, cc, target in table(f):
        o = off(site, TEXT)
        assert f[o:o + 6] == bytes.fromhex('CC9090909090'), 'no nanomite at %X' % site
        # TODO: write the 6-byte jump here: 0F, then 80 + condition code, then the distance (4 bytes, signed),
        # counted from the end of the jump: target - (site + 6)
        raise NotImplementedError
    return bytes(f)


if __name__ == '__main__':
    f = open(sys.argv[1], 'rb').read()
    for site, cc, target in table(f):
        print('%X  %-3s %X' % (site, JCC[cc], target))
    open(sys.argv[2], 'wb').write(fix(f))
