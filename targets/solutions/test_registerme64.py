# Proof for mission "Kill the nag": every patch the mission names, on the real program, on a hidden desktop.
from hidden import *
T = target('registerme64.exe')
def run(tag, data):
    p, _ = launch(data); s = wait_boxes(p, 10, 'RegisterMe64'); m = main_of(p, 'RegisterMe64'); time.sleep(0.5)
    close_main(wins(p.pid), 'RegisterMe64'); c = wait_boxes(p); time.sleep(0.8)
    gone = p.poll() is not None; p.kill(); print(tag, '| start:', s, '| close:', c, '| exited' if gone else '| still running'); return s, c, gone
s, c, g = run('original', T); assert 'starting nag' in s[0] and 'closing nag' in c[0] and g
START = [{0x140001023: 'eb'}, {0x140014028: '01'}]
CLOSE = [{0x14000118C: 'eb1a'}, {0x1400011A2: '909090909090'}]
s, c, g = run('jump only', patched(T, START[0])); assert s == [] and 'closing nag' in c[0]
s, c, g = run('flag only', patched(T, START[1])); assert s == [] and 'closing nag' in c[0]   # the closing nag checks nothing
s, c, g = run('close only', patched(T, CLOSE[0])); assert 'starting nag' in s[0] and c == [] and g
n = 4
for a in START:
    for b in CLOSE:
        s, c, g = run('both', patched(T, {**a, **b})); assert s == [] and c == [] and g; n += 1
cleanup(); print('all good: %d runs' % n)
