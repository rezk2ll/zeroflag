# Proof for mission "One patch is not enough": planner64.exe guided to its hidden goodboy, and the keygen.
from hidden import *
T = target('planner64.exe')
def serial(name):
    v = 0
    for c in name.encode(): v = (v * 7 + c) & 0xffffffff
    return 'TP64-%04d-%04d' % (v % 10000, (v // 10000) % 10000)
def run(tag, data, name=None, code=None, files={}):
    p, d = launch(data, files); m = main_of(p, 'TaskPlanner64'); h = m[2]; time.sleep(0.4)
    r = dict(start=gettext(u.GetDlgItem(h, 103)), reg='')
    if name is not None:
        settext(u.GetDlgItem(h, 100), name); settext(u.GetDlgItem(h, 101), code); u.PostMessageW(h, 0x111, 102, 0)
        b = wait_boxes(p); r['reg'] = b[0].split('" ', 1)[1] if b else ''; r['after'] = gettext(u.GetDlgItem(h, 103))
    r['key'] = os.path.exists(os.path.join(d, 'taskplanner.key')); p.kill(); print(tag, name, code, r); return r
assert T[va2off(T, 0x14000F0A0):][:16] == struct.pack('<QQ', 0x1400015F0, 0x140001610)
assert serial('Lena') == 'TP64-1884-0003'
r = run('original', T); assert 'unregistered' in r['start']
assert 'Error 0x1F' in run('original', T, 'Lena', '12345')['reg']
assert 'not valid' in run('original', T, 'Lena', 'TP64-1234-5678')['reg']
n = 3
for name in ['Lena', 'kestrel', 'mov_eax', 'patchwork', 'x']:
    r = run('keygen', T, name, serial(name)); assert 'Thank you' in r['reg'] and r['after'] == 'Status: registered' and r['key']; n += 1
r = run('key file only', T, files={'taskplanner.key': b''}); print('   empty key file ->', r['start']); n += 1
G = {0x14000142F: '90' * 6, 0x140001439: '90' * 6, 0x140001443: '90' * 6}
r = run('guided', patched(T, {**G, 0x1400014AE: 'b101909090'}), 'Lena', '12345'); assert 'Thank you' in r['reg'] and r['after'] == 'Status: registered' and r['key']; n += 1
r = run('guided, table way', patched(T, {**G, 0x14000F0A0: struct.pack('<Q', 0x140001610).hex()}), 'Lena', '12345'); assert 'Thank you' in r['reg'] and r['key']; n += 1
r = run('only the cl patch', patched(T, {0x1400014AE: 'b101909090'}), 'Lena', '12345'); assert 'Error 0x1F' in r['reg']; n += 1
r = run('only the three jumps', patched(T, G), 'Lena', '12345'); assert 'not valid' in r['reg']; n += 1
r = run('two of three jumps', patched(T, {0x14000142F: '90' * 6, 0x140001439: '90' * 6, 0x1400014AE: 'b101909090'}), 'Lena', '12345'); assert 'Error 0x1F' in r['reg']; n += 1
cleanup(); print('all good: %d runs' % n)
