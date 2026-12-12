# Proof for the mission "Write the protector" (greets64.exe, console; the crash runs are why this lives in the lab VM).
#  1. protector.py with six key/step pairs: every protected file runs and answers like the original; the member code
#     is readable in the original file and in none of the protected ones
#  2. leave out one TODO at a time: no writable flag -> access violation; TLS callbacks left in -> recorded per key
#  3. the skeleton as shipped stops at TODO 1
#  4. crew_attack.py gets key and step of all six from the bytes alone, and its output has the original code and runs
#  5. step 0 (a plain one-byte XOR): the attack does not care
import ctypes, os, shutil, struct, subprocess, sys, tempfile
ctypes.windll.kernel32.SetErrorMode(0x8003)                 # a crashing child reports through its exit code, no dialog
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.join(HERE, '..', 'tools'); BIN = os.path.join(HERE, '..', '..', 'public', 'bin')
OUT = os.path.expanduser('~'); T = tempfile.mkdtemp()
log = open(os.path.join(OUT, 'zf_protector_runs.txt'), 'w', newline='\n')
def say(title, lines):
    log.write('## %s\n%s\n' % (title, '\n'.join(lines))); print('   ## ' + title); print('\n'.join('      ' + l for l in lines[:12]))
orig = open(os.path.join(BIN, 'greets64.exe'), 'rb').read()
shutil.copy(os.path.join(BIN, 'greets64.exe'), os.path.join(T, 'greets64.exe'))
n = 0
def tool(name, *args):
    r = subprocess.run([sys.executable, os.path.join(TOOLS, name), *args], cwd=T, capture_output=True, text=True)
    return [l.rstrip() for l in (r.stdout + r.stderr).split('\n') if l.strip()]
def run(exe, code):
    global n; n += 1
    r = subprocess.run([os.path.join(T, exe), code], cwd=T, capture_output=True, timeout=30, creationflags=0x08000000)
    return r.returncode & 0xFFFFFFFF, [l.rstrip() for l in r.stdout.decode('latin-1').replace('\r', '').split('\n') if l.strip()]
GOOD = (0, ['Greets 64 - OFFBY1 internal', 'greets fly out to: kestrel, mov_eax, patchwork, and everyone who still reads the nfo.'])
BAD = (1, ['Greets 64 - OFFBY1 internal', 'members only.'])
assert run('greets64.exe', '0FFBY1-K') == GOOD and run('greets64.exe', 'nope') == BAD
say('greets64.exe 0FFBY1-K', GOOD[1]); say('greets64.exe nope', BAD[1])
assert orig.count(b'0FFBY1-K') == 1 and orig.find(b'0FFBY1-K') == 0x490
PAIRS = [(0xA7, 0x1D), (0x51, 0x0F), (0x00, 0x01), (0xFF, 0xFF), (0x3C, 0x80), (0x12, 0x07)]
for key, step in PAIRS:
    name = 'p_%02X_%02X.exe' % (key, step)
    out = tool('protector.py', 'greets64.exe', name, '%02X' % key, '%02X' % step)
    if (key, step) == PAIRS[0]: say('python protector.py greets64.exe %s %02X %02X' % (name, key, step), out)
    assert out == ['%s: code 140001000..14000DB16 encrypted with key %02X step %02X, stub at 140018000, old entry point 140001480' % (name, key, step)], out
    data = open(os.path.join(T, name), 'rb').read()
    assert b'0FFBY1-K' not in data and len(data) == len(orig) + 0x200
    assert b'greets fly out to' in data                   # the texts are data, and data is not touched
    assert run(name, '0FFBY1-K') == GOOD and run(name, 'nope') == BAD and run(name, '0FFBY1-L') == BAD
ref = open(os.path.join(T, 'p_A7_1D.exe'), 'rb').read()
say('p_A7_1D.exe 0FFBY1-K', run('p_A7_1D.exe', '0FFBY1-K')[1])
shutil.copy(os.path.join(T, 'p_A7_1D.exe'), os.path.join(OUT, 'zf_protected.exe'))
# 2. one TODO left out
v = bytearray(ref); struct.pack_into('<I', v, 0x78 + 24 + 240 + 36, 0x60000020); open(os.path.join(T, 'no_write.exe'), 'wb').write(v)
rc, out = run('no_write.exe', '0FFBY1-K'); say('the same file with the code section not writable', ['exit code %08X' % rc] + out)
assert rc == 0xC0000005 and out == []
pe = struct.unpack_from('<I', orig, 0x3C)[0]; assert pe == 0x78, hex(pe)
src = open(os.path.join(TOOLS, 'protector.py')).read()
a = "    if callbacks: struct.pack_into('<Q', b, offset_of(callbacks - base), 0)\n"; assert a in src
open(os.path.join(T, 'protector_no_tls.py'), 'w').write(src.replace(a, ''))
res = []
for key, step in PAIRS + [(0xC3, 0x00), (0xCC, 0x00), (0x90, 0x33), (0xE8, 0x01)]:
    r = subprocess.run([sys.executable, 'protector_no_tls.py', 'greets64.exe', 'no_tls.exe', '%02X' % key, '%02X' % step], cwd=T, capture_output=True, text=True); assert r.returncode == 0, r.stderr
    rc, out = run('no_tls.exe', '0FFBY1-K')
    res.append('key %02X step %02X: exit code %08X, %s' % (key, step, rc, 'greets printed' if (rc, out) == GOOD else 'printed %d lines' % len(out)))
say('protected with the TLS callbacks left in, ten keys', res)
# 3. the skeleton
out = tool('protector_skeleton.py', 'greets64.exe', 's.exe'); n += 1; say('python protector_skeleton.py greets64.exe s.exe', out)
assert out == ["TODO 1: encrypt b[text['raw']] .. + size"] and not os.path.exists(os.path.join(T, 's.exe'))
# 4 + 5. the attack
for key, step in PAIRS + [(0x5A, 0x00)]:
    name = 'p_%02X_%02X.exe' % (key, step)
    if step == 0: tool('protector.py', 'greets64.exe', name, '%02X' % key, '00')
    out = tool('crew_attack.py', name, 'u.exe'); n += 1
    if (key, step) in (PAIRS[0], (0x5A, 0)): say('python crew_attack.py %s u.exe' % name, out)
    assert out[0].startswith('key %02X step %02X (' % (key, step)) and out[1:] == ['entry point back to 140001480', 'wrote u.exe'], out
    got = open(os.path.join(T, 'u.exe'), 'rb').read()
    assert got[0x400:0xD000] == orig[0x400:0xD000] and b'0FFBY1-K' in got
    assert run('u.exe', '0FFBY1-K') == GOOD and run('u.exe', 'nope') == BAD
log.close(); shutil.rmtree(T, ignore_errors=True); print('all good: %d runs' % n)
