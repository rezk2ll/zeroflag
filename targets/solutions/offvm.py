# OFFVM, the crew's virtual CPU (mission "Build a VM"): the reference in Python.
# The same machine as vmhost64.exe and as the checker on the site. Three things in here:
#   run()       the interpreter
#   assemble()  text -> bytecode
#   seal()      bytecode -> a container with shuffled opcode numbers and encrypted bytes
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
        elif op == 'pushin':
            push(inp[fetch(1) % 3])
        elif op == 'ldb':
            i = pop()
            push(name[i] if i < len(name) else 0)
        elif op in ('add', 'sub', 'xor', 'mul', 'eq'):
            y, x = pop(), pop()
            push({'add': x + y, 'sub': x - y, 'xor': x ^ y, 'mul': x * y, 'eq': int(x == y)}[op])
        elif op == 'rol':
            n, v = fetch(1) & 31, pop()
            push((v << n) | (v >> ((32 - n) & 31)) if n else v)
        elif op == 'load':
            push(reg[fetch(1) & 3])
        elif op == 'store':
            r = fetch(1) & 3
            reg[r] = pop()
        elif op == 'dup':
            v = pop()
            push(v)
            push(v)
        else:
            rel = fetch(2)
            rel -= 0x10000 if rel & 0x8000 else 0
            if op == 'jmp' or (pop() == 0) == (op == 'jz'):
                pc += rel
                if not 0 <= pc <= len(code):
                    raise VmError('jump out of the program at %X' % at)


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
    perm = opcode_map(seed)
    enc = [perm.index(i) for i in range(16)]          # real opcode -> byte in the file
    body, pc = bytearray(code), 0
    while pc < len(body):                             # renumber the opcode bytes, leave the operands alone
        op = body[pc]
        body[pc] = enc[op]
        pc += 1 + OPERAND.get(OPS[op], 0)
    key, out = (seed ^ 0xA5) & 0xFF, bytearray()
    for p in body:                                    # rolling key: every byte depends on all bytes before it
        out.append(p ^ key)
        key = (key + p + 0x3D) & 0xFF
    return b'OVM1' + struct.pack('<IH', seed & M, len(body)) + bytes(out)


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
    pushi 0x1337C0DE
    store 0                 ; r0 = h
    pushi 0
    store 1                 ; r1 = i
loop:
    load 1
    pushin 0
    eq
    jnz done                ; i == length: out
    load 0
    load 1
    ldb
    xor
    rol 5
    pushi 0x9E3779B9
    add
    store 0                 ; h = rol(h ^ name[i], 5) + 9E3779B9
    load 1
    pushi 1
    add
    store 1
    jmp loop
done:
    pushin 1
    load 0
    eq
    jz bad                  ; first half must be h
    load 0
    pushi 0x0FFB10C5
    xor
    pushi 0x01000193
    mul
    pushin 2
    eq                      ; 1 if the second half is right
    halt
bad:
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
    code = assemble(CHECK)
    open('check.bin', 'wb').write(code)
    open('check_sealed.bin', 'wb').write(seal(code, int(sys.argv[1], 0) if len(sys.argv) > 1 else 0xC0FFEE))
    print('%d bytes of bytecode. kestrel: %08X-%08X' % ((len(code),) + right_serial('kestrel')))
