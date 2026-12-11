/* RegisterMe64 - practice target for lesson 3 (64-bit remake). */
#include <windows.h>

static volatile int registered = 0;   /* nothing in the program ever sets this */

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    if (!registered)
        MessageBoxA(NULL, "Remove the nag screens to make this program registered.\n"
                          "There are two of them: this one and the one when you close the program.",
                    "RegisterMe 64 - starting nag", MB_OK | MB_ICONINFORMATION);

    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_WINDOW + 1);
    wc.lpszClassName = "RegisterMe64";
    RegisterClassA(&wc);
    HWND w = CreateWindowA("RegisterMe64", "RegisterMe 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                           CW_USEDEFAULT, CW_USEDEFAULT, 420, 200, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "This is the main program window. Close it when you are done.",
                  WS_CHILD | WS_VISIBLE, 20, 40, 380, 40, w, NULL, hi, NULL);

    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageA(&msg);
    }

    MessageBoxA(NULL, "Again a nag :) Remove me too!", "RegisterMe 64 - closing nag",
                MB_OK | MB_ICONINFORMATION);
    ExitProcess(0);
}
