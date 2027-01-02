import ctypes, ctypes.wintypes as W, sys, time

TARGET = 'regclean64.exe'
ADDR = 0x1400013F5
EXPECTED = bytes.fromhex('74 64')        # the je, once the stub has unpacked it
PATCH = bytes.fromhex('90 90')           # two NOPs

kernel32 = ctypes.WinDLL('kernel32.dll')

class PI(ctypes.Structure):              # PROCESS_INFORMATION
    _fields_ = [('hProcess', W.HANDLE), ('hThread', W.HANDLE), ('pid', W.DWORD), ('tid', W.DWORD)]

for f in (kernel32.ReadProcessMemory, kernel32.WriteProcessMemory):
    f.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t, ctypes.c_void_p]

kernel32.VirtualProtectEx.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_size_t, W.DWORD, ctypes.c_void_p]
kernel32.FlushInstructionCache.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_size_t]

startup_info = (ctypes.c_ubyte * 104)()  # STARTUPINFO is 104 bytes,
startup_info[0] = 104                    # and only its size is filled in

process_info = PI()

if not kernel32.CreateProcessW(TARGET, None, None, None, False, 0, None, None, startup_info, ctypes.byref(process_info)):
    sys.exit('[-] cannot start %s' % TARGET)

now = ctypes.create_string_buffer(len(EXPECTED))
old = W.DWORD()

for _ in range(500):                     # look every 10 ms, give up after 5 s
    if kernel32.ReadProcessMemory(process_info.hProcess, ADDR, now, len(EXPECTED), None) and now.raw == EXPECTED:
        kernel32.VirtualProtectEx(process_info.hProcess, ADDR, len(PATCH), 0x40, ctypes.byref(old))   # 0x40 = read, write, execute
        kernel32.WriteProcessMemory(process_info.hProcess, ADDR, PATCH, len(PATCH), None)
        kernel32.VirtualProtectEx(process_info.hProcess, ADDR, len(PATCH), old.value, ctypes.byref(old))
        kernel32.FlushInstructionCache(process_info.hProcess, ADDR, len(PATCH))
        print('[+] process patched in memory')
        sys.exit(0)

    time.sleep(0.01)

sys.exit('[-] the expected bytes never showed up: nothing patched')
