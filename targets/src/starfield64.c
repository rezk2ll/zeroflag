/* Practice target for lesson 38: "Starfield 64", a little graphics toy (press Esc to quit).
   Three things look for a debugger, each at a different moment:
     1. lena38.dll, at its entry point, while Windows (or the packer's stub) loads it;
     2. a TLS callback of this program, before its entry point;
     3. the program itself, once it runs: it calls FindWindowA through a pointer that lives in
        lena38.dll (the DLL's export LenaFindWindowA), and reads PEB.BeingDebugged.
   build.sh packs it with lena_protect.py (imports + hide) and lena_header.py (entry point in the header). */
#include <windows.h>

/* the DLL's own import slot for FindWindowA, exported as data */
__declspec(dllimport) extern HWND (WINAPI *LenaFindWindowA)(LPCSTR, LPCSTR);

#define NSTARS 200
static struct { int x, y, z; } stars[NSTARS];
static unsigned seed = 151;
static int rnd(int n) { seed = seed * 1103515245 + 12345; return (int)((seed >> 8) % (unsigned)n); }
static void new_star(int i) { stars[i].x = rnd(2000) - 1000; stars[i].y = rnd(2000) - 1000; stars[i].z = 1 + rnd(1000); }

static void badboy(const char *who)
{
    MessageBoxA(NULL, "Debugger detected!\n\nPlease close your debugger first.", who, MB_ICONERROR);
    ExitProcess(1);
}

/* 2. the TLS callback: Windows calls it before the entry point */
static void NTAPI tls_check(PVOID dll, DWORD reason, PVOID reserved)
{
    BOOL dbg = FALSE;
    if (reason == DLL_PROCESS_ATTACH && CheckRemoteDebuggerPresent(GetCurrentProcess(), &dbg) && dbg)
        badboy("Starfield 64 (TLS)");
}
__attribute__((section(".CRT$XLL"), used)) PIMAGE_TLS_CALLBACK p_tls_check = tls_check;

/* 3. the program's own check */
static __attribute__((noinline)) int debugger_around(void)
{
    if (LenaFindWindowA("OLLYDBG", NULL)) return 1;
    unsigned char *peb = (unsigned char *)__readgsqword(0x60);
    return peb[2];                                    /* PEB.BeingDebugged */
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    switch (m) {
    case WM_CREATE:
        for (int i = 0; i < NSTARS; i++) new_star(i);
        SetTimer(w, 1, 30, NULL);
        return 0;
    case WM_TIMER:
        for (int i = 0; i < NSTARS; i++) if ((stars[i].z -= 8) <= 0) new_star(i);
        InvalidateRect(w, NULL, FALSE);
        return 0;
    case WM_PAINT: {
        PAINTSTRUCT ps; RECT r;
        HDC dc = BeginPaint(w, &ps);
        GetClientRect(w, &r);
        FillRect(dc, &r, (HBRUSH)GetStockObject(BLACK_BRUSH));
        int cx = r.right / 2, cy = r.bottom / 2;
        for (int i = 0; i < NSTARS; i++) {
            int x = cx + stars[i].x * 200 / stars[i].z, y = cy + stars[i].y * 200 / stars[i].z;
            int c = 255 - stars[i].z / 4, s = stars[i].z < 250 ? 2 : 1;
            RECT p = { x, y, x + s, y + s };
            HBRUSH b = CreateSolidBrush(RGB(c, c, c));
            FillRect(dc, &p, b);
            DeleteObject(b);
        }
        EndPaint(w, &ps);
        return 0;
    }
    case WM_KEYDOWN:
        if (wp == VK_ESCAPE) DestroyWindow(w);
        return 0;
    case WM_DESTROY: KillTimer(w, 1); PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    if (debugger_around()) badboy("Starfield 64");
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.lpszClassName = "TStarfield";
    RegisterClassA(&wc);
    HWND w = CreateWindowA("TStarfield", "Starfield 64 - press Esc to quit", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                           CW_USEDEFAULT, CW_USEDEFAULT, 640, 480, NULL, NULL, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
