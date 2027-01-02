# usage: python maze_sidechannel.py maze64.exe      (pip install frida-tools; maze_count.js next to this file)
# Recovers the code of Maze 64 without reading any of its code: it only counts executed blocks.
# A check that leaves at the first wrong character runs a little longer for every right one.
import os, sys, threading, frida

EXE = os.path.abspath(sys.argv[1])
JS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'maze_count.js')).read()
ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
runs = 0

def blocks(code):
    """start the program with this code under Frida and return the block count maze_count.js reports"""
    global runs; runs += 1
    got, done = [], threading.Event()
    pid = frida.spawn([EXE, code], stdio='pipe')
    session = frida.attach(pid)
    script = session.create_script(JS)
    def log(level, text):
        if text.startswith('blocks '): got.append(int(text.split()[1])); done.set()
    script.set_log_handler(log)
    script.load(); frida.resume(pid); done.wait(20)
    try: frida.kill(pid)
    except frida.ProcessNotFoundError: pass
    return got[0]

# 1. the length. Longer input always means more blocks (the copy loops run longer), so the count itself says
#    nothing: look at the steps. One length gains more than its neighbours: there the check went further
by_length = {n: blocks('A' * n) for n in range(1, 17)}
print('blocks by length:', ' '.join('%d:%d' % kv for kv in by_length.items()))
steps = {n: by_length[n] - by_length[n - 1] for n in range(2, 17)}
print('gained per extra character:', ' '.join('%d:+%d' % kv for kv in steps.items()))
length = max(steps, key=steps.get)
print('length', length)

# 2. one position at a time: the character that makes the count jump is right
code = ''
for pos in range(length):
    base = None
    for ch in ALPHABET:
        n = blocks((code + ch).ljust(length, '.'))
        if base is None: base = n; first = ch; continue
        if n != base:                            # this one differs from the first try: one of the two is right
            code += ch if n > base else first; break
    else: sys.exit('no character stands out at position %d' % pos)
    print('%-*s  %d blocks' % (length, code, max(n, base)))
print('code %s after %d runs' % (code, runs))
