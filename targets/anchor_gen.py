# Everything anchor64 (mission "Denuvo-style: bound to the machine") needs besides its C source:
#   python anchor_gen.py        writes src/anchor64_code.h, bin/blinknote.lic and bin/kestrel_box.txt
# Also the model of the protection in Python: the fingerprint hashes, the licence, the export code.
#
# How the protection works. The program reads six things from the machine and hashes each one.
# The licence (signed with the vendor's RSA key) holds six numbers e[i] = k[i] ^ hash[i]. The six keys k
# are in no file: k[0] decrypts the bytecode, k[1] the status text, k[2..5] are constants of the export maths.
# On another machine the hashes differ, the keys come out wrong, and the program runs on garbage.
import os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rsa_keys

HERE = os.path.dirname(os.path.abspath(__file__))
M = 0xFFFFFFFF
KEYS = [0x4B1D0FF5, 0xC0DEBA5E, 0x0FFB1A5E, 0x5EEDFACE, 0x7A11B0A7, 0x1CEB00DA]      # k[0..5]: only the vendor knows them
SEEDS = [0x811C9DC5, 0x1F3D5B79, 0x9747B28C, 0x2545F491, 0x5BD1E995]                # one per fingerprint source
STATUS = b'Machine verified. Pro features unlocked.'
CODE_LEN = 128

# the machine the licence was sold for
KESTREL = {
    'vendor': b'GenuineIntel', 'cpu': 0x000906EA, 'volume': 0x7C3A91E4, 'computer': b'KESTREL-PC',
    'build': 19045, 'major': 10, 'minor': 0, 'processors': 12,
}


def rol(v, n):
    n &= 31
    return ((v << n) | (v >> ((32 - n) & 31))) & M if n else v & M


def mix(seed, data):
    s = seed
    for b in data:
        s = ((s ^ b) * 0x01000193) & M
    return s ^ (s >> 15)


def hashes(box):
    """the five fingerprint hashes and the late value, as the program computes them"""
    v = box['vendor']                                   # cpuid leaf 0 returns the vendor as EBX, EDX, ECX
    return [
        mix(SEEDS[0], v + struct.pack('<I', box['cpu'])),
        mix(SEEDS[1], struct.pack('<I', box['volume'])),
        mix(SEEDS[2], box['computer']),
        mix(SEEDS[3], struct.pack('<III', box['build'], box['major'], box['minor'])),
        mix(SEEDS[4], struct.pack('<II', box['processors'], box['build'] & 0xFFFF)),
        ((box['build'] * 0x9E3779B1) & M) ^ rol(box['cpu'], 13),
    ]


def stream(seed, n):
    x, out = seed, bytearray()
    for _ in range(n):
        x ^= (x << 13) & M
        x ^= x >> 17
        x ^= (x << 5) & M
        out.append(x & 0xFF)
    return bytes(out)


def xor(a, b):
    return bytes(p ^ q for p, q in zip(a, b))


# --- the virtual CPU: a stack machine, opcode = low 4 bits of a byte -------------------------------
OPS = ['halt', 'pushi', 'pushin', 'ldb', 'add', 'xor', 'mul', 'rol', 'load', 'store', 'jnz', 'sub', 'dup', 'drop', 'nop', 'swap']
PROGRAM = '''
    pushin 1
    store 0             ; r0 = k[2]
    pushi 0
    store 1             ; r1 = i
loop:
    load 0
    load 1
    ldb                 ; a letter of the word
    xor
    pushi 0x01000193
    mul
    pushin 2
    add
    rol 5
    store 0
    load 1
    pushi 1
    add
    dup
    store 1
    pushin 0
    sub
    jnz loop
    load 0
    pushin 2
    rol 11
    xor
    halt
'''


def assemble(text=PROGRAM):
    lines = [l.split(';')[0].split() for l in text.splitlines()]
    lines = [l for l in lines if l]
    size = {'pushi': 5, 'pushin': 2, 'rol': 2, 'load': 2, 'store': 2, 'jnz': 2}
    labels, pc = {}, 0
    for l in lines:
        if l[0].endswith(':'):
            labels[l[0][:-1]] = pc
        else:
            pc += size.get(l[0], 1)
    out = bytearray()
    for l in lines:
        if l[0].endswith(':'):
            continue
        out.append(OPS.index(l[0]) | (0xA0 if len(out) % 2 else 0x50))      # the high four bits are noise
        if l[0] == 'pushi':
            out += struct.pack('<I', int(l[1], 0))
        elif l[0] == 'jnz':
            out.append(labels[l[1]])                                         # absolute target
        elif l[0] in size:
            out.append(int(l[1], 0))
    assert len(out) <= CODE_LEN
    return bytes(out) + bytes((i * 37 + 11) & 0xFF for i in range(CODE_LEN - len(out)))


