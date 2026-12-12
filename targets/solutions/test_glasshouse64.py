# Proof for the capstone "Operation Glasshouse" (glasshouse64.exe, a packed console program; lab VM, Frida 17, Unicorn).
#  1. the packed program runs: demo without a licence; the press licence on this machine gives nonsense, no error
#  2. a licence made for THIS machine with the vendor key: the real program, played to the end, prints the vault phrase
#  3. under a debugger the stub leaves; under Frida it does not, and glasshouse_dump.js writes the unpacked image
#  4. glasshouse_emu.py on that dump, with the press licence and the press machine: same boards, same phrase
#  5. forgetting the late read, or skipping the rooms: a phrase comes out, and it is the wrong one
import sys, os, re, subprocess, shutil
from hidden import *
HERE = os.path.dirname(os.path.abspath(__file__)); TOOLS = os.path.join(HERE, '..', 'tools'); sys.path.insert(0, TOOLS); sys.path.insert(0, os.path.join(HERE, '..'))
import glass_gen as g
import frida
from scylla_at_oep import Dbg
EXE = os.path.join(BIN, 'glasshouse64.exe'); OUT = os.path.expanduser('~')
T = os.path.join(WORK, 'gh'); os.makedirs(T, exist_ok=True)
log = open(os.path.join(OUT, 'zf_glasshouse_runs.txt'), 'w', newline='\n')
def say(title, lines):
    log.write('## %s\n%s\n' % (title, '\n'.join(lines))); print('   ## ' + title); print('\n'.join('      ' + l for l in lines[:14]))
exe = os.path.join(T, 'glasshouse64.exe'); shutil.copy(EXE, exe)
press_lic = open(os.path.join(BIN, 'glasshouse.lic'), 'rb').read()
def play(lic, moves):
    lp = os.path.join(T, 'glasshouse.lic')
    if lic is None:
        if os.path.exists(lp): os.remove(lp)
    else: open(lp, 'wb').write(lic)
    open(os.path.join(T, 'moves.txt'), 'w').write(moves)
    r = subprocess.run([exe, 'moves.txt'], cwd=T, capture_output=True, timeout=120)
    return r.returncode, [l.rstrip() for l in r.stdout.decode('latin-1').replace('\r', '').split('\n') if l.strip()]
short = lambda lines: [l for l in lines if not l.startswith('  ')]
n = 0
rc, out = play(None, 'c3\n'); n += 1; say('glasshouse64.exe, no licence, move c3', out)
assert rc == 0 and out[1] == 'Demo: room 1 only. (No valid glasshouse.lic.)' and out[-1] == 'Buy Glasshouse to enter room 2.' and 'Room 1 cleared in 1 moves.' in out
rc, out = play(press_lic, g.moves_text()); n += 1
shown = [re.sub(r'Status: .*', 'Status: (44 characters of nonsense)', l) for l in short(out)]; say('glasshouse64.exe, the press licence on this machine', shown)
assert 'Licensed to: press copy 0114' in out and not any(g.STATUS.decode() in l for l in out) and not any('Vault phrase: ' + g.phrase() in l for l in out)
bad = bytearray(press_lic); bad[40] ^= 1
rc, out = play(bytes(bad), 'c3\n'); n += 1; assert out[1].startswith('Demo'), out
# 2. a licence for this machine
dump = subprocess.run([os.path.join(BIN, 'fpdump64.exe')], capture_output=True).stdout.decode('latin-1')
f = lambda pat: re.search(pat, dump).group(1)
box = {'vendor': f(r'cpu vendor\s+(\S+)').encode(), 'cpu': int(f(r'cpu signature\s+(\w+)'), 16), 'volume': int(f(r'volume serial\s+(\w+)'), 16),
       'computer': f(r'computer name\s+(\S+)').encode(), 'build': int(f(r'windows build\s+(\d+)')), 'major': int(f(r'version (\d+)')),
       'minor': int(f(r'version \d+\.(\d+)')), 'processors': int(f(r'processors\s+(\d+)'))}
rc, out = play(g.licence('patchwork', g.hashes(box)), g.moves_text()); n += 1; say('glasshouse64.exe, a vendor-made licence for this machine, all five rooms played', short(out))
assert rc == 0 and 'Status: ' + g.STATUS.decode() in out and out[-1] == 'Vault phrase: ' + g.phrase(), out[-3:]
for room in range(1, 6): assert 'Room %d cleared in %d moves.' % (room, len(g.solve(g.board(room)))) in out
# 3. debugger, then Frida
os.remove(os.path.join(T, 'glasshouse.lic'))
d = Dbg(exe, desktop=DESK)
try: d.go(0x140002C80)                                    # main
except SystemExit as e: ended = str(e)
except AssertionError: ended = 'stuck'                    # nothing happens: the stub is showing its message box
else: ended = 'reached main'
box = [w for w in wins(d.pid) if w[0] == '#32770']
texts = [k[1] for w in box for k in w[3]] if box else []
d.kill(); n += 1; say('under a debugger, breakpoint on main', [ended] + ['box: ' + (box[0][1] if box else 'none')] + ['text: ' + t.replace('\n', ' / ') for t in texts if 'Debugger' in t])
assert ended == 'stuck' and box and box[0][1] == 'lena_pack' and any(t.startswith('Debugger detected!') for t in texts), (ended, box)
got = []
pid = frida.spawn([exe], cwd=T, stdio='pipe'); s = frida.attach(pid)
sc = s.create_script(open(os.path.join(TOOLS, 'glasshouse_dump.js')).read()); sc.set_log_handler(lambda level, text: got.append(text))
sc.load(); frida.resume(pid)
import time
for _ in range(100):
    if len(got) == 2: break
    time.sleep(0.1)
