/* lena38.dll: the DLL of lesson 38's target (Starfield 64). It holds nothing the program needs except
   one pointer: its export LenaFindWindowA is the DLL's own import slot for user32's FindWindowA
   (see lena38dll.def), so the program can call FindWindowA "through" the DLL, as Lena's did.
   All the rest is debugger detection, run by the Windows loader at the DLL's entry point, before
   the program's own code ever runs. No C runtime: the entry point below is the DLL's real one. */
#include <windows.h>

typedef LONG (WINAPI *NTQIP)(HANDLE, ULONG, PVOID, ULONG, PULONG);
LONG WINAPI NtQueryInformationProcess(HANDLE, ULONG, PVOID, ULONG, PULONG);

static void badboy(const char *how)
{
    char s[160];
    wsprintfA(s, "Debugger detected by lena38.dll\n(%s)\n\nThe program will close now.", how);
    MessageBoxA(NULL, s, "lena38.dll", MB_ICONERROR);
    ExitProcess(1);
}

BOOL WINAPI DllEntry(HINSTANCE dll, DWORD reason, LPVOID reserved)
{
    if (reason != DLL_PROCESS_ATTACH) return TRUE;
    /* 1. a debugger window? (the classes of OllyDbg and WinDbg) */
    if (FindWindowA("OLLYDBG", NULL) || FindWindowA("WinDbgFrameClass", NULL)) badboy("FindWindowA");
    /* 2. PEB.BeingDebugged */
    if (IsDebuggerPresent()) badboy("IsDebuggerPresent");
    /* 3. the process's debug port */
    ULONG_PTR port = 0;
    if (NtQueryInformationProcess(GetCurrentProcess(), 7, &port, sizeof port, NULL) == 0 && port) badboy("NtQueryInformationProcess");
    return TRUE;
}
