# Proof for mission "Let the solver do it" (tumbler64.exe, a console program).
# Runs on the host, not in the lab VM: the solvers live in a WSL venv (z3-solver 5.3.3, angr 10.0.6), and the
# program is a console program without a window. Usage:  python -I test_tumbler64.py   (from targets/solutions)
# Each key the scripts in targets/tools find is given to the real program.
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
EXE = os.path.join(ROOT, 'public', 'bin', 'tumbler64.exe')
WROOT = '/mnt/' + ROOT[0].lower() + ROOT[2:].replace('\\', '/')
PY = os.environ.get('ZF_WSL_PYTHON', '/home/rezk2ll/ctf/.venv/bin/python')
log = open(os.path.join(ROOT, 'tests', 'fixtures', 'tumbler', 'runs.txt'), 'w', newline='\n')
def tool(script, *args):
    cmd = "cd '%s' && %s targets/tools/%s %s" % (WROOT, PY, script, ' '.join("'%s'" % a for a in args))
    r = subprocess.run(['wsl', '-e', 'bash', '-lc', cmd], capture_output=True, text=True)
    out = [l.rstrip() for l in (r.stdout + r.stderr).replace('\r', '').split('\n') if l.strip()]
    shown = ' '.join(('"%s"' % a if ' ' in a else a) for a in args).replace('public/bin/', '')
    log.write('> python %s %s\n%s\n' % (script, shown, '\n'.join(out))); print('   %s %s -> %s' % (script, shown, out)); return out
def real(name, key):
    r = subprocess.run([EXE, name, key], capture_output=True, text=True); return r.returncode, r.stdout.strip().split('\n')[-1]
n = 0; keys = {}
for name in ('kestrel', 'mov_eax', 'patchwork', 'Lena', 'Off By One', 'a'):
    out = tool('tumbler_z3.py', name); assert len(out) == 2 and out[1] == 'and it is the only one', out
    keys[name] = out[0]; rc, last = real(name, out[0]); n += 1; print('      the program: %d %s' % (rc, last))
    assert rc == 0 and last == 'Key accepted. Licensed to %s.' % name
for name in ('kestrel', 'Off By One', 'Lena'):
    out = tool('tumbler_angr.py', 'public/bin/tumbler64.exe', name); n += 1
    assert out == ['paths that reached the ret: 1', keys[name]], out
assert real('KESTREL', keys['kestrel'])[0] == 0 and real('k e s t r e l', keys['kestrel'])[0] == 0; n += 2    # capitals, spaces skipped
assert real('kestrel', keys['kestrel'].lower())[0] == 0; n += 1
rc, last = real('kestrel', keys['mov_eax']); n += 1; assert rc == 1 and last == 'Invalid key.'
rc, last = real('kestrel', 'nonsense'); n += 1; assert rc == 2 and last == 'A key looks like XXXXXXXX-XXXXXXXX.'
# the trap: >> on a Z3 bit-vector is the signed shift
out = tool('tumbler_z3.py', 'kestrel', '--signed-shift'); assert out[0] != keys['kestrel'] and len(out[0]) == 17
rc, last = real('kestrel', out[0]); n += 1; print('      the program: %d %s' % (rc, last)); assert rc == 1 and last == 'Invalid key.'
# the lazy way: angr from main(). Its stand-in for strtoul never writes the end pointer, so every path dies
out = tool('tumbler_angr_main.py', 'public/bin/tumbler64.exe', 'kestrel', '60'); n += 1
assert out[-1] == 'no key after 0 s' and '0 paths alive, 19 given up' in out[-2], out
log.close(); print('all good: %d runs' % n)
