# Proof for mission "Hook it live" (lockbox64.exe, a console program; Frida 17 in the lab VM).
# Every case spawns the real program under Frida with one of the mission's scripts (targets/tools/lockbox_*.js)
# and reads what the program prints and what the script logs.
import sys, os, time, subprocess, threading
import frida
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.join(HERE, '..', 'tools')
EXE = os.path.abspath(os.path.join(HERE, '..', '..', 'public', 'bin', 'lockbox64.exe')); OUT = os.path.expanduser('~')
print('   frida', frida.__version__); assert frida.__version__.startswith('17.')
dev = frida.get_local_device()
def under(script, *args, wait=20):
    """-> (what the program printed, what the script logged, exit code or None)"""
    out, logs, done = [], [], threading.Event()
    def on_output(pid_, fd, data): out.append(data.decode('latin-1'))
    dev.on('output', on_output)
    pid = dev.spawn([EXE, *args], stdio='pipe'); s = dev.attach(pid); code = [None]
    def on_detached(reason, crash): done.set()
    s.on('detached', on_detached)
    if script:
        sc = s.create_script(script if '\n' in script else open(os.path.join(TOOLS, script), encoding='utf-8').read())
        sc.on('message', lambda m, d: logs.append(m.get('payload') if m['type'] == 'send' else 'ERROR ' + str(m.get('description', m))))
        sc.set_log_handler(lambda level, text: logs.append(text))
        sc.load()
    dev.resume(pid); done.wait(wait); time.sleep(0.5); dev.off('output', on_output)
    try: dev.kill(pid)
    except Exception: pass
    return ''.join(out).replace('\r', '').strip().split('\n'), logs
log = open(os.path.join(OUT, 'zf_lockbox64_frida.txt'), 'w', newline='\n')
def show(title, o, l):
    print('   ' + title); log.write('## ' + title + '\n')
    for x in o: print('      program: ' + x); log.write('program: ' + x + '\n')
    for x in l: print('      script:  ' + x); log.write('script: ' + x + '\n')
n = 0
r = subprocess.run([EXE, '58213'], capture_output=True, text=True); n += 1; print('   alone:', r.returncode, r.stdout.strip().split('\n')); assert r.returncode == 2 and 'Your trial ended on 31 December 2024.' in r.stdout
o, l = under(None, '58213'); n += 1; show('under Frida, no script', o, l); assert o[0] == 'Lockbox 64 - Blinksoft' and 'trial ended' in o[1] and len(o) == 2
o, l = under('lockbox_look.js', '00000'); n += 1; show('lockbox_look.js', o, [x for x in l if 'GetLocalTime' not in x] + ['GetLocalTime -> (today)'])
assert l[0] == 'IsDebuggerPresent -> 0' and l[1].startswith('GetLocalTime -> year 20') and 'trial ended' in o[1] and len(l) == 2
o, l = under('lockbox_force.js', '00000'); n += 1; show('lockbox_force.js with PIN 00000', o, l); assert o == ['Lockbox 64 - Blinksoft', 'Vault damaged.'] and not l
o, l = under('lockbox_force.js', '58213'); n += 1; show('lockbox_force.js with the right PIN', o, l); assert o == ['Lockbox 64 - Blinksoft', 'Vault damaged.']
# time only: the machine gate, and what the compare is given
src = open(os.path.join(TOOLS, 'lockbox_look.js'), encoding='utf-8').read().replace("this.st.add(6).readU16()); }", "this.st.add(6).readU16()); this.st.writeU16(2024); }")
open(os.path.join(TOOLS, '_look_time.js'), 'w', encoding='utf-8').write(src); assert 'writeU16(2024)' in src
o, l = under('_look_time.js', '00000'); os.remove(os.path.join(TOOLS, '_look_time.js')); n += 1
show('lockbox_look.js plus the year set to 2024', o, [x for x in l if 'GetLocalTime' not in x and 'GetComputerNameA' not in x])
assert o[1] == 'This copy is licensed to another machine.' and 'lstrcmpiA( this machine , "BLINK-QA-07" )' in l and [x for x in l if x.startswith('lstrcmpiA ->')][0] != 'lstrcmpiA -> 0'
o, l = under('lockbox_open.js', '00000'); n += 1; show('lockbox_open.js with PIN 00000', o, l); assert o == ['Lockbox 64 - Blinksoft', 'Wrong PIN.']
o, l = under('lockbox_pin.js'); n += 1; show('lockbox_pin.js', o, [' '.join(l[0].split()[:5]) + ' ...'] if l else l); assert l and l[0].startswith('PIN 58213 after 58214 calls,'), l
ms = int(l[0].split()[-2]); print('      (%d ms for 58214 calls)' % ms)
o, l = under('lockbox_open.js', '58213'); n += 1; show('lockbox_open.js with PIN 58213', o, l); assert o == ['Lockbox 64 - Blinksoft', 'VAULT: K7Q2-MX4D-0FF1 (gate code, building C)'] and not l
o, l = under('lockbox_open.js', '58214'); n += 1; assert o[1] == 'Wrong PIN.'
# what a hook is, seen from inside: the first bytes of the hooked function before and after, and Frida's own module in the list
PEEK = """const stub = Process.getModuleByName('kernel32.dll').getExportByName('GetLocalTime');
const hex = (q) => Array.from(new Uint8Array(q.readByteArray(8))).map((b) => b.toString(16).padStart(2, '0')).join(' ');
const real = stub.add(7).add(stub.add(3).readS32()).readPointer();          // the stub is  jmp [rip+x]
console.log('the real function is in', Process.getModuleByAddress(real).name);
console.log('stub before', hex(stub));
console.log('real before', hex(real));
Interceptor.attach(stub, { onEnter() {} }); Interceptor.flush();
console.log('stub after ', hex(stub));
console.log('real after ', hex(real));
console.log('old API:', typeof Module.findExportByName, typeof Memory.readUtf8String, '| new API:', typeof Module.prototype.getExportByName, typeof NativePointer.prototype.readUtf8String);
console.log('modules outside Windows:', Process.enumerateModules().filter((m) => !/windows/i.test(m.path)).map((m) => m.name).join(', '));
"""
o, l = under(PEEK, '00000'); n += 1; show('GetLocalTime before and after Interceptor.attach', o, l)
v = {x[:11]: x[11:].strip() for x in l}; print(v)
assert 'old API: undefined undefined | new API: function function' in l, l
assert l[0] == 'the real function is in KERNELBASE.dll' and v['stub before'] == v['stub after '] and v['stub before'].startswith('48 ff 25') and v['real before'] != v['real after '] and v['real after '].startswith('e9'), l
log.close(); print('all good: %d runs' % n)
