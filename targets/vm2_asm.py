# Assembles and encrypts the bytecode that vmlock64.exe runs, and writes src/vmlock64_code.h.
# Mission "Break a better VM". Compared with vmcrack64 this VM is a stack machine, and:
#   - every byte of the bytecode is encrypted with a key that rolls on from byte to byte
#   - the high four bits of an opcode byte are random, so the same instruction never looks the same twice
#   - ADD and XOR each have two handlers that do the same thing in different ways; the assembler picks one at random
#
# Encryption, as the VM undoes it:
#   at the start of every instruction:  key = (pc * 0x6B + 0xC5) & 0xFF        (pc = offset of the instruction)
#   for every byte:                     plain = stored ^ key;  key = (key + plain + 0x3D) & 0xFF
import os, random, struct

OPS = {  # name: (opcodes that mean it, operand format)
    'XOR':    ((0x0, 0x9), ''),      # pop b, pop a, push a ^ b
    'JMP':    ((0x1,), 'rel16'),
    'STORE':  ((0x2,), 'imm8'),      # pop into scratch register n
    'MUL':    ((0x3,), ''),
    'PUSHI':  ((0x4,), 'imm32'),
    'JZ':     ((0x5,), 'rel16'),     # pop; jump when it is 0
    'ADD':    ((0x6, 0xD), ''),
    'LDB':    ((0x7,), ''),          # pop an index, push that character of the name
    'HALT':   ((0x8,), ''),          # pop: the answer
    'LOAD':   ((0xA,), 'imm8'),      # push scratch register n
    'SUB':    ((0xB,), ''),          # pop b, pop a, push a - b
    'PUSHIN': ((0xC,), 'imm8'),      # push input n: 0 = length of the name, 1 = first serial half, 2 = second
    'JNZ':    ((0xE,), 'rel16'),     # pop; jump when it is not 0
    'ROL':    ((0xF,), 'imm8'),      # rotate the top of the stack left
}

SRC = """
        PUSHI  0xC0FFEE11
        STORE  0              ; r0 = h
        PUSHI  0
        STORE  1              ; r1 = i
loop:   LOAD   1
        PUSHIN 0
        SUB
        JZ     done           ; i == length ?
        LOAD   0
        LOAD   1
        LDB
        XOR                   ; h ^ name[i]
        ROL    9
        LOAD   1
        ADD                   ; + i
        PUSHI  0x045D9F3B
        MUL
        STORE  0              ; h = (rol(h ^ c, 9) + i) * 45D9F3B
        LOAD   1
        PUSHI  1
        ADD
        STORE  1
        JMP    loop
done:   PUSHIN 1
        PUSHI  0x00010DCD
        MUL
        LOAD   0
        ADD
        LOAD   0
        ROL    13
        XOR
        PUSHI  0x5A17C3E1
        SUB
        JNZ    fail           ; (s0 * 10DCD + h) ^ rol(h, 13) == 5A17C3E1 ?
        PUSHIN 2
        PUSHIN 1
        XOR
        ROL    5
        LOAD   0
        PUSHI  3
        MUL
        SUB
        PUSHIN 1
        SUB
        JNZ    fail           ; rol(s1 ^ s0, 5) - h * 3 == s0 ?
        PUSHI  1
        HALT
fail:   PUSHI  0
        HALT
"""

SIZE = {'': 1, 'imm8': 2, 'imm32': 5, 'rel16': 3}


def parse(src):
    out = []
    for line in src.strip().splitlines():
        line = line.split(';')[0].strip()
        label = None
        if ':' in line:
            label, line = [x.strip() for x in line.split(':', 1)]
        parts = line.split()
        out.append((label, parts[0] if parts else None, parts[1:]))
    return out


def assemble(src=SRC, seed=1337):
    """-> (plain bytecode, encrypted bytecode, list of instruction offsets)"""
    rnd = random.Random(seed)
    prog = parse(src)
    labels, pc = {}, 0
    for label, mn, _ in prog:
        if label:
            labels[label] = pc
        if mn:
            pc += SIZE[OPS[mn][1]]
    plain, starts = bytearray(), []
    for _, mn, args in prog:
        if not mn:
            continue
        codes, fmt = OPS[mn]
        starts.append(len(plain))
        plain.append(rnd.choice(codes) | rnd.randrange(16) << 4)
        if fmt == 'imm8':
            plain.append(int(args[0], 0))
        elif fmt == 'imm32':
            plain += struct.pack('<I', int(args[0], 0))
        elif fmt == 'rel16':
            plain += struct.pack('<h', labels[args[0]] - (len(plain) + 2))
    enc = bytearray()
    for i, start in enumerate(starts):
        end = starts[i + 1] if i + 1 < len(starts) else len(plain)
        key = (start * 0x6B + 0xC5) & 0xFF
        for b in plain[start:end]:
            enc.append(b ^ key)
            key = (key + b + 0x3D) & 0xFF
    return bytes(plain), bytes(enc), starts


if __name__ == '__main__':
    plain, enc, starts = assemble()
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, 'src', 'vmlock64_code.h'), 'w', newline='\n') as f:
        f.write('/* written by vm2_asm.py: the encrypted program for the virtual CPU */\n')
        f.write('static const unsigned char vm_code[%d] = {\n' % len(enc))
        for i in range(0, len(enc), 12):
            f.write('    ' + ', '.join('0x%02X' % b for b in enc[i:i + 12]) + ',\n')
        f.write('};\n')
    print(len(enc), 'bytes of bytecode,', len(starts), 'instructions')
