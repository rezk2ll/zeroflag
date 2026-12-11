# helper of hidden.py: runs on the hidden desktop, copies one window with PrintWindow and counts its red pixels
import ctypes, ctypes.wintypes as W, json, sys
u = ctypes.windll.user32; g = ctypes.windll.gdi32
h = int(sys.argv[1])
u.GetDC.restype = ctypes.c_void_p; u.GetDC.argtypes = [ctypes.c_void_p]
u.PrintWindow.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_uint]; u.GetWindowRect.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
g.CreateCompatibleDC.restype = ctypes.c_void_p; g.CreateCompatibleDC.argtypes = [ctypes.c_void_p]
g.CreateCompatibleBitmap.restype = ctypes.c_void_p; g.CreateCompatibleBitmap.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int]
g.SelectObject.restype = ctypes.c_void_p; g.SelectObject.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
g.GetPixel.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int]; g.GetPixel.restype = ctypes.c_uint
r = W.RECT(); u.GetWindowRect(h, ctypes.byref(r)); w, hh = r.right - r.left, r.bottom - r.top
sdc = u.GetDC(None); dc = g.CreateCompatibleDC(sdc); bm = g.CreateCompatibleBitmap(sdc, w, hh); g.SelectObject(dc, bm)
ok = u.PrintWindow(h, dc, 2); n = 0
for y in range(hh):
    for x in range(w):
        c = g.GetPixel(dc, x, y)
        if (c & 255) > 180 and ((c >> 8) & 255) < 80 and ((c >> 16) & 255) < 80: n += 1
json.dump({'red': n, 'ok': ok, 'w': w, 'h': hh}, open(sys.argv[2], 'w'))
