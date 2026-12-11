/* AntiDebug64 - practice target for lesson 19 (debugger detection and anti-anti).
   Five classic checks. Any of them firing ends the program with "Debugger detected". */
#include <windows.h>

static void detected(int n)
{
    char t[64];
    wsprintfA(t, "Debugger detected! (check %d)\nBye.", n);
    MessageBoxA(NULL, t, "AntiDebug 64", MB_OK | MB_ICONSTOP);
    ExitProcess(n);
}

static unsigned char *peb(void)
{
    unsigned char *p;
    __asm__ volatile("movq %%gs:0x60, %0" : "=r"(p));     /* TEB+60h = pointer to the PEB */
    return p;
}

__attribute__((noinline)) static void run_checks(void)
{
    /* 1: the official API */
    if (IsDebuggerPresent()) detected(1);

    /* 2: the same flag, read straight from the PEB (no API to break on) */
    if (peb()[2]) detected(2);

    /* 3: NtGlobalFlag: heap debugging flags 0x70 are set when a debugger started the process */
    if (*(DWORD *)(peb() + 0xBC) & 0x70) detected(3);

    /* 4: asks the kernel whether a debugger is attached */
    BOOL remote = FALSE;
    CheckRemoteDebuggerPresent(GetCurrentProcess(), &remote);
    if (remote) detected(4);

    /* 5: timing: stepping through this loop by hand takes far too long */
    DWORD t0 = GetTickCount();
    volatile unsigned x = 0;
    for (int i = 0; i < 1000; i++) x += i;
    if (GetTickCount() - t0 > 2000) detected(5);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    run_checks();
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "AntiDebug64";
    RegisterClassA(&wc);
    HWND h = CreateWindowA("AntiDebug64", "AntiDebug 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                           CW_USEDEFAULT, CW_USEDEFAULT, 420, 130, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "No debugger detected. Well done!", WS_CHILD | WS_VISIBLE, 20, 30, 380, 20, h,
                  (HMENU)100, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
