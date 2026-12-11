/* Practice target for lesson 37: "WorldClock 64". The program itself has no locks: the lesson is about
   its packing. build.sh protects it with lena_shield.py (anti-debugging, our "MSLRH") and then
   compresses it with lena_compact.py (lesson 32's "PECompact"), like Lena's self-packed target.
   It shows the time in a few cities and ticks every second. */
#include <windows.h>

static const struct { const char *city; int minutes; } CITIES[] = {
    { "UTC", 0 }, { "Brussels", 60 }, { "New York", -300 }, { "Tokyo", 540 }, { "Sydney", 600 },
};
#define NCITIES (int)(sizeof CITIES / sizeof CITIES[0])

static void Format(char *out, int i)
{
    SYSTEMTIME st; FILETIME ft; ULARGE_INTEGER u;
    GetSystemTime(&st);
    SystemTimeToFileTime(&st, &ft);
    u.LowPart = ft.dwLowDateTime; u.HighPart = ft.dwHighDateTime;
    u.QuadPart += (LONGLONG)CITIES[i].minutes * 60 * 10000000LL;
    ft.dwLowDateTime = u.LowPart; ft.dwHighDateTime = u.HighPart;
    FileTimeToSystemTime(&ft, &st);
    wsprintfA(out, "%-10s %02d:%02d:%02d", CITIES[i].city, st.wHour, st.wMinute, st.wSecond);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    switch (m) {
    case WM_CREATE: {
        HINSTANCE hi = ((CREATESTRUCTA *)lp)->hInstance;
        for (int i = 0; i < NCITIES; i++)
            CreateWindowA("STATIC", "", WS_CHILD | WS_VISIBLE, 16, 14 + 24 * i, 260, 20, w, (HMENU)(INT_PTR)(100 + i), hi, NULL);
        SetTimer(w, 1, 1000, NULL);
        SendMessageA(w, WM_TIMER, 1, 0);
        return 0;
    }
    case WM_TIMER: {
        char s[64];
        for (int i = 0; i < NCITIES; i++) { Format(s, i); SetDlgItemTextA(w, 100 + i, s); }
        return 0;
    }
    case WM_COMMAND:
        if (LOWORD(wp) == 1) DestroyWindow(w);
        if (LOWORD(wp) == 2)
            MessageBoxA(w, "WorldClock 64 v1.0\n\nA lena151 lesson 37 target.", "About WorldClock 64", MB_ICONINFORMATION);
        return 0;
    case WM_DESTROY: KillTimer(w, 1); PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "TWorldClock";
    RegisterClassA(&wc);
    HMENU menu = CreateMenu(), file = CreateMenu(), help = CreateMenu();
    AppendMenuA(file, MF_STRING, 1, "E&xit");
    AppendMenuA(help, MF_STRING, 2, "&About");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)file, "&File");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)help, "&Help");
    CreateWindowA("TWorldClock", "WorldClock 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE, 220, 140, 320, 210, NULL, menu, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
