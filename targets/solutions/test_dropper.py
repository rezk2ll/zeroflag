# Proof for the mission "Sample from the wild" (dropper64.exe: no window, no output; lab VM, Frida 17, YARA 4.5).
#  1. what the sample does, by exit code: no stage-2 file -> 3; file starting with BLNK -> 4; other file -> 5;
#     mutex already taken -> 0. It leaves no file behind and the stage-2 file is unchanged.
#  2. triage.py on the packed file
#  3. sample_trace.js: the imports the stub resolves, the three calls, the dump; the dump has the code of the
#     build before packing and the config in clear; no network DLL is among the imports
#  4. dump_dis.py on the RC4 function; sample_config.py on the file on disk gives the same config
#  5. the YARA rules: which rule hits which file
import ctypes, glob, os, shutil, subprocess, sys, tempfile, time
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.join(HERE, '..', 'tools'); BIN = os.path.join(HERE, '..', '..', 'public', 'bin')
sys.path.insert(0, os.path.join(HERE, '..'))
import dropper_gen as g
import frida
OUT = os.path.expanduser('~'); T = tempfile.mkdtemp()
log = open(os.path.join(OUT, 'zf_dropper_runs.txt'), 'w', newline='\n')
def say(title, lines):
    log.write('## %s\n%s\n' % (title, '\n'.join(lines))); print('   ## ' + title); print('\n'.join('      ' + l for l in lines[:16]))
exe = os.path.join(T, 'dropper64.exe'); shutil.copy(os.path.join(BIN, 'dropper64.exe'), exe)
stage2 = os.path.join(os.environ['TEMP'], 'blnk_stage2.bin')
assert not os.path.exists(stage2)
n = 0
def run():
    global n; n += 1
    return subprocess.run([exe], cwd=T, capture_output=True, timeout=30).returncode
res = []
before = sorted(os.listdir(T))
res.append('no %TEMP%\\blnk_stage2.bin: exit code ' + str(run()))
open(stage2, 'wb').write(b'BLNKxxxxxxxx'); res.append('blnk_stage2.bin starts with BLNK: exit code ' + str(run()))
open(stage2, 'wb').write(b'MZ\x90\x00junk'); res.append('blnk_stage2.bin starts with MZ: exit code ' + str(run()))
assert open(stage2, 'rb').read() == b'MZ\x90\x00junk'; os.remove(stage2)
k = ctypes.windll.kernel32; k.CreateMutexA.restype = ctypes.c_void_p
h = k.CreateMutexA(None, 1, b'Local\\blnk-0412'); assert h
res.append('mutex Local\\blnk-0412 already taken: exit code ' + str(run()))
k.CloseHandle(ctypes.c_void_p(h))
say('dropper64.exe, four runs', res)
assert [r.split()[-1] for r in res] == ['3', '4', '5', '0'] and sorted(os.listdir(T)) == before and not os.path.exists(stage2)
def tool(name, *args):
    global n; n += 1
    r = subprocess.run([sys.executable, os.path.join(TOOLS, name), *args], cwd=T, capture_output=True, text=True)
    return [l.rstrip() for l in (r.stdout + r.stderr).split('\n') if l.strip()]
tri = tool('triage.py', 'dropper64.exe'); say('python triage.py dropper64.exe', tri)
assert any(l.endswith('<- entry point') and '.lena' in l for l in tri) and 'imports   none: the import directory is empty' in tri
# 3. the trace
got = []
pid = frida.spawn([exe], cwd=T); s = frida.attach(pid)
sc = s.create_script(open(os.path.join(TOOLS, 'sample_trace.js')).read()); sc.set_log_handler(lambda level, text: got.append(text))
gone = []; s.on('detached', lambda *a: gone.append(1))
sc.load(); frida.resume(pid)
for _ in range(100):
    if gone: break
    time.sleep(0.1)
