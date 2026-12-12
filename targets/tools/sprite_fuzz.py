# usage: python sprite_fuzz.py sprite64.exe hero.bspr [RUNS] [SEED]
# A dumb fuzzer, on purpose: take one good file, damage a few bytes, run the program, look only at how it ended.
# Crashes are sorted by exit code, the first file of each kind is kept, with the bytes that differ from the seed.
import ctypes, os, random, subprocess, sys

target, seed_path = sys.argv[1], sys.argv[2]
runs = int(sys.argv[3]) if len(sys.argv) > 3 else 1500
rng = random.Random(int(sys.argv[4]) if len(sys.argv) > 4 else 1)
seed = open(seed_path, 'rb').read()
ctypes.windll.kernel32.SetErrorMode(0x8003)          # crashes end the program quietly, with the exception as exit code
INTERESTING = [0x00, 0x01, 0x10, 0x20, 0x40, 0x7F, 0x80, 0xFF]
HEADER = 14                                           # this format's header: magic, sizes, mode, colours, palette
NAMES = {0xC0000005: 'access violation', 0xC0000094: 'division by zero', 0xC00000FD: 'stack overflow', 0xC0000409: 'stack check failed'}

buckets = {}
for run in range(1, runs + 1):
    data = bytearray(seed)
    for _ in range(rng.choice((1, 1, 2, 3))):
        where = rng.randrange(HEADER) if rng.random() < 0.5 else rng.randrange(len(data))     # half of the damage goes to the header
        data[where] = rng.choice(INTERESTING) if rng.random() < 0.5 else rng.randrange(256)
    open('fuzz_case.bspr', 'wb').write(data)
    try:
        code = subprocess.run([target, 'fuzz_case.bspr'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10).returncode & 0xFFFFFFFF
    except subprocess.TimeoutExpired:
        code = 0xFFFFFFFF                             # a hang is a finding too
    if code < 0x80000000: continue                    # ended by itself: not interesting
    if code not in buckets:
        buckets[code] = [0, run, bytes(data)]
        open('crash_%08X.bspr' % code, 'wb').write(data)
    buckets[code][0] += 1
os.remove('fuzz_case.bspr')

print('%d runs, %d crashes, %d kinds' % (runs, sum(b[0] for b in buckets.values()), len(buckets)))
for code in sorted(buckets):
    count, first, data = buckets[code]
    print('%08X %s: %d of the runs, first in run %d, kept as crash_%08X.bspr' % (code, NAMES.get(code, 'hang' if code == 0xFFFFFFFF else '?'), count, first, code))
    for i in range(len(seed)):
        if data[i] != seed[i]: print('    offset %02X: %02X -> %02X' % (i, seed[i], data[i]))
