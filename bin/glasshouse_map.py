# usage: python glasshouse_map.py glasshouse_dump.bin
# Finds the interesting functions of a memory dump without names, strings or imports to go by.
# Where functions start and end: the exception table (.pdata), which every 64-bit Windows program carries.
# What they are: instructions that cannot be hidden, because the protection needs them to work.   (pip install capstone)
import re, struct, sys
from capstone import Cs, CS_ARCH_X86, CS_MODE_64

image = open(sys.argv[1], 'rb').read()
BASE = 0x140000000
pe = struct.unpack_from('<I', image, 0x3C)[0]
pdata_rva, pdata_size = struct.unpack_from('<II', image, pe + 24 + 112 + 3 * 8)        # data directory 3: exception table
functions = [struct.unpack_from('<II', image, pdata_rva + 12 * i)[:2] for i in range(pdata_size // 12)]
functions = [(a, b) for a, b in functions if a]

md = Cs(CS_ARCH_X86, CS_MODE_64)
LANDMARKS = [                                             # (what to look for in the disassembly, a dot = any hex digit; what it tells us)
    ('cpuid', 'executes CPUID'),
    ('0x7ffe0...', 'reads the page shared with the kernel (7FFE0000)'),
    ('gs:[0x60]', 'reads the PEB'),
    ('0x10001', 'uses 65537, the RSA exponent'),
    ('0x1000193', 'hashes with the multiplier 01000193'),
    ('0x9e3779b1', 'multiplies by 9E3779B1'),
    ('0x85ebca6b', 'multiplies by 85EBCA6B'),
]
for start, end in functions:
    code = image[start:end]
    text = [(i.mnemonic + ' ' + i.op_str) for i in md.disasm(code, BASE + start)]
    found = [why for needle, why in LANDMARKS if any(re.search(re.escape(needle).replace(r'\.', '[0-9a-f]') + r'(?![0-9a-f])', line) for line in text)]
    if found:
        print('%X  %5d bytes  %s' % (BASE + start, end - start, '; '.join(found)))
print('%d functions in the exception table' % len(functions))