time.sleep(0.5); n += 1
shown = [l.replace(os.environ['TEMP'], '%TEMP%').replace(os.environ['TEMP'].replace('\\', '\\\\'), '%TEMP%') for l in got]
say('frida -f dropper64.exe -l sample_trace.js', shown)
calls = [l for l in got if l.startswith('call')]
assert calls[0] == 'call     CreateMutexA("Local\\\\blnk-0412")' and calls[1] == 'call     ExpandEnvironmentStringsA("%TEMP%\\\\blnk_stage2.bin")', calls
assert calls[2].startswith('call     CreateFileA(') and calls[2].endswith('blnk_stage2.bin", access 80000000, disposition 3)') and len(calls) == 3, calls
imports = open(os.path.join(T, 'sample_imports.txt')).read()
say('sample_imports.txt, the kernel32 line', [l for l in imports.split('\n') if l.startswith('kernel32')])
for bad in ('ws2_32', 'wininet', 'winhttp', 'urlmon', 'wsock', 'dnsapi', 'advapi32', 'shell32'): assert bad not in imports.lower(), bad
for name in ('CreateMutexA', 'CreateFileA', 'ExpandEnvironmentStringsA', 'ReadFile', 'GetLastError', 'CloseHandle'): assert name in imports
for bad in ('WriteFile', 'CreateProcess', 'WinExec', 'ShellExecute', 'RegSetValue', 'VirtualAlloc', 'InternetOpen', 'socket', 'URLDownload'): assert bad not in imports, bad
dump = open(os.path.join(T, 'sample_dump.bin'), 'rb').read()
plain = open(os.path.join(BIN, 'dropper64_plain.exe'), 'rb').read(); packed = open(exe, 'rb').read()
assert dump[0x1000:0x1000 + 0xC000] == plain[0x400:0x400 + 0xC000] and packed[0x400:0x1400] != plain[0x400:0x1400]
assert dump[0x14030:0x14030 + len(g.CONFIG)] == g.CONFIG and g.CONFIG not in packed and g.KEY in packed
shutil.copy(os.path.join(T, 'sample_dump.bin'), os.path.join(OUT, 'zf_sample_dump.bin'))
# 4. reading the RC4 and decrypting without running
dis = tool('dump_dis.py', 'sample_dump.bin', '140001150', '48'); say('python dump_dis.py sample_dump.bin 140001150 48', dis)
assert sum(1 for l in dis if 'cmp rax, 0x100' in l) == 2 and any('and r9d, 0xf' in l for l in dis) and any('cmp r8, 0x8a' in l for l in dis)
cfg = tool('sample_config.py', 'dropper64.exe'); say('python sample_config.py dropper64.exe', cfg)
assert cfg == ['key ' + g.KEY.hex(' ')] + g.CONFIG.decode().split('\n')[:-1], cfg
# 5. YARA
others = sorted(f for f in glob.glob(os.path.join(BIN, '*.exe')) if os.path.basename(f) not in ('dropper64.exe', 'dropper64_plain.exe'))
def yara(path):
    r = subprocess.run(['yara64.exe', os.path.join(TOOLS, 'blnk_dropper.yar'), path], capture_output=True, text=True); assert r.returncode == 0, r.stderr
    return sorted(l.split()[0] for l in r.stdout.split('\n') if l.strip())
n += 3
res = ['dropper64.exe (as it arrives): ' + (', '.join(yara(exe)) or 'no rule'),
       'sample_dump.bin (memory): ' + (', '.join(yara(os.path.join(T, 'sample_dump.bin'))) or 'no rule')]
hits = [os.path.basename(f) for f in others if yara(f)]; n += len(others)
res.append('%d other programs from this site, packed ones included: %s' % (len(others), ', '.join(hits) or 'no rule on any of them'))
say('yara64 blnk_dropper.yar FILE', res)
assert res[0].endswith(': BLNK_Dropper_OnDisk') and res[1].endswith(': BLNK_Dropper_OnDisk, BLNK_Dropper_Unpacked') and not hits and len(others) > 40
assert sum(1 for f in others if b'LENACFG!' in open(f, 'rb').read()) >= 3
s = None
log.close(); shutil.rmtree(T, ignore_errors=True); print('all good: %d runs' % n)
