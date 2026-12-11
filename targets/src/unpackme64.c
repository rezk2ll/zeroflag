/* UnpackMe64 - practice target for lesson 20 (packers: finding OEP and dumping).
   Built normally, then "packed" by lena_pack.py: the program's code is encrypted and a small
   stub, in a new section .lena, decrypts it at startup and jumps to the original entry point. */
#include <windows.h>

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "UnpackMe64";
    RegisterClassA(&wc);
    HWND h = CreateWindowA("UnpackMe64", "UnpackMe 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                           CW_USEDEFAULT, CW_USEDEFAULT, 440, 130, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "I run fine. Now find my OEP and dump me!", WS_CHILD | WS_VISIBLE, 20, 30, 400, 20,
                  h, (HMENU)100, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
