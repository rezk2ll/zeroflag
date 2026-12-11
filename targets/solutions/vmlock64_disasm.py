# Solution for the mission "Break a better VM": decrypt, disassemble, run and lift the bytecode of vmlock64.exe.
# Everything here was read out of the program: the bytecode at 14000F0B0, the key schedule from the end
# of any handler, the opcode numbers from the handler table the VM builds in its context at run time.
#   python vmlock64_disasm.py vmlock64.exe                -> the listing
#   python vmlock64_disasm.py vmlock64.exe lift           -> the same program as expressions
#   python vmlock64_disasm.py vmlock64.exe NAME SERIAL    -> run it and count the instructions
import struct, sys

BYTECODE_VA, BYTECODE_SIZE = 0x14000F0B0, 113

# opcode (low 4 bits of the decrypted byte) -> (name, operand format)
OPS = [('XOR', ''), ('JMP', 'rel16'), ('STORE', 'imm8'), ('MUL', ''), ('PUSHI', 'imm32'), ('JZ', 'rel16'),
       ('ADD', ''), ('LDB', ''), ('HALT', ''), ('XOR', ''), ('LOAD', 'imm8'), ('SUB', ''),
       ('PUSHIN', 'imm8'), ('ADD', ''), ('JNZ', 'rel16'), ('ROL', 'imm8')]
SIZE = {'': 1, 'imm8': 2, 'imm32': 5, 'rel16': 3}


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


def decode(code, pc):
    """decrypt and decode the instruction at offset pc -> (name, operand or None, size, plain bytes)"""
    key = (pc * 0x6B + 0xC5) & 0xFF
    plain = bytearray()

    def fetch():
        nonlocal key
        b = code[pc + len(plain)] ^ key
        key = (key + b + 0x3D) & 0xFF
        plain.append(b)
        return b

    name, fmt = OPS[fetch() & 15]
    arg = None
    if fmt == 'imm8':
        arg = fetch()
    elif fmt == 'imm32':
        arg = fetch() | fetch() << 8 | fetch() << 16 | fetch() << 24
    elif fmt == 'rel16':
        rel = fetch() | fetch() << 8
        arg = pc + 3 + rel - (0x10000 if rel & 0x8000 else 0)
    return name, arg, len(plain), bytes(plain)


def instructions(code):
    pc = 0
    while pc < len(code):
        name, arg, size, plain = decode(code, pc)
        yield pc, name, arg, size, plain
        pc += size


def show(name, arg):
    if arg is None:
        return name
    return '%-6s %s' % (name, '%04X' % arg if name[0] == 'J' else ('0x%X' % arg if arg > 9 else str(arg)))


def listing(code):
    for pc, name, arg, size, plain in instructions(code):
        print('%04X  %-14s  %-14s  %s' % (pc, code[pc:pc + size].hex(' ').upper(), plain.hex(' ').upper(), show(name, arg)))


def lift(code):
    """Run the stack symbolically: every value on the stack is a piece of text. Print one line per effect.
    Good enough here because the stack is empty at every jump, and no register is stored while an old
    copy of it is still on the stack."""
    stack = []
    for pc, name, arg, size, plain in instructions(code):
        two = lambda op: stack.append('(%s %s %s)' % (stack.pop(-2), op, stack.pop()))
        if name == 'PUSHI': stack.append('0x%X' % arg if arg > 9 else str(arg))
        elif name == 'PUSHIN': stack.append(('len', 's0', 's1')[arg % 3])
        elif name == 'LOAD': stack.append('r%d' % (arg & 3))
        elif name == 'LDB': stack.append('name[%s]' % stack.pop())
        elif name == 'ROL': stack.append('rol(%s, %d)' % (stack.pop(), arg & 31))
        elif name == 'ADD': two('+')
        elif name == 'SUB': two('-')
        elif name == 'XOR': two('^')
        elif name == 'MUL': two('*')
        elif name == 'STORE': print('%04X  r%d = %s' % (pc, arg & 3, stack.pop()))
        elif name == 'JZ': print('%04X  if %s == 0: goto %04X' % (pc, stack.pop(), arg))
        elif name == 'JNZ': print('%04X  if %s != 0: goto %04X' % (pc, stack.pop(), arg))
        elif name == 'JMP': print('%04X  goto %04X' % (pc, arg))
        elif name == 'HALT': print('%04X  return %s' % (pc, stack.pop()))


def run(code, name, serial):
    """the same machine in Python: returns (result, number of instructions executed)"""
    M = 0xFFFFFFFF
    a, b = (int(x, 16) for x in serial.split('-'))
    inp, r, stack, pc, n = [len(name), a, b], [0] * 4, [], 0, 0
    name = name.encode()
    while True:
        op, arg, size, _ = decode(code, pc)
        n += 1
        pc += size
        if op == 'HALT': return stack.pop(), n
        elif op == 'PUSHI': stack.append(arg)
        elif op == 'PUSHIN': stack.append(inp[arg % 3])
        elif op == 'LOAD': stack.append(r[arg & 3])
        elif op == 'STORE': r[arg & 3] = stack.pop()
        elif op == 'LDB': stack.append(name[stack.pop()])
        elif op == 'ROL': v = stack.pop(); stack.append(((v << arg) | (v >> (32 - arg))) & M)
        elif op == 'JMP': pc = arg
        elif op == 'JZ': pc = arg if stack.pop() == 0 else pc
        elif op == 'JNZ': pc = arg if stack.pop() != 0 else pc
        else:
            y, x = stack.pop(), stack.pop()
            stack.append({'ADD': x + y, 'SUB': x - y, 'XOR': x ^ y, 'MUL': x * y}[op] & M)


if __name__ == '__main__':
    code = read_va(sys.argv[1], BYTECODE_VA, BYTECODE_SIZE)
    if len(sys.argv) == 4:
        print('result = %d after %d instructions' % run(code, sys.argv[2], sys.argv[3]))
    elif sys.argv[2:] == ['lift']:
        lift(code)
    else:
        listing(code)
