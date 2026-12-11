# Shared by the proof scripts of the windowed targets: runs them on a separate, invisible desktop,
# reads their windows and message boxes, presses their buttons, and patches copies by virtual address.
import ctypes,ctypes.wintypes as W,time
u=ctypes.windll.user32; k=ctypes.windll.kernel32
u.CreateDesktopW.restype=ctypes.c_void_p
u.CreateDesktopW.argtypes=[W.LPCWSTR,W.LPCWSTR,ctypes.c_void_p,W.DWORD,W.DWORD,ctypes.c_void_p]
u.EnumDesktopWindows.argtypes=[ctypes.c_void_p,ctypes.c_void_p,W.LPARAM]
DESK='lena-test'
hdesk=u.CreateDesktopW(DESK,None,None,0,0x01FF,None)
assert hdesk, 'CreateDesktop failed'
EnumProc=ctypes.WINFUNCTYPE(W.BOOL,W.HWND,W.LPARAM)
class SI(ctypes.Structure):
    _fields_=[('cb',W.DWORD),('r',W.LPWSTR),('desk',W.LPWSTR),('title',W.LPWSTR)]+[(f'd{i}',W.DWORD) for i in range(8)]+[('w1',W.WORD),('w2',W.WORD),('p',ctypes.c_void_p),('h1',W.HANDLE),('h2',W.HANDLE),('h3',W.HANDLE)]
class PI(ctypes.Structure):
    _fields_=[('hp',W.HANDLE),('ht',W.HANDLE),('pid',W.DWORD),('tid',W.DWORD)]
class Proc:
    def __init__(s,pid,hp): s.pid=pid; s.hp=hp
    def kill(s): k.TerminateProcess(s.hp,1); k.WaitForSingleObject(s.hp,3000)
    def poll(s): return None if k.WaitForSingleObject(s.hp,0)==0x102 else 0
def start(exe,cwd,args=''):
    si=SI(); si.cb=ctypes.sizeof(SI); si.desk=DESK; pi=PI()
    ok=k.CreateProcessW(None,ctypes.create_unicode_buffer(f'"{exe}" {args}'),None,None,False,0,None,cwd,ctypes.byref(si),ctypes.byref(pi))
    assert ok, ctypes.WinError()
    return Proc(pi.pid,pi.hp)
def txt(h):
    n=u.GetWindowTextLengthW(h); b=ctypes.create_unicode_buffer(n+1); u.GetWindowTextW(h,b,n+1); return b.value
def cls(h):
    b=ctypes.create_unicode_buffer(64); u.GetClassNameW(h,b,64); return b.value
def wins(pid):
    out=[]
    def cb(h,_):
        p=W.DWORD(); u.GetWindowThreadProcessId(h,ctypes.byref(p))
        if p.value==pid and u.IsWindowVisible(h):
            kids=[]
            def kc(c,_): kids.append((cls(c),txt(c),c)); return True
            u.EnumChildWindows(h,EnumProc(kc),0)
            out.append((cls(h),txt(h),h,kids))
        return True
    u.EnumDesktopWindows(hdesk,EnumProc(cb),0); return out
def show(ws):
    return [f'[{c}] "{t}" '+' | '.join(x[1] for x in k if x[0]=='Static' and x[1]) for c,t,h,k in ws if not c.startswith('UAC')]
def wait(p,secs=1.5): time.sleep(secs); return wins(p.pid)
def close_box(ws):
    for c,t,h,k in ws:
        if c=='#32770': u.PostMessageW(h,0x0010,0,0)
def close_main(ws,classname):
    for c,t,h,k in ws:
        if c==classname: u.PostMessageW(h,0x0010,0,0)