try: frida.kill(pid)
except Exception: pass
s = None; frida.shutdown() if hasattr(frida, 'shutdown') else None      # or Frida's helper process outlives us
n += 1; say('frida -f glasshouse64.exe -l glasshouse_dump.js', got)
image = open(os.path.join(T, 'glasshouse_dump.bin'), 'rb').read()
assert got == ['named %d import slots in glasshouse_imports.txt' % len(open(os.path.join(T, 'glasshouse_imports.txt')).read().split('\n')[:-1]), 'dumped 118784 bytes from 0x140000000 to glasshouse_dump.bin'] and len(image) == 0x1D000, got
slots = dict(l.split('  ') for l in open(os.path.join(T, 'glasshouse_imports.txt')).read().split('\n') if l)
want = {'140015088': 'GetComputerNameA', '140015098': 'GetModuleHandleA', '1400150A0': 'GetVolumeInformationA', '140015060': 'puts', '140015040': 'fopen'}
for slot, name in want.items(): assert slots[slot].split('!')[1] == name, (slot, slots.get(slot))
say('glasshouse_imports.txt, the three the emulator needs', ['%s  %s' % (k, slots[k]) for k in ('140015088', '140015098', '1400150A0')] + ['(%d slots named)' % len(slots)])
r = subprocess.run([sys.executable, os.path.join(TOOLS, 'glasshouse_map.py'), 'glasshouse_dump.bin'], cwd=T, capture_output=True, text=True)
mp = [l.rstrip() for l in (r.stdout + r.stderr).split('\n') if l.strip()]; n += 1; say('python glasshouse_map.py glasshouse_dump.bin', mp)
found = {l.split()[0]: l for l in mp[:-1]}
assert 'CPUID' in found['140001820'] and 'CPUID' in found['140002640'] and '7FFE0000' in found['140002640'] and '65537' in found['140002790'] and 'PEB' in found['140001B50'] and '7FFE0000' in found['140001A80'], mp
packed = open(EXE, 'rb').read(); plain = open(os.path.join(BIN, 'glasshouse64_plain.exe'), 'rb').read()
assert image[0x1000:0x1000 + 0xF066] == plain[0x400:0x400 + 0xF066], 'the code in the dump is the code before packing'
assert packed[0x400:0x400 + 0xF066] != plain[0x400:0x400 + 0xF066]
shutil.copy(os.path.join(T, 'glasshouse_dump.bin'), os.path.join(OUT, 'zf_glasshouse_dump.bin'))
# 4. the emulator
open(os.path.join(T, 'glasshouse.lic'), 'wb').write(press_lic)
shutil.copy(os.path.join(BIN, 'press_box.txt'), os.path.join(T, 'press_box.txt'))
open(os.path.join(T, 'one_digit_off.txt'), 'w').write(open(os.path.join(BIN, 'press_box.txt')).read().replace('3E7A10C4', '3E7A10C5'))
def emu(*flags, box='press_box.txt'):
    r = subprocess.run([sys.executable, os.path.join(TOOLS, 'glasshouse_emu.py'), 'glasshouse_dump.bin', 'glasshouse.lic', box, *flags], cwd=T, capture_output=True, text=True)
    out = [l.rstrip() for l in (r.stdout + r.stderr).split('\n') if l.strip()]
    say('python glasshouse_emu.py glasshouse_dump.bin glasshouse.lic %s ' % box + ' '.join(flags), out); return out
out = emu(); n += 1
assert out[0] == 'licensed to: press copy 0114' and out[1] == 'keys: ' + ' '.join('%08X' % k for k in g.KEYS[:5]), out[:2]
for room in range(1, 6): assert any(l.startswith('room %d  %07X ' % (room, g.board(room))) for l in out), room
assert out[-1] == 'vault phrase: ' + g.phrase().upper(), out[-1]
late = emu('--forget-late'); n += 1
assert late[1] == out[1] and [l for l in late if l.startswith('room')] == [l for l in out if l.startswith('room')] and late[-1].startswith('vault phrase: ') and late[-1] != out[-1]
skip = emu('--skip-rooms'); n += 1; assert skip[-1].startswith('vault phrase: ') and skip[-1] not in (out[-1], late[-1])
# 6. one digit of the volume serial wrong: k[1] is wrong, nothing that makes a board is. Same boards, and the triggers spoil the phrase
off = emu(box='one_digit_off.txt'); n += 1
assert [l for l in off if l.startswith('room')][:2] == [l for l in out if l.startswith('room')][:2] and off[1] != out[1] and off[1].split()[1] == out[1].split()[1]
assert off[-1].startswith('vault phrase: ') and off[-1] not in (out[-1], late[-1], skip[-1])
log.close(); cleanup(); print('all good: %d runs' % n)