def vm(code, word, k2, k3, budget=4096):
    stk, r, pc, inp = [], [0, 0, 0, 0], 0, [len(word), k2, k3]
    pop = lambda: stk.pop() if stk else 0
    for _ in range(budget):
        op = OPS[code[pc & 127] & 15]
        pc += 1
        arg = code[pc & 127]
        if op == 'halt':
            return pop()
        if op == 'pushi':
            stk.append(struct.unpack('<I', bytes(code[(pc + i) & 127] for i in range(4)))[0]); pc += 4
        elif op == 'pushin':
            stk.append(inp[arg % 3]); pc += 1
        elif op == 'ldb':
            i = pop() & 31
            stk.append(word[i] if i < len(word) else 0)
        elif op in ('add', 'xor', 'mul', 'sub'):
            b, a = pop(), pop()
            stk.append({'add': a + b, 'xor': a ^ b, 'mul': a * b, 'sub': a - b}[op] & M)
        elif op == 'rol':
            stk.append(rol(pop(), arg)); pc += 1
        elif op == 'load':
            stk.append(r[arg & 3]); pc += 1
        elif op == 'store':
            r[arg & 3] = pop(); pc += 1
        elif op == 'jnz':
            pc = arg if pop() else pc + 1
        elif op == 'dup':
            a = pop(); stk += [a, a]
        elif op == 'drop':
            pop()
        elif op == 'swap':
            b, a = pop(), pop(); stk += [b, a]
        stk = stk[-16:]
    return 0


def export(word, keys=KEYS):
    """the export code the program prints for a word when all six keys are right"""
    code = xor(xor(assemble(), stream(KEYS[0], CODE_LEN)), stream(keys[0], CODE_LEN))
    v = vm(code, word.encode('latin-1')[:32], keys[2], keys[3])
    a = v ^ keys[4]
    b = ((rol(v, 9) + keys[5]) * 0x85EBCA6B) & M
    b ^= b >> 13
    return '%08X-%08X' % (a, b)


def status(keys=KEYS):
    return xor(xor(STATUS, stream(KEYS[1], len(STATUS))), stream(keys[1], len(STATUS)))


def licence(name, h, key=rsa_keys.VENDOR):
    """the 128 bytes of blinknote.lic for a name and the six hashes of a machine"""
    payload = b'BN5\0' + struct.pack('<6I', *[k ^ x for k, x in zip(KEYS, h)]) + name.encode('latin-1')
    block = b'\x00\x01' + b'\xff' * (125 - len(payload)) + b'\x00' + payload
    return pow(int.from_bytes(block, 'big'), key[1], key[0]).to_bytes(128, 'big')


def read_licence(data, n=rsa_keys.VENDOR[0]):
    """what anybody can read from a licence with the public key: the six e values and the name"""
    block = pow(int.from_bytes(data, 'big'), rsa_keys.E, n).to_bytes(128, 'big')
    assert block[:2] == b'\x00\x01'
    i = 2
    while block[i] == 0xFF:
        i += 1
    assert block[i] == 0 and block[i + 1:i + 5] == b'BN5\0'
    return list(struct.unpack_from('<6I', block, i + 5)), block[i + 29:].decode('latin-1')


def carray(name, data):
    rows = [', '.join('0x%02X' % b for b in data[i:i + 12]) for i in range(0, len(data), 12)]
    return 'static const unsigned char %s[%d] = {\n    %s,\n};\n' % (name, len(data), ',\n    '.join(rows))


BOX_TEXT = '''fpdump 1.0 / OFFBY1
box of: kestrel

cpu vendor      {vendor}
cpu signature   {cpu:08X}        (cpuid leaf 1, EAX)
volume serial   {volume:08X}        (drive C:)
computer name   {computer}
windows build   {build}           (hex {build:X})
windows version {major}.{minor}
processors      {processors}
'''

if __name__ == '__main__':
    with open(os.path.join(HERE, 'src', 'anchor64_code.h'), 'w', newline='\n') as f:
        f.write('/* written by anchor_gen.py: the bytecode and the status text, both encrypted with keys that only a licence holds */\n')
        f.write(carray('vm_code', xor(assemble(), stream(KEYS[0], CODE_LEN))))
        f.write(carray('status_enc', xor(STATUS, stream(KEYS[1], len(STATUS)))))
    os.makedirs(os.path.join(HERE, 'bin'), exist_ok=True)
    open(os.path.join(HERE, 'bin', 'blinknote.lic'), 'wb').write(licence('kestrel', hashes(KESTREL)))
    box = dict(KESTREL, vendor=KESTREL['vendor'].decode(), computer=KESTREL['computer'].decode())
    open(os.path.join(HERE, 'bin', 'kestrel_box.txt'), 'w', newline='\r\n').write(BOX_TEXT.format(**box))
    print('hashes', ' '.join('%08X' % x for x in hashes(KESTREL)))
    print('export hello', export('hello'))