# ---- helpers on top
import os, shutil, struct, tempfile
BIN = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'bin')
WORK = tempfile.mkdtemp(prefix='zf_')
u.GetDlgItem.restype = ctypes.c_void_p; u.GetDlgItem.argtypes = [ctypes.c_void_p, ctypes.c_int]
u.SendMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_void_p]; u.SendMessageW.restype = ctypes.c_ssize_t
u.PostMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_size_t]
def va2off(b, va):
    pe = struct.unpack_from('<I', b, 0x3c)[0]; n = struct.unpack_from('<H', b, pe + 6)[0]; osz = struct.unpack_from('<H', b, pe + 20)[0]
    base = struct.unpack_from('<Q', b, pe + 48)[0]; rva = va - base
    for i in range(n):
        vs, sva, rs, ro = struct.unpack_from('<IIII', b, pe + 24 + osz + 40 * i + 8)
        if sva <= rva < sva + rs: return ro + rva - sva
    raise ValueError(hex(va))
def target(name): return open(os.path.join(BIN, name), 'rb').read()
def patched(data, patches):
    """patches: {virtual address: 'hex bytes'}"""
    b = bytearray(data)
    for va, hx in patches.items():
        new = bytes.fromhex(hx); o = va2off(b, va); b[o:o + len(new)] = new
    return bytes(b)
_n = [0]
def launch(data, files={}, args='', name='t.exe'):
    """write the program (bytes) and its side files into a fresh folder and start it hidden"""
    _n[0] += 1; d = os.path.join(WORK, 'r%d' % _n[0]); os.makedirs(d)
    open(os.path.join(d, name), 'wb').write(data)
    for n, c in files.items(): open(os.path.join(d, n), 'wb').write(c if isinstance(c, bytes) else c.encode())
    return start(os.path.join(d, name), d, args), d
def boxes(p): return [w for w in wins(p.pid) if w[0] == '#32770']
def take_boxes(p, wait_s=1.0):
    """texts of the message boxes on screen, then close them"""
    time.sleep(wait_s); b = boxes(p); r = show(b); close_box(b); time.sleep(0.5); return r
def press(p, h, cid, wait_s=1.0):
    u.PostMessageW(h, 0x111, cid, 0); return take_boxes(p, wait_s)
def main_of(p, cls_):
    for _ in range(40):
        m = [w for w in wins(p.pid) if w[0] == cls_]
        if m: return m[0]
        time.sleep(0.5)
    raise AssertionError('no window of class ' + cls_)
def settext(h, s): u.SendMessageW(h, 0x000C, 0, ctypes.cast(ctypes.c_wchar_p(s), ctypes.c_void_p))
def gettext(h):
    b = ctypes.create_unicode_buffer(512); u.SendMessageW(h, 0x000D, 512, ctypes.cast(b, ctypes.c_void_p)); return b.value
def cleanup(): shutil.rmtree(WORK, ignore_errors=True)
def wait_boxes(p, secs=10.0, or_cls=None):
    """wait for a message box; give up early when the program ends or shows a window of class or_cls. Returns the box texts, closes them."""
    t = time.time()
    while time.time() - t < secs:
        ws = wins(p.pid); b = [w for w in ws if w[0] == '#32770']
        if b: time.sleep(0.3); b = boxes(p); r = show(b); close_box(b); time.sleep(0.6); return r
        if p.poll() is not None or (or_cls and any(w[0] == or_cls for w in ws)): return []
        time.sleep(0.15)
    return []
# ---- pixels: what a window draws, without it ever being on screen.
# Windows only lets a process on the same desktop copy a window, so a second Python is started on the hidden desktop.
import sys, json
def red_pixels(h):
    """how many clearly red pixels the window paints (PrintWindow, counted by hidden_px.py on the hidden desktop)"""
    out = os.path.join(WORK, 'px.json')
    if os.path.exists(out): os.remove(out)
    q = start(sys.executable, WORK, '"%s" %d "%s"' % (os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hidden_px.py'), h, out))
    k.WaitForSingleObject(q.hp, 15000)
    return json.load(open(out))['red']
