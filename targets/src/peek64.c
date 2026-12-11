/* Peek64 - a crew tool for the mission "Ring 0 is watching": tries to read another process's memory.
   peek64.exe PID            open the process and read the first two bytes of its program image
   peek64.exe run CMDLINE... start the program ourselves, wait a second, and read through the handle we got at birth
   peek64.exe dbg CMDLINE... start the program as its debugger; dbghide also clears BeingDebugged in its PEB
   peek64.exe attach PID      try to attach to a running process as its debugger */
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void try_read(HANDLE h, const char *how)
{
    unsigned char b[2] = {0, 0};
    SIZE_T got = 0;
    if (ReadProcessMemory(h, (void *)0x140000000ULL, b, 2, &got) && got == 2) printf("%s: read %c%c\n", how, b[0], b[1]);
    else printf("%s: read failed, error %lu\n", how, GetLastError());
}

int main(int argc, char **argv)
{
    if (argc >= 3 && !strcmp(argv[1], "run")) {
        STARTUPINFOA si;
        PROCESS_INFORMATION pi;
        HANDLE again;
        char cmd[1024] = "";
        int i;
        for (i = 2; i < argc; i++) {
            strcat(cmd, argv[i]);
            strcat(cmd, " ");
        }
        memset(&si, 0, sizeof si);
        si.cb = sizeof si;
        if (!CreateProcessA(NULL, cmd, NULL, NULL, FALSE, CREATE_NEW_CONSOLE, NULL, NULL, &si, &pi)) return printf("cannot start, error %lu\n", GetLastError()), 2;
        Sleep(1500);
        try_read(pi.hProcess, "handle from birth");
        again = OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pi.dwProcessId);
        if (!again) printf("fresh handle: open failed, error %lu\n", GetLastError());
        else try_read(again, "fresh handle");
        TerminateProcess(pi.hProcess, 0);
        return 0;
    }
    if (argc >= 3 && (!strcmp(argv[1], "dbg") || !strcmp(argv[1], "dbghide"))) {
        /* be the program's debugger and do nothing else. "dbghide" also clears BeingDebugged in its PEB. */
        STARTUPINFOA si;
        PROCESS_INFORMATION pi;
        DEBUG_EVENT ev;
        char cmd[1024] = "";
        int i, first = 1;
        for (i = 2; i < argc; i++) {
            strcat(cmd, argv[i]);
            strcat(cmd, " ");
        }
        memset(&si, 0, sizeof si);
        si.cb = sizeof si;
        if (!CreateProcessA(NULL, cmd, NULL, NULL, FALSE, DEBUG_ONLY_THIS_PROCESS, NULL, NULL, &si, &pi)) return printf("cannot start, error %lu\n", GetLastError()), 2;
        for (;;) {
            DWORD cont = DBG_EXCEPTION_NOT_HANDLED;
            if (!WaitForDebugEvent(&ev, INFINITE)) return 2;
            if (ev.dwDebugEventCode == CREATE_PROCESS_DEBUG_EVENT) CloseHandle(ev.u.CreateProcessInfo.hFile);
            else if (ev.dwDebugEventCode == LOAD_DLL_DEBUG_EVENT) CloseHandle(ev.u.LoadDll.hFile);
            else if (ev.dwDebugEventCode == EXIT_PROCESS_DEBUG_EVENT) return 0;
            else if (ev.dwDebugEventCode == EXCEPTION_DEBUG_EVENT && ev.u.Exception.ExceptionRecord.ExceptionCode == EXCEPTION_BREAKPOINT && first) {
                first = 0;                               /* the loader's own breakpoint */
                cont = DBG_CONTINUE;
                if (!strcmp(argv[1], "dbghide")) {
                    struct { void *r1; unsigned char *peb; void *r2[4]; } pbi;
                    unsigned char zero = 0;
                    extern LONG NTAPI NtQueryInformationProcess(HANDLE, int, void *, ULONG, ULONG *);
                    if (!NtQueryInformationProcess(pi.hProcess, 0, &pbi, sizeof pbi, 0) && WriteProcessMemory(pi.hProcess, pbi.peb + 2, &zero, 1, 0))
                        puts("debugger: BeingDebugged cleared in the PEB");
                }
            }
            ContinueDebugEvent(ev.dwProcessId, ev.dwThreadId, cont);
        }
    }
    if (argc == 3 && !strcmp(argv[1], "attach")) {
        /* try to become the debugger of a process that is already running */
        DWORD pid = strtoul(argv[2], 0, 10);
        if (!DebugActiveProcess(pid)) return printf("attach failed, error %lu\n", GetLastError()), 1;
        DebugSetProcessKillOnExit(FALSE);
        DebugActiveProcessStop(pid);
        return puts("attach worked"), 0;
    }
    if (argc == 2) {
        HANDLE h = OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_LIMITED_INFORMATION, FALSE, strtoul(argv[1], 0, 10));
        if (!h) return printf("open failed, error %lu\n", GetLastError()), 1;
        try_read(h, "fresh handle");
        return 0;
    }
    puts("peek64.exe PID | attach PID | run CMDLINE | dbg CMDLINE | dbghide CMDLINE");
    return 2;
}
