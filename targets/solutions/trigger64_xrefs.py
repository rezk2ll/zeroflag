# Mission "Triggers": every instruction in trigger64.exe that touches the licence bytes or the name hash.
#   python trigger64_xrefs.py trigger64.exe          (needs: pip install capstone pefile)
# A trigger has to read the licence to test it. So the list of readers is the list of triggers,
# whether they ever ran or not.
import sys
import capstone, pefile
from capstone import x86

BASE = 0x140000000
KEY, NH = 0x140016070, 0x140016080          # 16 bytes each


def scan(path):
    """(address of instruction, 'KEY' or 'NH', byte index, start of its function) for every reference"""
    data = open(path, 'rb').read()
    pe = pefile.PE(data=data)
    text = next(s for s in pe.sections if s.Name.startswith(b'.text'))
    code = text.get_data()
    md = capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_64)
    md.detail = True
    out = []
    for e in pe.DIRECTORY_ENTRY_EXCEPTION:                       # one entry per function
        a, b = e.struct.BeginAddress, e.struct.EndAddress
        for ins in md.disasm(code[a - text.VirtualAddress:b - text.VirtualAddress], BASE + a):
            for op in ins.operands:
                if op.type == x86.X86_OP_MEM and op.mem.base == x86.X86_REG_RIP:
                    target = ins.address + ins.size + op.mem.disp
                    if KEY <= target < KEY + 16:
                        out.append((ins.address, 'KEY', target - KEY, BASE + a))
                    elif NH <= target < NH + 16:
                        out.append((ins.address, 'NH', target - NH, BASE + a))
    return out


if __name__ == '__main__':
    refs = scan(sys.argv[1])
    by_fn = {}
    for addr, what, i, fn in refs:
        by_fn.setdefault(fn, []).append((addr, what, i))
    for fn in sorted(by_fn):
        keys = [r for r in by_fn[fn] if r[1] == 'KEY']
        print('function %X: %d reads of the licence, %d of the name hash' % (fn, len(keys), len(by_fn[fn]) - len(keys)))
    print('%d functions, %d references to the licence bytes' % (len(by_fn), sum(1 for r in refs if r[1] == 'KEY')))
