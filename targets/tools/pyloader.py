import ctypes, ctypes.wintypes as W, sys, time

TARGET = 'regclean64.exe'
ADDR, EXPECT, PATCH = 0x1400013F5, bytes.fromhex('74 64'), bytes.fromhex('90 90')

k = ctypes.WinDLL('kernel32')
class PI(ctypes.Structure):
    _fields_ = [('hProcess', W.HANDLE), ('hThread', W.HANDLE), ('pid', W.DWORD), ('tid', W.DWORD)]
for f in (k.ReadProcessMemory, k.WriteProcessMemory):
    f.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t, ctypes.c_void_p]
k.VirtualProtectEx.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_size_t, W.DWORD, ctypes.c_void_p]
k.FlushInstructionCache.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_size_t]

si = (ctypes.c_ubyte * 104)(); si[0] = 104            # STARTUPINFO, only its size filled in
pi = PI()
if not k.CreateProcessW(TARGET, None, None, None, False, 0, None, None, si, ctypes.byref(pi)):
    sys.exit('cannot start ' + TARGET)

now = ctypes.create_string_buffer(len(EXPECT)); old = W.DWORD()
for _ in range(500):                                   # look every 10 ms, give up after 5 s
    if k.ReadProcessMemory(pi.hProcess, ADDR, now, len(EXPECT), None) and now.raw == EXPECT:
        k.VirtualProtectEx(pi.hProcess, ADDR, len(PATCH), 0x40, ctypes.byref(old))      # 0x40 = read, write, execute
        k.WriteProcessMemory(pi.hProcess, ADDR, PATCH, len(PATCH), None)
        k.VirtualProtectEx(pi.hProcess, ADDR, len(PATCH), old.value, ctypes.byref(old))
        k.FlushInstructionCache(pi.hProcess, ADDR, len(PATCH))
        sys.exit(0)
    time.sleep(0.01)
sys.exit('the expected bytes never showed up: nothing patched')
