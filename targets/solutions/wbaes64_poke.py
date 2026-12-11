# Mission "The key is in the tables": break one table of wbaes64.exe and see what changes in the output.
#   python wbaes64_poke.py wbaes64.exe ROUND POSITION ROW        ROUND 0..8, POSITION 0..15, ROW 0..3
# Xors one byte into every entry of T[ROUND][POSITION], in a copy of the program, and runs the copy.
import os, subprocess, sys, tempfile

T_OFFSET = 0xD400                    # file offset of T. One table T[round][position] is 256 entries of 4 bytes.
BLOCK = '00' * 16


def run(exe, block=BLOCK):
    return bytes.fromhex(subprocess.run([exe, block], capture_output=True, timeout=30).stdout.decode().strip())


def poke(path, rnd, pos, row, flip=0x5A):
    data = bytearray(open(path, 'rb').read())
    base = T_OFFSET + (rnd * 16 + pos) * 1024
    for x in range(256):
        data[base + 4 * x + row] ^= flip
    tmp = os.path.join(tempfile.mkdtemp(), 'poked.exe')
    open(tmp, 'wb').write(data)
    try:
        return run(tmp)
    finally:
        os.remove(tmp)
        os.rmdir(os.path.dirname(tmp))


if __name__ == '__main__':
    exe, rnd, pos, row = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    good, bad = run(os.path.abspath(exe)), poke(exe, rnd, pos, row)
    print('good', good.hex().upper())
    print('bad ', bad.hex().upper())
    changed = [i for i in range(16) if good[i] != bad[i]]
    print('%d bytes changed, at positions %s' % (len(changed), changed))
