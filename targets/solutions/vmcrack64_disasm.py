# Solution for the mission "Break a VM": a disassembler (and a tracer) for the virtual CPU in vmcrack64.exe.
# Everything here was read out of the program: the handler table at 14000F110, the bytecode at 14000F0A0.
#   python vmcrack64_disasm.py vmcrack64.exe                  -> the listing
#   python vmcrack64_disasm.py vmcrack64.exe NAME SERIAL      -> run it and count the instructions
import struct, sys

BYTECODE_VA, BYTECODE_SIZE = 0x14000F0A0, 110

# opcode -> (name, operand format), in the order of the handler table
OPS = [('XOR', 'regs'), ('JNZ', 'rel16'), ('LDB', 'regs'), ('MOVI', 'reg,imm32'), ('HALT', ''), ('ROL', 'reg,imm8'),
       ('CMP', 'regs'), ('ADD', 'regs'), ('JMP', 'rel16'), ('MUL', 'regs'), ('LDI', 'reg,imm8'), ('INC', 'reg'),
       ('MOV', 'regs'), ('SUB', 'regs'), ('JZ', 'rel16'), ('ADDI', 'reg,imm32')]


def read_va(path, va, size):
    """bytes of the file that end up at virtual address va"""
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


def decode(code, pc):
    """-> (name, operands, size)"""
    name, fmt = OPS[code[pc] & 15]
    if fmt == '':
        return name, [], 1
    if fmt == 'regs':
        return name, ['r%d' % (code[pc + 1] >> 4 & 7), 'r%d' % (code[pc + 1] & 7)], 2
    if fmt == 'reg':
        return name, ['r%d' % (code[pc + 1] & 7)], 2
    if fmt == 'reg,imm8':
        return name, ['r%d' % (code[pc + 1] & 7), code[pc + 2]], 3
    if fmt == 'reg,imm32':
        return name, ['r%d' % (code[pc + 1] & 7), struct.unpack_from('<I', code, pc + 2)[0]], 6
    rel = struct.unpack_from('<h', code, pc + 1)[0]
    return name, [pc + 3 + rel], 3


def listing(code):
    pc = 0
    while pc < len(code):
        name, ops, size = decode(code, pc)
        if name in ('JZ', 'JNZ', 'JMP'):
            text = '%04X' % ops[0]
        else:
            text = ', '.join(o if isinstance(o, str) else ('0x%X' % o if o > 9 else str(o)) for o in ops)
        print('%04X  %-18s %-5s %s' % (pc, code[pc:pc + size].hex(' ').upper(), name, text))
        pc += size


def run(code, name, serial):
    """the same machine in Python: returns (r0, number of instructions executed)"""
    M = 0xFFFFFFFF
    a, b = (int(x, 16) for x in serial.split('-'))
    inp = [len(name), a, b]
    r, pc, zf, n = [0] * 8, 0, 0, 0
    name = name.encode()
    while True:
        op, ops, size = decode(code, pc)
        n += 1
        pc += size
        x = int(ops[0][1]) if ops and isinstance(ops[0], str) else None
        y = int(ops[1][1]) if len(ops) > 1 and isinstance(ops[1], str) else None
        if op == 'HALT': return r[0], n
        elif op == 'MOVI': r[x] = ops[1]
        elif op == 'ADDI': r[x] = (r[x] + ops[1]) & M
        elif op == 'MOV': r[x] = r[y]
        elif op == 'ADD': r[x] = (r[x] + r[y]) & M
        elif op == 'SUB': r[x] = (r[x] - r[y]) & M
        elif op == 'XOR': r[x] ^= r[y]
        elif op == 'MUL': r[x] = (r[x] * r[y]) & M
        elif op == 'ROL': r[x] = ((r[x] << ops[1]) | (r[x] >> (32 - ops[1]))) & M
        elif op == 'INC': r[x] = (r[x] + 1) & M
        elif op == 'LDB': r[x] = name[r[y]]
        elif op == 'LDI': r[x] = inp[ops[1] % 3]
        elif op == 'CMP': zf = int(r[x] == r[y])
        elif op == 'JMP' or (op == 'JZ' and zf) or (op == 'JNZ' and not zf): pc = ops[0]


if __name__ == '__main__':
    code = read_va(sys.argv[1], BYTECODE_VA, BYTECODE_SIZE)
    if len(sys.argv) == 4:
        r0, n = run(code, sys.argv[2], sys.argv[3])
        print('r0 = %d after %d instructions' % (r0, n))
    else:
        listing(code)
