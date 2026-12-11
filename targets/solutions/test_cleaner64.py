# Proof for mission "Follow the API": cleaner64.exe, the front-door patch that fails, the real patch, and the keygen.
from hidden import *
T = target('cleaner64.exe')
def serial(name):
    h = 0x5C64
    for ch in name.encode(): h = (h * 33 + (ch | 0x20)) & 0xffffffff
    return 'SC-%06u' % (h % 1000000)
def run(tag, data, name=None, code=None, ini=None):
    p, d = launch(data, {'cleaner.ini': ini} if ini else {}); m = main_of(p, 'SpyCleaner64'); h = m[2]; time.sleep(0.4)
    r = dict(start=gettext(u.GetDlgItem(h, 104)), reg=[])
    if name is not None:
        settext(u.GetDlgItem(h, 100), name); settext(u.GetDlgItem(h, 101), code)
        u.PostMessageW(h, 0x111, 102, 0); a = wait_boxes(p, 10); b = wait_boxes(p, 4)
        r['reg'] = [x.split('" ', 1)[1] for x in a + b]; r['after'] = gettext(u.GetDlgItem(h, 104))
    u.PostMessageW(h, 0x111, 103, 0); ab = wait_boxes(p, 10); r['about'] = ab[0].split('" ', 1)[1] if ab else ''
    r['ini'] = open(os.path.join(d, 'cleaner.ini')).read() if os.path.exists(os.path.join(d, 'cleaner.ini')) else None
    p.kill(); print(tag, r); return r
assert serial('Lena') == 'SC-594628'
r = run('original', T, 'Lena', 'SC-123456'); assert 'UNREGISTERED' in r['start'] and r['reg'] == ['Invalid registration code.'] and 'NOT registered' in r['about']
n = 1
for name in ['Lena', 'kestrel', 'mov_eax', 'patchwork', 'OFFBY1']:
    r = run('keygen', T, name, serial(name)); assert r['reg'] == ['Registration successful. Thank you!'] and r['after'].startswith('REGISTERED') and 'Registered version' in r['about']; n += 1
    ini = r['ini']
r2 = run('ini from last run', T, ini=ini); assert r2['start'].startswith('REGISTERED'); n += 1
r = run('short name', T, 'abc', serial('abc')); print('   (3 letters)'); short = r['reg']; n += 1
front = patched(T, {0x1400014B7: '90' * 6})
r = run('front door nopped', front, 'Lena', 'SC-123456'); n += 1
assert r['reg'][0] == 'Registration successful. Thank you!' and 'could not be verified' in r['reg'][1] and 'UNREGISTERED' in r['after'] and 'NOT registered' in r['about']
real = patched(T, {0x140001690: 'b001c3'})
r = run('real check patched', real); assert r['start'].startswith('REGISTERED') and 'Registered version' in r['about'] and r['ini'] is None; n += 1
cleanup(); print('short name result:', short); print('all good: %d runs' % n)
