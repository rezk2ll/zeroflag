/* Practice target for lessons 21-23: one program, protected three different ways by lena_protect.py.
   It uses a handful of APIs, so its import table is worth rebuilding. */
#include <windows.h>
#ifndef TITLE
#define TITLE "UnpackMe 64"
#endif

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    char text[160];
    SYSTEMTIME t;
    GetLocalTime(&t);
    wsprintfA(text, "Unpacked and running at %02d:%02d. Uptime %lu s. Now dump me!", t.wHour, t.wMinute,
              GetTickCount() / 1000);
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "ProtectMe64";
    RegisterClassA(&wc);
    HWND h = CreateWindowA("ProtectMe64", TITLE, WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                           CW_USEDEFAULT, CW_USEDEFAULT, 480, 130, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", text, WS_CHILD | WS_VISIBLE, 20, 30, 440, 20, h, (HMENU)100, hi, NULL);
    MessageBeep(MB_OK);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
