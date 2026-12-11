# Everything trigger64 (mission "Triggers") needs besides its C source:
#   python trig_gen.py      writes src/trigger64_trigs.h, bin/workload.txt and bin/short.txt
# Also the model in Python: the vendor's keygen, the calculator, the session digest.
#
# The protection. A licence is 16 bytes, made from a 16-byte hash of the name. The program never checks
# the whole licence. One visible check at start looks at one byte. Fifty triggers, spread over the
# calculator's operations, each test one small relation between licence bytes and name-hash bytes,
# and only now and then (every n-th use of an operation once it has been used a few times, or late in a session).
# A trigger that fails changes the result it stands next to, silently.
import os, random

HERE = os.path.dirname(os.path.abspath(__file__))
M = 0xFFFFFFFF
OPS = ['num', '+', '-', '*', '/', '%', 'neg', 'dup', 'swap', 'sum', 'max', 'min', 'sto', 'rcl']
C = [0x3A, 0xC5, 0x71, 0x0E, 0x9B, 0x26, 0xD4, 0x58, 0xE3, 0x1F, 0x86, 0x4D, 0xB0, 0x67, 0xFA, 0x29]
N_TRIG = 50


def rol8(v, n):
    return ((v << n) | (v >> (8 - n))) & 0xFF


def name_hash(name):
    """16 bytes from a name"""
    s, out = 0x811C9DC5, []
    data = name.encode('latin-1')
    for i in range(16):
        for b in data:
            s = ((s ^ b) * 0x01000193) & M
        s = ((s ^ i) * 0x01000193) & M
        out.append((s >> 13) & 0xFF)
    return out


def expected(nh, i):
    """what licence byte i must be"""
    return rol8(nh[i], 3) ^ nh[(i * 7 + 5) % 16] ^ C[i]


def keygen(name):
    """the vendor's keygen: the licence text for a name"""
    key = bytes(expected(name_hash(name), i) for i in range(16)).hex().upper()
    return '-'.join(key[i:i + 8] for i in range(0, 32, 8))


def triggers(seed='blinksoft-triggers'):
    """(operation, kind, a, b, condition, effect) for each of the fifty triggers"""
    rnd = random.Random(seed)
    out = []
    for j in range(N_TRIG):
        op = j % len(OPS) if j < 42 else rnd.randrange(len(OPS))
        kind = j % 3                                   # 0: one byte, 1: xor of two, 2: sum of two
        a = j % 16
        b = (a + 1 + rnd.randrange(15)) % 16
        if j % 5 == 4:
            cond = ('late', 40 + rnd.randrange(260), rnd.randrange(2))
        else:
            p = 2 + rnd.randrange(8)
            cond = ('nth', p, rnd.randrange(p), 5 + rnd.randrange(20))
        out.append((op, kind, a, b, cond, 1 + rnd.randrange(250)))
    return out


def c_expected(i):
    return '(u8)(ROL3(NH[%d]) ^ NH[%d] ^ 0x%02X)' % (i, (i * 7 + 5) % 16, C[i])


def header():
    per_op = {i: [] for i in range(len(OPS))}
    for j, (op, kind, a, b, cond, fx) in enumerate(triggers()):
        if cond[0] == 'nth':
            when = 'n_op[%d] >= %d && n_op[%d] %% %d == %d' % (op, cond[3], op, cond[1], cond[2])
        else:
            when = 'total > %d && (n_op[%d] & 1) == %d' % (cond[1], op, cond[2])
        if kind == 0:
            rel = 'KEY[%d] == %s' % (a, c_expected(a))
        elif kind == 1:
            rel = '(u8)(KEY[%d] ^ KEY[%d]) == (u8)(%s ^ %s)' % (a, b, c_expected(a), c_expected(b))
        else:
            rel = '(u8)(KEY[%d] + KEY[%d]) == (u8)(%s + %s)' % (a, b, c_expected(a), c_expected(b))
        per_op[op].append('    if (%s) { SEEN(%d); if (!(%s)) v += %d; } \\' % (when, j, rel, fx))
    text = '/* written by trig_gen.py: the fifty triggers, grouped by the operation they sit in */\n'
    for op in range(len(OPS)):
        text += '#define TRIGS_%d(v) do { \\\n%s\n} while (0)\n' % (op, '\n'.join(per_op[op]))
    return text


def workload(seed, count):
    """a session for the calculator that never underflows the stack"""
    rnd = random.Random(seed)
    depth, out = 0, []
    while len(out) < count:
        op = rnd.choice(OPS)
        need = {'num': 0, 'neg': 1, 'dup': 1, 'sto': 1, 'rcl': 0, 'sum': 1}.get(op, 2)
        if depth < need or (depth > 40 and op in ('num', 'dup', 'rcl')):
            op = 'num' if depth < need else 'sum'
        if op == 'num':
            out.append(str(rnd.randrange(1, 100000)))
            depth += 1
        elif op in ('sto', 'rcl'):
            out.append('%s%d' % (op, rnd.randrange(8)))
            depth += 1 if op == 'rcl' else -1
        else:
            out.append(op)
            depth += {'dup': 1, 'neg': 0, 'swap': 0, 'sum': 1 - depth}.get(op, -1)
    return out


def run(tokens, name):
    """the calculator with a genuine licence: returns the session digest"""
    stk, mem, d = [], [0] * 8, 0x811C9DC5
    for t in tokens:
        if t[0].isdigit():
            v = int(t) & M
        elif t.startswith('sto'):
            v = stk[-1]
            mem[int(t[3])] = v
            stk.pop()
        elif t.startswith('rcl'):
            v = mem[int(t[3])]
        elif t == 'neg':
            v = -stk.pop() & M
        elif t == 'dup':
            v = stk[-1]
        elif t == 'swap':
            b, a = stk.pop(), stk.pop()
            stk.append(b)
            v = a
        elif t == 'sum':
            v = sum(stk) & M
            stk.clear()
        else:
            b, a = stk.pop(), stk.pop()
            v = {'+': a + b, '-': a - b, '*': a * b, '/': a // b if b else 0, '%': a % b if b else 0,
                 'max': max(a, b), 'min': min(a, b)}[t] & M
        if not t.startswith('sto'):
            stk.append(v)
        d = ((d ^ v) * 0x01000193) & M
    return finish(d, name)


def finish(d, name):
    for b in name.encode('latin-1'):
        d = ((d ^ b) * 0x01000193) & M
    return '%08X' % d


WORKLOAD = workload('offby1-workload', 900)
SHORT = ['12', '30', '+', '7', '*', 'dup', '5', '-', 'swap', 'max', '100', 'min']

if __name__ == '__main__':
    open(os.path.join(HERE, 'src', 'trigger64_trigs.h'), 'w', newline='\n').write(header())
    os.makedirs(os.path.join(HERE, 'bin'), exist_ok=True)
    open(os.path.join(HERE, 'bin', 'workload.txt'), 'w', newline='\r\n').write('\n'.join(' '.join(WORKLOAD[i:i + 12]) for i in range(0, len(WORKLOAD), 12)) + '\n')
    open(os.path.join(HERE, 'bin', 'short.txt'), 'w', newline='\r\n').write(' '.join(SHORT) + '\n')
    print('kestrel', keygen('kestrel'), 'digest', run(WORKLOAD, 'kestrel'), 'short', run(SHORT, 'kestrel'))
