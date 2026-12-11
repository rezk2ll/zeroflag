# Proof for mission "Address arithmetic": typewriter64.exe patched by file offset only, as with a hex editor.
from hidden import *
T = target('typewriter64.exe')
def run(tag, data, serial):
    p, _ = launch(data); m = main_of(p, 'TypeWriter64'); h = m[2]; time.sleep(0.4)
    settext(u.GetDlgItem(h, 100), serial); u.PostMessageW(h, 0x111, 101, 0); r = wait_boxes(p); p.kill()
    r = r[0].split('" ', 1)[1] if r else ''; print(tag, repr(serial), '->', r); return r
assert T[0x61A:0x61C] == bytes.fromhex('7436') and va2off(T, 0x14000121A) == 0x61A and va2off(T, 0x140001280) == 0x680
assert T.find(b'Wrong serial!') == 0xD47F == va2off(T, 0x14000E07F)
assert 'Wrong serial' in run('original', T, 'hello')
assert 'Serial accepted' in run('original', T, 'TW64-LENA-151')
assert 'Wrong serial' in run('original', T, 'TW64-LENA-1512')
assert 'Wrong serial' in run('original', T, 'tw64-lena-151')
n = 4
for off, hx in [(0x61A, '9090'), (0x61A, '7400'), (0x61A, 'eb00'), (0x680, 'b801000000c3')]:
    b = bytearray(T); b[off:off + len(hx) // 2] = bytes.fromhex(hx)
    assert 'Serial accepted' in run('offset %X = %s' % (off, hx), bytes(b), 'hello'); n += 1
b = bytearray(T); b[0x61A] = 0x75
assert 'Wrong serial' in run('75 (turned around)', bytes(b), 'TW64-LENA-151'); n += 1
cleanup(); print('all good: %d runs' % n)
