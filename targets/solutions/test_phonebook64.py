# Proof for mission "Make it look right": the limits, the red text and the title of phonebook64.exe, before and after.
from hidden import *
T = target('phonebook64.exe')
def run(tag, data):
    p, _ = launch(data); m = main_of(p, 'PhoneBook64'); h = m[2]; time.sleep(0.4)
    edit, lst, grp = u.GetDlgItem(h, 100), u.GetDlgItem(h, 103), u.GetDlgItem(h, 104); msgs = []
    for i in range(6):
        settext(edit, 'Person %d' % (i + 1)); msgs += press(p, h, 101, 0.4)
    for i in range(5): msgs += press(p, h, 102, 0.4)
    r = dict(title=gettext(h), entries=u.SendMessageW(lst, 0x18B, 0, None), groups=u.SendMessageW(grp, 0x18B, 0, None), red=red_pixels(h), msgs=[m_.split('" ')[1] for m_ in msgs])
    p.kill(); print(tag, r); return r
o = run('original', T)
assert o['title'] == 'PhoneBook 64 - UNREGISTERED VERSION' and o['entries'] == 4 and o['red'] > 50
assert any('limited to 4 entries' in m for m in o['msgs']) and any('limited to 3 groups' in m for m in o['msgs'])
g0 = 3; assert o['groups'] == 3
TITLE = b'PhoneBook 64 - Registered'.ljust(36, b'\0').hex()
code = {0x1400013C3: 'e91301000090', 0x140001480: 'eb', 0x1400013FB: 'eb'}
a = run('three jumps', patched(T, code)); assert a['entries'] == 6 and a['groups'] == g0 + 2 and a['red'] == 0 and a['msgs'] == [] and 'UNREGISTERED' in a['title']
b = run('three jumps + title', patched(T, {**code, 0x14000F00C: TITLE})); assert b['title'] == 'PhoneBook 64 - Registered' and b['entries'] == 6 and b['red'] == 0
c = run('flag byte', patched(T, {0x140015040: '01'})); assert c['entries'] == 6 and c['groups'] == g0 + 2 and c['red'] == 0 and c['msgs'] == [] and 'UNREGISTERED' in c['title']
d = run('flag byte + title', patched(T, {0x140015040: '01', 0x14000F00C: TITLE})); assert d['title'] == 'PhoneBook 64 - Registered' and d['entries'] == 6 and d['red'] == 0
e = run('entries jump only', patched(T, {0x1400013C3: 'e91301000090'})); assert e['entries'] == 6 and e['groups'] == g0 and e['red'] > 50
f = run('second jump of each pair', patched(T, {0x1400013CB: 'e90b01000090', 0x140001484: 'eb', 0x1400013FB: 'eb'})); assert f['entries'] == 6 and f['groups'] == g0 + 2 and f['red'] == 0
cleanup(); print('all good: 7 runs')
