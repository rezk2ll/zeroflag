# Proof for mission "Thirty days": trial64.exe with different counters in trial.dat, before and after each patch.
from hidden import *
T = target('trial64.exe')
def run(tag, data, count):
    p, d = launch(data, {'trial.dat': struct.pack('<i', count)} if count is not None else {})
    s = wait_boxes(p, 10, 'Trial64'); m = main_of(p, 'Trial64'); time.sleep(0.4); title = m[1]
    close_main(wins(p.pid), 'Trial64'); c = wait_boxes(p, 10); time.sleep(0.5); p.kill()
    now = struct.unpack('<i', open(os.path.join(d, 'trial.dat'), 'rb').read())[0]
    r = dict(start=s[0].split('" ', 1)[1] if s else '', title=title, close=c[0].split('" ', 1)[1] if c else '', counter=now); print(tag, count, r); return r
r = run('original', T, None); assert 'run 1 of your 5' in r['start'] and r['counter'] == 1 and r['close'] == '' and 'trial version' in r['title']
r = run('original', T, 4); assert 'run 5 of your 5' in r['start'] and r['counter'] == 5 and r['close'] == ''
r = run('original', T, 5); assert 'trial period is over' in r['start'] and 'LIMITED MODE' in r['title'] and 'Buy Trial 64' in r['close'] and r['counter'] == 6
n = 3
direct = patched(T, {0x14000114C: 'eb', 0x140001330: 'eb'})
r = run('two jumps', direct, 5); assert 'run 6 of your 5' in r['start'] and r['close'] == '' and 'LIMITED' not in r['title']; n += 1
r = run('first jump only', patched(T, {0x14000114C: 'eb'}), 5); assert 'run 6 of your 5' in r['start'] and 'Buy Trial 64' in r['close']; n += 1
for hx in ['4531ff90', '4533ff90', '904531ff', '4183e700', '4529ff90']:
    for count in (5, 77, None):
        r = run('clean ' + hx, patched(T, {0x1400010D7: hx}), count)
        assert 'run 1 of your 5' in r['start'] and r['close'] == '' and r['counter'] == 1 and 'trial version' in r['title']; n += 1
cleanup(); print('all good: %d runs' % n)
