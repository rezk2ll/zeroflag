# OFFVM, the crew's virtual CPU (mission "Build a VM"): your build. Three things to write, marked TODO:
#   run()       the interpreter (three instructions are done)
#   CHECK       the serial check, in the VM's assembly
#   seal()      bytecode -> a container with shuffled opcode numbers and encrypted bytes
# assemble(), opcode_map() and unseal() are finished.
#
# The machine: a stack of at most 16 values of 32 bits, 4 registers, three inputs
# (in0 = length of the name, in1 = first half of the serial, in2 = second half).
#   00 halt          pop the result and stop. 1 = accept
#   01 pushi imm32   push a constant (4 bytes, lowest first)
#   02 pushin n      push input n (n % 3)
#   03 ldb           pop i, push letter i of the name (0 past the end)
#   04 add   05 sub   06 xor   07 mul     pop b, pop a, push a op b
#   08 rol n         rotate the top value left by n & 31
#   09 load r        push register r & 3
#   0A store r       pop into register r & 3
#   0B jmp rel16     relative to the byte after the operand, signed, lowest byte first
#   0C jz rel16      pop; jump if it was 0
#   0D jnz rel16     pop; jump if it was not 0
#   0E dup           push the top value again
#   0F eq            pop b, pop a, push 1 if a == b, else 0
import struct

M = 0xFFFFFFFF
OPS = ['halt', 'pushi', 'pushin', 'ldb', 'add', 'sub', 'xor', 'mul', 'rol', 'load', 'store', 'jmp', 'jz', 'jnz', 'dup', 'eq']
OPERAND = {'pushi': 4, 'pushin': 1, 'rol': 1, 'load': 1, 'store': 1, 'jmp': 2, 'jz': 2, 'jnz': 2}
MAX_CODE, MAX_STEPS = 1024, 100000


class VmError(Exception):
    pass


def run(code, name, a, b):
    """returns the value the program halts with. Raises VmError when the program breaks a rule."""
    stk, reg, pc, steps, inp = [], [0, 0, 0, 0], 0, 0, [len(name), a & M, b & M]

    def pop():
        if not stk:
            raise VmError('stack underflow at %X' % at)
        return stk.pop()

    def push(v):
        if len(stk) == 16:
            raise VmError('stack overflow at %X' % at)
        stk.append(v & M)

    def fetch(n):
        nonlocal pc
        if pc + n > len(code):
            raise VmError('ran off the end at %X' % at)
        v = int.from_bytes(code[pc:pc + n], 'little')
        pc += n
        return v

    while True:
        steps += 1
        if steps > MAX_STEPS:
            raise VmError('step limit')
        at = pc
        op = fetch(1)
        if op > 15:
            raise VmError('bad opcode %02X at %X' % (op, at))
        op = OPS[op]
        if op == 'halt':
            return pop()
        if op == 'pushi':
            push(fetch(4))
        elif op == 'add':
            y, x = pop(), pop()
            push(x + y)
        else:
            # TODO: the other thirteen. The table at the top of this file is the whole specification.
            # For the jumps: rel = fetch(2), make it signed, and check 0 <= pc <= len(code) after jumping.
            raise VmError('%s is not built yet (at %X)' % (op, at))


def assemble(text):
    """one instruction per line, 'name:' for a label, ';' starts a comment"""
    lines = [l.split(';')[0].split() for l in text.splitlines()]
    lines = [l for l in lines if l]
    labels, pc = {}, 0
    for l in lines:                                   # pass 1: where does every label land
        if l[0].endswith(':'):
            labels[l[0][:-1]] = pc
        else:
            pc += 1 + OPERAND.get(l[0], 0)
    out = bytearray()
    for l in lines:                                   # pass 2: bytes
        if l[0].endswith(':'):
            continue
        out.append(OPS.index(l[0]))
        n = OPERAND.get(l[0], 0)
        if l[0] in ('jmp', 'jz', 'jnz'):
            out += struct.pack('<h', labels[l[1]] - (len(out) + 2))
        elif n:
            out += (int(l[1], 0) & (256 ** n - 1)).to_bytes(n, 'little')
    return bytes(out)


