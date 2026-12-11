# Assembles the bytecode that vmcrack64.exe runs in its virtual CPU, and writes src/vmcrack64_code.h.
# Mission "Break a VM". The opcode numbers are deliberately not in a tidy order.
#
# Instruction formats (one opcode byte, then operands):
#   regs  : 1 byte, high nibble = first register, low nibble = second
#   reg   : 1 byte
#   imm32 : 4 bytes, lowest byte first
#   imm8  : 1 byte
#   rel16 : 2 bytes, signed, counted from the end of the instruction
import os, struct

OPS = {  # name: (opcode, operand format)
    'XOR':  (0x0, 'regs'),
    'JNZ':  (0x1, 'rel16'),
    'LDB':  (0x2, 'regs'),      # first = byte of the name at index [second]
    'MOVI': (0x3, 'reg,imm32'),
    'HALT': (0x4, ''),          # the answer is r0
    'ROL':  (0x5, 'reg,imm8'),
    'CMP':  (0x6, 'regs'),      # sets the zero flag when equal
    'ADD':  (0x7, 'regs'),
    'JMP':  (0x8, 'rel16'),
    'MUL':  (0x9, 'regs'),
    'LDI':  (0xA, 'reg,imm8'),  # input slot: 0 = length of the name, 1 = first serial half, 2 = second
    'INC':  (0xB, 'reg'),
    'MOV':  (0xC, 'regs'),
    'SUB':  (0xD, 'regs'),
    'JZ':   (0xE, 'rel16'),
    'ADDI': (0xF, 'reg,imm32'),
}

SRC = """
        LDI  r1, 0            ; r1 = length of the name
        MOVI r2, 0x5EED1234   ; r2 = hash
        MOVI r3, 0            ; r3 = index
        MOVI r7, 0x01000193
loop:   CMP  r3, r1
        JZ   done
        LDB  r4, r3           ; next character
        XOR  r2, r4
        ROL  r2, 5
        MUL  r2, r7
        ADD  r2, r3
        INC  r3
        JMP  loop
done:   LDI  r4, 1            ; r4 = first half of the serial
        MOV  r5, r4
        XOR  r5, r2
        ROL  r5, 7
        ADDI r5, 0x1337C0DE
        MOV  r6, r2
        MOVI r0, 0x9E3779B1
        MUL  r6, r0
        CMP  r5, r6           ; rol(s0 ^ hash, 7) + 1337C0DE == hash * 9E3779B1 ?
        JNZ  fail
        LDI  r5, 2            ; second half of the serial
        SUB  r5, r4
        MOV  r6, r2
        ROL  r6, 11
        XOR  r5, r6
        MOVI r6, 0x7A69F00D
        CMP  r5, r6           ; (s1 - s0) ^ rol(hash, 11) == 7A69F00D ?
        JNZ  fail
        MOVI r0, 1
        HALT
fail:   MOVI r0, 0
        HALT
"""

SIZE = {'': 1, 'regs': 2, 'reg': 2, 'reg,imm8': 3, 'reg,imm32': 6, 'rel16': 3}


def parse(src):
    out = []
    for line in src.strip().splitlines():
        line = line.split(';')[0].strip()
        label = None
        if ':' in line:
            label, line = [x.strip() for x in line.split(':', 1)]
        parts = line.replace(',', ' ').split()
        out.append((label, parts[0] if parts else None, parts[1:]))
    return out


def assemble(src=SRC):
    prog = parse(src)
    labels, pc = {}, 0
    for label, mn, _ in prog:
        if label:
            labels[label] = pc
        if mn:
            pc += SIZE[OPS[mn][1]]
    code = bytearray()
    for _, mn, args in prog:
        if not mn:
            continue
        op, fmt = OPS[mn]
        code.append(op)
        reg = lambda a: int(a[1:])
        if fmt == 'regs':
            code.append(reg(args[0]) << 4 | reg(args[1]))
        elif fmt == 'reg':
            code.append(reg(args[0]))
        elif fmt == 'reg,imm8':
            code += bytes([reg(args[0]), int(args[1], 0)])
        elif fmt == 'reg,imm32':
            code += bytes([reg(args[0])]) + struct.pack('<I', int(args[1], 0))
        elif fmt == 'rel16':
            code += struct.pack('<h', labels[args[0]] - (len(code) + 2))
    return bytes(code)


if __name__ == '__main__':
    code = assemble()
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, 'src', 'vmcrack64_code.h'), 'w', newline='\n') as f:
        f.write('/* written by vm_asm.py: the program for the virtual CPU */\n')
        f.write('static const unsigned char vm_code[%d] = {\n' % len(code))
        for i in range(0, len(code), 12):
            f.write('    ' + ', '.join('0x%02X' % b for b in code[i:i + 12]) + ',\n')
        f.write('};\n')
    print(len(code), 'bytes of bytecode')
