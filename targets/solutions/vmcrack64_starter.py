# Starter for the mission "Break a VM". It finds the bytecode in vmcrack64.exe and prints it as hex.
# Your job: fill in OPS and write the loop that turns the bytes into a listing.
#   python vmcrack64_starter.py vmcrack64.exe
import struct, sys

BYTECODE_VA, BYTECODE_SIZE = 0x14000F0A0, 110


def read_va(path, va, size):
    """the bytes of the file that are loaded at virtual address va"""
    f = open(path, 'rb').read()
    pe = struct.unpack_from('<I', f, 0x3C)[0]
    base = struct.unpack_from('<Q', f, pe + 24 + 24)[0]
    nsec = struct.unpack_from('<H', f, pe + 6)[0]
    sec = pe + 24 + struct.unpack_from('<H', f, pe + 20)[0]
    for i in range(nsec):
        vsize, vaddr, rsize, raw = struct.unpack_from('<IIII', f, sec + 40 * i + 8)
        if vaddr <= va - base < vaddr + rsize:
            return f[raw + va - base - vaddr:][:size]
    raise ValueError('address not in the file')


# opcode -> (name, operand format). Formats: '' | 'regs' | 'reg' | 'reg,imm8' | 'reg,imm32' | 'rel16'
OPS = {
    0x4: ('HALT', ''),
    # TODO: the other fifteen, from your handler table
}

code = read_va(sys.argv[1], BYTECODE_VA, BYTECODE_SIZE)
print(code.hex(' ').upper())

pc = 0
while pc < len(code):
    op = code[pc] & 15
    if op not in OPS:
        print('%04X  opcode %X: not decoded yet' % (pc, op))
        break
    name, fmt = OPS[op]
    # TODO: read the operands for fmt, print one line, and move pc to the next instruction
    print('%04X  %s' % (pc, name))
    pc += 1
