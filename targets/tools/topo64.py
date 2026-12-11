"""topo64.py: adds empty bytes to the end of a program's last section, like Topo did (lesson 32).

    python topo64.py program.exe [bytes]          (default: 0x200 bytes; saves program_topo.exe)

Bytes that the debugger shows past a section's SizeOfRawData exist in memory only: they're not in the
file, so a debugger can't save a patch there. This appends zero bytes to the file, raises the last
section's SizeOfRawData (and its VirtualSize and the SizeOfImage if needed), and leaves the rest alone."""
import struct, sys, os

def main(path, extra):
    b = bytearray(open(path, 'rb').read())
    pe = struct.unpack_from('<I', b, 0x3c)[0]; opt = pe + 24
    n = struct.unpack_from('<H', b, pe + 6)[0]; osz = struct.unpack_from('<H', b, pe + 20)[0]
    salign, falign = struct.unpack_from('<II', b, opt + 32)
    extra = (extra + falign - 1) // falign * falign
    hdr = opt + osz + 40 * (n - 1)
    name = b[hdr:hdr + 8].rstrip(b'\0').decode('latin1')
    vs, va, rs, ro = struct.unpack_from('<IIII', b, hdr + 8)
    end = ro + rs
    if end < len(b):
        print('There is data after the last section (an overlay?): not touching this file.'); return
    b += bytes(end - len(b)) + bytes(extra)
    rs += extra
    struct.pack_into('<I', b, hdr + 16, rs)
    if vs < rs: struct.pack_into('<I', b, hdr + 8, rs); vs = rs
    struct.pack_into('<I', b, opt + 56, (va + vs + salign - 1) // salign * salign)
    out = os.path.splitext(path)[0] + '_topo.exe'
    open(out, 'wb').write(b)
    base = struct.unpack_from('<Q', b, opt + 24)[0]
    print(f'{name}: SizeOfRawData {rs - extra:#x} -> {rs:#x}. New bytes in the file: '
          f'{base + va + rs - extra:#x} to {base + va + rs - 1:#x}. Saved {out}')

if __name__ == '__main__':
    if len(sys.argv) not in (2, 3): print(__doc__); sys.exit(1)
    main(sys.argv[1], int(sys.argv[2], 0) if len(sys.argv) == 3 else 0x200)
