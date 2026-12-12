# Proof for mission "Follow the data" (maze64.exe, a console program; Frida 17 in the lab VM).
# 1. the block counter: same input twice = same count; the right length and each right character raise it
# 2. the side channel driver recovers the code, and the real program accepts it
import sys, os, subprocess, time
from hidden import *
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.join(HERE, '..', 'tools')
EXE = os.path.join(BIN, 'maze64.exe'); OUT = os.path.expanduser('~'); b = open(EXE, 'rb').read()
log = open(os.path.join(OUT, 'zf_maze64_runs.txt'), 'w', newline='\n')
def say(s): print('   ' + s); log.write(s + '\n')
def real(code): r = subprocess.run([EXE, code], capture_output=True, text=True); return r.returncode, r.stdout.strip().split('\n')[-1]
sys.argv = ['x', EXE]; src = open(os.path.join(TOOLS, 'maze_sidechannel.py')).read().split('# 1. the length')[0]
ns = {'__file__': os.path.join(TOOLS, 'maze_sidechannel.py')}; exec(compile(src, 'maze_sidechannel.py', 'exec'), ns); blocks = ns['blocks']
n = 0
for code in ('AAAA', 'AAAA', 'AAAAAAAAA', 'AAAAAAAAA', 'GAAAAAAAA', 'GHAAAAAAA', 'GH0AAAAAA', 'GH0STW1RA', 'GH0STW1RE', 'ZZZZZZZZZ', 'G........'):
    say('blocks("%s") = %d' % (code, blocks(code))); n += 1
t = time.time()
r = subprocess.run([sys.executable, os.path.join(TOOLS, 'maze_sidechannel.py'), EXE], capture_output=True, text=True)
out = (r.stdout + r.stderr).strip().split('\n'); n += 1
log.write('## python maze_sidechannel.py maze64.exe\n' + '\n'.join(out) + '\n'); print('\n'.join('   ' + l for l in out)); print('   %d s' % (time.time() - t))
assert out[-1].startswith('code GH0STW1RE after '), out[-1]
rc, last = real('GH0STW1RE'); n += 1; assert rc == 0 and last == 'Access granted. Welcome back.'
rc, last = real('GH0STW1RX'); n += 1; assert rc == 1 and last == 'Access denied.'
rc, last = real('gh0stw1re'); n += 1; assert rc == 1
log.close(); cleanup(); print('all good: %d runs' % n)
