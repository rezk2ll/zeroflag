# usage: python dump_dis.py DUMP ADDRESS [COUNT]      e.g.  python dump_dis.py sample_dump.bin 140001150 40
# Disassembles a memory dump of a program loaded at 140000000.   (pip install capstone)
import sys
from capstone import Cs, CS_ARCH_X86, CS_MODE_64

image = open(sys.argv[1], 'rb').read()
address = int(sys.argv[2], 16)
count = int(sys.argv[3]) if len(sys.argv) > 3 else 30
code = image[address - 0x140000000:address - 0x140000000 + 16 * count]
for n, i in enumerate(Cs(CS_ARCH_X86, CS_MODE_64).disasm(code, address)):
    if n == count: break
    print('%X  %-24s %s %s' % (i.address, i.bytes.hex(' '), i.mnemonic, i.op_str))
