# Proof for the mission "Ring 0 is watching". Run it INSIDE the lab VM, in the folder with ring64.exe and
# peek64.exe, while the BlinkShield driver is running (test-signing on, sc start BlinkShield):
#   python test_ring64.py
import os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ring64_keygen as kg

runs = 0


def run(*args, timeout=60):
    global runs
    runs += 1
    p = subprocess.run(list(args), capture_output=True, timeout=timeout, stdin=subprocess.DEVNULL)
    return p.returncode, p.stdout.decode('latin-1').replace('\r', '').strip().split('\n')


# 1. the keygen against the check in the kernel
for n in ['kestrel', 'offby1', 'mov_eax', 'nfo', 'abc', 'Z' * 31, 'KESTREL']:
    s = kg.serial(n)
    rc, out = run('ring64.exe', n, s)
    assert rc == 0 and out[-1] == 'Registered to %s. Thank you.' % n and 'debugger not seen. (IsDebuggerPresent says no.)' in out[-2], (n, s, out)
    a, b = s.split('-')
    for bad in ('%08X-%s' % (int(a, 16) ^ 1, b), '%s-%08X' % (a, int(b, 16) ^ 1), b + '-' + a, kg.serial(n, True)):
        rc, out = run('ring64.exe', n, bad)
        assert rc == 1 and out[-1] == 'Wrong serial.', (n, bad, out)
assert kg.serial('kestrel') != kg.serial('KESTREL')
assert run('ring64.exe', 'ab', kg.serial('ab'))[0] == 1                       # under three letters: never

# 2. under a debugger the kernel knows, whatever the PEB says, and the key changes
for mode, own in (('dbg', 'yes'), ('dbghide', 'no')):
    rc, out = run('peek64.exe', mode, 'ring64.exe', 'kestrel', kg.serial('kestrel'))
    assert 'Wrong serial.' in out and any('debugger seen. (IsDebuggerPresent says %s.)' % own in l for l in out), (mode, out)
    assert ('debugger: BeingDebugged cleared in the PEB' in out) == (mode == 'dbghide')
    rc, out = run('peek64.exe', mode, 'ring64.exe', 'kestrel', kg.serial('kestrel', True))
    assert 'Registered to kestrel. Thank you.' in out and any('debugger seen' in l for l in out), (mode, out)

# 3. the handle guard: a waiting, protected process; a stranger opens it and tries to read
p = subprocess.Popen(['ring64.exe', 'kestrel', kg.serial('kestrel'), 'wait'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
banner, line = p.stdout.readline(), p.stdout.readline().decode()
pid = line.split('process ')[1].strip(' .\r\n')
assert int(pid) == p.pid
rc, out = run('peek64.exe', pid)
assert out == ['fresh handle: read failed, error 5'], out
rc, out2 = run('peek64.exe', 'attach', pid)
assert out2 == ['attach failed, error 5'], out2
rest = p.communicate(b'\n', timeout=30)[0].decode().replace('\r', '').strip().split('\n')
weak = int(rest[0].split('Shield report: ')[1].split(' ')[0])
assert weak >= 2 and rest[-1] == 'Registered to kestrel. Thank you.', rest

# 4. what the guard does not cover: a handle that existed before the process registered
rc, out = run('peek64.exe', 'run', 'ring64.exe', 'kestrel', kg.serial('kestrel'), 'wait')
assert out == ['handle from birth: read MZ', 'fresh handle: read failed, error 5'], out

# 5. an unprotected process for comparison: reading works
q = subprocess.Popen(['cmd.exe', '/c', 'pause'], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL)
time.sleep(0.5)
rc, out = run('peek64.exe', str(q.pid))
rc, out3 = run('peek64.exe', 'attach', str(q.pid))
q.communicate(b'\n')
assert out3 == ['attach worked'], out3
assert out[0].startswith('fresh handle: read') and 'failed' in out[0] and 'error 299' in out[0] or out == ['fresh handle: read MZ'], out

# 6. the weak half: the verdict travels back to ring 3, and ring 3 can be patched
if os.path.exists('ring64.exe'):
    f = open('ring64.exe', 'rb').read()
    assert f[0x628:0x631] == bytes.fromhex('817DF8DEC00D607558')
    for fix in ('9090', '7500', 'EB00'):
        open('ring64_p.exe', 'wb').write(f[:0x62F] + bytes.fromhex(fix) + f[0x631:])
        rc, out = run('ring64_p.exe', 'kestrel', '11111111-22222222')
        assert rc == 0 and out[-1] == 'Registered to kestrel. Thank you.', (fix, out)
    os.remove('ring64_p.exe')
print('all good: %d runs against the driver; the strangers left %d weakened handles' % (runs, weak))
