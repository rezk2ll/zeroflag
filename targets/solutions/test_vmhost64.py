# Proof for the mission "Build a VM": the host program and the Python reference are the same machine.
#   python test_vmhost64.py ../bin/vmhost64.exe
# Also writes offvm_vectors.json, which tests/missions.test.ts uses to hold the site's own VM to the same answers.
import json, os, random, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import offvm as vm

exe = os.path.abspath(sys.argv[1])
tmp = tempfile.mkdtemp()
prog = os.path.join(tmp, 'p.bin')
runs = 0


def host(data, name, a, b):
    global runs
    runs += 1
    open(prog, 'wb').write(data)
    out = subprocess.run([exe, name, '%08X-%08X' % (a, b), prog], capture_output=True, timeout=60).stdout.decode('latin-1').strip()
    return out


def model(data, name, a, b):
    try:
        r = vm.run(vm.load(data), name.encode('latin-1'), a, b)
        return 'halt %08X: %s' % (r, 'accepted' if r == 1 else 'rejected')
    except vm.VmError as e:
        return 'vm error: %s' % e


rnd = random.Random(2026)
NAMES = ['kestrel', 'mov_eax', 'patchwork', 'abc', 'OFFBY1', 'a-much-longer-name-for-the-loop', 'x']
vectors = []

# 1. the reference check program: right serials accepted, wrong ones rejected, plain and sealed
code = vm.assemble(vm.CHECK)
assert len(code) == 83 and vm.right_serial('kestrel') == (0xB726B85B, 0xA2F070BA), (len(code), ['%08X' % v for v in vm.right_serial('kestrel')])
for seed in (None, 1, 0xC0FFEE, 0xFFFFFFFF):
    data = code if seed is None else vm.seal(code, seed)
    assert seed is None or vm.unseal(data) == code
    for name in NAMES:
        a, b = vm.right_serial(name)
        for aa, bb, want in ((a, b, 'accepted'), (a ^ 1, b, 'rejected'), (a, (b + 1) & vm.M, 'rejected'), (b, a, 'rejected'), (0, 0, 'rejected')):
            out = host(data, name, aa, bb)
            assert out == model(data, name, aa, bb) and out.endswith(want), (seed, name, out)
            if seed in (None, 0xC0FFEE) and name in ('kestrel', 'x'):
                vectors.append({'code': data.hex(), 'name': name, 'a': aa, 'b': bb, 'out': out})

# 1b. the three test programs of the lesson, and that all sixteen opcodes are used by the lesson's programs
answers = []
used = set()
for text in vm.PUZZLES + [vm.CHECK]:
    c = vm.assemble(text)
    pc = 0
    while pc < len(c):
        used.add(c[pc]); pc += 1 + vm.OPERAND.get(vm.OPS[c[pc]], 0)
for text in vm.PUZZLES:
    out = host(vm.assemble(text), 'kestrel', 0x11111111, 0x22222222)
    assert out == model(vm.assemble(text), 'kestrel', 0x11111111, 0x22222222)
    answers.append(out[5:13])
assert answers == ['01226241', '666666F1', '01EAA853'] and used == set(range(16)), (answers, used)
assert vm.assemble(vm.PUZZLES[0]).hex().upper() == '01341200000110000000070E08080601FF0000000500'
assert host(vm.assemble(vm.CHECK), 'kestrel', 0xB726B85B, 0xA2F070BA) == 'halt 00000001: accepted'
assert vm.opcode_map(0xC0FFEE) != list(range(16))

# 2. differential fuzz: random programs, mostly well-formed, some garbage. Host and model must print the same line.
def random_program():
    out = bytearray()
    for _ in range(rnd.randrange(0, 9)):                         # some values to work with, so programs live longer
        out += bytes([1]) + rnd.getrandbits(32).to_bytes(4, 'little') if rnd.random() < 0.7 else bytes([2, rnd.randrange(3)])
    for _ in range(rnd.randrange(1, 40)):
        op = rnd.randrange(16) if rnd.random() < 0.97 else rnd.randrange(256)
        if op == 0 and rnd.random() < 0.7:
            op = 14 if rnd.random() < 0.3 else 1
        out.append(op)
        n = vm.OPERAND.get(vm.OPS[op], 0) if op < 16 else 0
        if op in (11, 12, 13):
            out += int(rnd.randrange(-12, 12)).to_bytes(2, 'little', signed=True)
        else:
            out += bytes(rnd.randrange(256) for _ in range(n))
    if rnd.random() < 0.8:
        out.append(0)
    return bytes(out)


kinds = {}
for i in range(1200):
    data = random_program()
    if i % 4 == 0:
        try:
            data = vm.seal(data, rnd.getrandbits(32))
        except IndexError:                                       # a program with a bad opcode byte cannot be sealed
            pass
        if i % 16 == 0 and data[:4] == b'OVM1':
            data = data[:rnd.randrange(4, len(data))]           # a damaged container
    name = rnd.choice(NAMES)
    a, b = rnd.getrandbits(32), rnd.getrandbits(32)
    out = host(data, name, a, b)
    assert out == model(data, name, a, b), (data.hex(), name, out, model(data, name, a, b))
    kind = out.split(' at ')[0].split(':')[0] if out.startswith('halt') else out.split(' at ')[0]
    kinds[kind] = kinds.get(kind, 0) + 1
    if i % 12 == 0:
        vectors.append({'code': data.hex(), 'name': name, 'a': a, 'b': b, 'out': out})
assert host(bytes(1100), 'x', 0, 0) == 'vm error: program too long' == model(bytes(1100), 'x', 0, 0)
assert host(b'\x0b\xfd\xff', 'x', 0, 0) == 'vm error: step limit' == model(b'\x0b\xfd\xff', 'x', 0, 0)
vectors.append({'code': '0bfdff', 'name': 'x', 'a': 0, 'b': 0, 'out': 'vm error: step limit'})

json.dump(vectors, open(os.path.join(HERE, 'offvm_vectors.json'), 'w', newline='\n'), indent=0)
shutil.rmtree(tmp, ignore_errors=True)
print('all good: %d runs of the real program, %d vectors written' % (runs, len(vectors)))
halts = sum(v for k, v in kinds.items() if k.startswith('halt'))
print('halted normally: %d' % halts, sorted(((k, v) for k, v in kinds.items() if not k.startswith(('halt', 'vm error: bad opcode'))), key=lambda kv: -kv[1]))
assert halts > 100
