/* ReverseMe Nags 64 - practice target for lesson 15 (study behaviour, inline patching with a pointer).
   A nag at startup and a nag when closing. The Register button sets a variable that stops the closing nag.
   Goal: remove both nags in the file. */
#include <windows.h>

enum { ID_REG = 100, ID_STATE };
static HWND hMain, hState;
__attribute__((section(".data"))) static volatile char g_registered = 0;

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == ID_REG) {
        g_registered = 1;
        SetWindowTextA(hState, "Registered: the closing nag is gone (until next start).");
        return 0;
    }
    if (m == WM_CLOSE) {
        if (!g_registered)
            MessageBoxA(w, "You still haven't registered ReverseMe Nags 64!", "Closing nag", MB_OK | MB_ICONWARNING);
        DestroyWindow(w);
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    MessageBoxA(NULL, "Welcome to ReverseMe Nags 64.\nThis is the startup nag: remove me!", "Startup nag",
                MB_OK | MB_ICONINFORMATION);
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "ReverseMeNags64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("ReverseMeNags64", "ReverseMe Nags 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 420, 150, NULL, NULL, hi, NULL);
    CreateWindowA("BUTTON", "Register", WS_CHILD | WS_VISIBLE, 20, 20, 120, 28, hMain, (HMENU)ID_REG, hi, NULL);
    hState = CreateWindowA("STATIC", "Not registered.", WS_CHILD | WS_VISIBLE, 20, 65, 380, 20, hMain,
                           (HMENU)ID_STATE, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
