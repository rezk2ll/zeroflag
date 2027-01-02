# run windowed proof scripts inside the lab VM (headless): python vmtest.py sync | python vmtest.py test_x.py [...]
import sys, os, zipfile, subprocess, time, tempfile
sys.path.insert(0, os.environ.get('ZF_VMDRIVE', '.'))   # folder of vmdrive.py (vmrun wrapper with the lab VM's path and login)
import vmdrive as v
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
def irun(cmd, timeout=900):
    # like vmdrive.run, but in the logged-in user's session, where programs can have windows
    bat = os.path.join(v.HERE, '_r.cmd')
    open(bat, 'w', newline='\r\n').write('@echo off\r\ncd /d C:\\ra\r\n' + cmd + '\r\n')
    v.vr(*v.G, 'copyFileFromHostToGuest', v.VMX, bat, r'C:\Users\analyst\_r.cmd')
    rc, o = v.vr(*v.G, 'runProgramInGuest', v.VMX, '-interactive', r'C:\Windows\System32\cmd.exe', r'/c C:\Users\analyst\_r.cmd > C:\Users\analyst\_o.txt 2>&1', timeout=timeout)
    out = os.path.join(v.HERE, '_o.txt')
    v.vr(*v.G, 'copyFileFromGuestToHost', v.VMX, r'C:\Users\analyst\_o.txt', out)
    return rc, o, open(out, errors='replace').read()
def up():
    rc, o = v.vr('-T', 'ws', 'list')
    if 'MalwareLab-Win10' not in o:
        print('starting VM'); v.vr('-T', 'ws', 'start', v.VMX, 'nogui', timeout=300); print('ready', v.wait())
def sync():
    z = os.path.join(tempfile.gettempdir(), 'zf.zip')     # not inside a folder that gets zipped: it would swallow itself
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as f:
        for d in ('public/bin', 'targets/solutions', 'targets/tools', 'tests/fixtures'):
            for n in os.listdir(os.path.join(ROOT, d)):
                p = os.path.join(ROOT, d, n)
                if os.path.isfile(p): f.write(p, d + '/' + n)
    print(v.vr(*v.G, 'copyFileFromHostToGuest', v.VMX, z, r'C:\Users\analyst\zf.zip'))
    rc, o, out = v.run(r'if exist C:\zf rmdir /s /q C:\zf' + '\r\n' + r'powershell -NoProfile -Command "Expand-Archive C:\Users\analyst\zf.zip C:\zf -Force"' + '\r\n' + r'dir /b C:\zf\targets\solutions | find /c /v ""')
    print(rc, o, out[-200:])
if __name__ == '__main__':
    up()
    if sys.argv[1] == 'sync': sync()
    else:
        for t in sys.argv[1:]:
            rc, o, out = irun('cd /d C:\\zf\\targets\\solutions\r\npython ' + t, timeout=900)
            print('==', t, rc, o); print(out)