def opcode_map(seed):
    """perm[byte in the file] = real opcode, a different shuffle for every seed"""
    perm, x = list(range(16)), seed & M
    for i in range(15, 0, -1):
        x = (x * 1103515245 + 12345) & M
        j = (x >> 16) % (i + 1)
        perm[i], perm[j] = perm[j], perm[i]
    return perm


def seal(code, seed):
    """the container: 'OVM1', the seed, the length, then the bytecode with renumbered opcodes, encrypted"""
    # TODO
    # 1. perm = opcode_map(seed). In the file, real opcode L is written as the byte E with perm[E] == L.
    #    Walk the program instruction by instruction and renumber the opcode bytes only, not the operands.
    # 2. Encrypt every byte: key starts as (seed ^ 0xA5) & 0xFF; out = plain ^ key; key = (key + plain + 0x3D) & 0xFF.
    # 3. Return b'OVM1' + seed (4 bytes) + length (2 bytes) + the encrypted bytes.
    # Test: unseal(seal(code, seed)) == code for any seed.
    raise NotImplementedError


def unseal(data):
    """what the host does when a file starts with OVM1. Returns plain bytecode with the real opcode numbers."""
    if len(data) < 10:
        raise VmError('container length is wrong')
    seed, n = struct.unpack_from('<IH', data, 4)
    if len(data) != 10 + n:
        raise VmError('container length is wrong')
    perm, key, body = opcode_map(seed), (seed ^ 0xA5) & 0xFF, bytearray()
    for c in data[10:]:
        p = c ^ key
        body.append(p)
        key = (key + p + 0x3D) & 0xFF
    pc = 0
    while pc < len(body):
        if body[pc] > 15:
            raise VmError('bad opcode %02X at %X' % (body[pc], pc))
        body[pc] = perm[body[pc]]
        pc += 1 + OPERAND.get(OPS[body[pc]], 0)
    return bytes(body)


def load(data):
    if len(data) > MAX_CODE + 10:
        raise VmError('program too long')
    return unseal(data) if data[:4] == b'OVM1' else bytes(data)


# ---- the job: the check kestrel wants inside the VM -------------------------------------------------
def right_serial(name):
    h = 0x1337C0DE
    for c in name.encode('latin-1'):
        v = h ^ c
        h = (((v << 5) | (v >> 27)) + 0x9E3779B9) & M
    return h, ((h ^ 0x0FFB10C5) * 0x01000193) & M


CHECK = '''
    ; TODO: the check, in OFFVM assembly. It must halt with 1 for the right serial and with anything else for a wrong one.
    ;   h = 0x1337C0DE
    ;   for every letter c of the name:  h = rol(h ^ c, 5) + 0x9E3779B9
    ;   right serial:  first half == h,  second half == (h ^ 0x0FFB10C5) * 0x01000193
    pushi 0
    halt
'''

# ---- three test programs for a freshly written interpreter (run with name kestrel, serial 11111111-22222222) ----
PUZZLES = ['''
    pushi 0x1234
    pushi 0x10
    mul
    dup
    rol 8
    xor
    pushi 0xFF
    sub
    halt
''', '''
    pushin 1
    pushin 2
    add
    store 2
    pushi 3
    ldb                     ; letter 3 of the name
    load 2
    xor
    pushin 0
    mul
    dup
    pushi 0
    eq
    add
    halt
''', '''
    pushi 0
    store 0                 ; r0 = sum
    pushin 0
    store 1                 ; r1 = i, counting down from the length
again:
    load 1
    jz out
    load 1
    pushi 1
    sub
    dup
    store 1
    ldb
    load 0
    rol 3
    add
    store 0
    jmp again
out:
    load 0
    halt
''']

if __name__ == '__main__':
    import sys
    for i, text in enumerate(PUZZLES):
        try:
            print('test program %d halts with %08X' % (i + 1, run(assemble(text), b'kestrel', 0x11111111, 0x22222222)))
        except VmError as e:
            print('test program %d: %s' % (i + 1, e))
    code = assemble(CHECK)
    open('check.bin', 'wb').write(code)
    print('check.bin: %d bytes' % len(code))
    try:
        open('check_sealed.bin', 'wb').write(seal(code, int(sys.argv[1], 0) if len(sys.argv) > 1 else 0xC0FFEE))
        print('check_sealed.bin written')
    except NotImplementedError:
        print('seal() is not built yet')
