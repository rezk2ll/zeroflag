"""dede64.py: a small DeDe for the lesson 31 practice program (and anything built the same way).

    python dede64.py program.exe

What DeDe did for Delphi programs, in miniature:
 1. find the class records: a Delphi VMT starts with a pointer to itself (vmtSelfPtr), so look for
    8-byte values that hold their own address;
 2. read each class's name and its published method table (count, then: size, code address,
    Pascal-string name), following the parent classes;
 3. find the form (an RCDATA resource named after the class) and show which event calls which
    method, with the method's address.
DeDe is not a debugger and can't patch: take the addresses to x64dbg.
Works on an unpacked file (or a dump). Reads the file only; runs nothing."""
import struct, sys

def load(path):
    b = open(path, 'rb').read()
    pe = struct.unpack_from('<I', b, 0x3c)[0]; opt = pe + 24
    n = struct.unpack_from('<H', b, pe + 6)[0]; osz = struct.unpack_from('<H', b, pe + 20)[0]
    base = struct.unpack_from('<Q', b, opt + 24)[0]
    secs = []
    for i in range(n):
        o = opt + osz + 40 * i
        name = b[o:o + 8].rstrip(b'\0').decode('latin1')
        vs, va, rs, ro = struct.unpack_from('<IIII', b, o + 8)
        secs.append((name, va, vs, ro, rs))
    rsrc = struct.unpack_from('<II', b, opt + 112 + 2 * 8)
    return b, base, secs, rsrc

class Image:
    def __init__(s, path):
        s.b, s.base, s.secs, s.rsrc = load(path)
    def off(s, va):
        rva = va - s.base
        for name, sva, vs, ro, rs in s.secs:
            if sva <= rva < sva + max(vs, rs) and rva - sva < rs: return ro + rva - sva
        return None
    def q(s, va): o = s.off(va); return None if o is None else struct.unpack_from('<Q', s.b, o)[0]
    def sec_of(s, va):
        for name, sva, vs, ro, rs in s.secs:
            if sva <= va - s.base < sva + max(vs, rs): return name
    def pstr(s, va):
        o = s.off(va); return s.b[o + 1:o + 1 + s.b[o]].decode('latin1')

def classes(img):
    out = []
    for name, sva, vs, ro, rs in img.secs:
        if name in ('.text', '.lena', '.rsrc', '.reloc'): continue
        for o in range(ro, ro + min(vs, rs) - 8, 8):
            va = img.base + sva + o - ro
            if struct.unpack_from('<Q', img.b, o)[0] == va:          # vmtSelfPtr
                nm = img.q(va + 8)
                if nm and img.off(nm) is not None:
                    out.append(va)
    return out

def methods(img, cls):
    mt = img.q(cls + 16); o = img.off(mt); res = []
    n = struct.unpack_from('<H', img.b, o)[0]; o += 2
    for _ in range(n):
        size, code, ln = struct.unpack_from('<HQB', img.b, o)
        res.append((img.b[o + 11:o + 11 + ln].decode('latin1'), code))
        o += size
    return res

def resources(img):
    """RCDATA (type 10) entries by name -> bytes"""
    rva, size = img.rsrc; out = {}
    if not rva: return out
    root = img.off(img.base + rva)
    def entries(o):
        nn, ni = struct.unpack_from('<HH', img.b, o + 12)
        for i in range(nn + ni):
            nm, ptr = struct.unpack_from('<II', img.b, o + 16 + 8 * i)
            yield nm, ptr
    def name_of(nm):
        if not nm & 0x80000000: return nm
        o = root + (nm & 0x7FFFFFFF); ln = struct.unpack_from('<H', img.b, o)[0]
        return img.b[o + 2:o + 2 + 2 * ln].decode('utf-16-le')
    for tnm, tptr in entries(root):
        if name_of(tnm) != 10: continue
        for nnm, nptr in entries(root + (tptr & 0x7FFFFFFF)):
            for lnm, lptr in entries(root + (nptr & 0x7FFFFFFF)):
                drva, dsz = struct.unpack_from('<II', img.b, root + lptr)
                o = img.off(img.base + drva); out[name_of(nnm)] = img.b[o:o + dsz]
    return out

def main(path):
    img = Image(path)
    found = classes(img)
    if not found:
        print('No classes found. Packed? Unpack it first (or dump it), as you would for DeDe.'); return
    res = resources(img)
    for cls in found:
        name = img.pstr(img.q(cls + 8))
        parent = img.q(cls + 24)
        print(f'Class {name}  (VMT at {cls:016X}' + (f', parent {img.pstr(img.q(parent + 8))}' if parent else '') + ')')
        ms = []
        c = cls
        while c:
            ms += methods(img, c); c = img.q(c + 24)
        print('  Published methods:' + ('' if ms else ' (none)'))
        for mname, code in ms:
            print(f'    {code:016X}  {mname}')
        dfm = res.get(name.upper())
        if dfm:
            print(f'  Form resource {name.upper()}:')
            addr = dict(ms)
            for line in dfm.decode('latin1').splitlines():
                t = line.strip()
                if t.startswith('On') and ' = ' in t:
                    ev = t.split(' = ', 1)[1]
                    line += f'      --> {addr[ev]:016X}' if ev in addr else '      --> (not found)'
                print('    ' + line)
        print()

if __name__ == '__main__':
    if len(sys.argv) != 2: print(__doc__); sys.exit(1)
    main(sys.argv[1])
