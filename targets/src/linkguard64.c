/* LinkGuard64 - practice target for lesson 16 (reversing using resources).
   A closing nag built from dialog resource 103. Only one of its buttons lets you leave. */
#include <windows.h>

enum { ID_ABOUT = 100, ID_STATE };
static HINSTANCE hInst;
static HWND hMain, hState;

__attribute__((noinline)) static int is_registered(void)
{
    char buf[64] = {0};
    DWORD got = 0;
    HANDLE h = CreateFileA("linkguard.key", GENERIC_READ, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (h == INVALID_HANDLE_VALUE) return 0;
    ReadFile(h, buf, sizeof buf - 1, &got, NULL);
    CloseHandle(h);
    if (got < 8 || buf[0] != 'L' || buf[1] != 'G' || buf[2] != '6' || buf[3] != '4') return 0;
    unsigned x = 0;
    for (DWORD i = 0; i < got; i++) x = x * 33 + (unsigned char)buf[i];
    return (x & 0xFFF) == 0x151;
}

static INT_PTR CALLBACK nagproc(HWND d, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_INITDIALOG) return TRUE;
    if (m == WM_COMMAND) {
        switch (LOWORD(wp)) {
        case 1001: MessageBoxA(d, "Sorry, the web shop is closed today.", "LinkGuard 64", MB_OK); return TRUE;
        case 1002: MessageBoxA(d, "OK, consider yourself reminded.", "LinkGuard 64", MB_OK); return TRUE;
        case 1003: EndDialog(d, 1); return TRUE;
        }
    }
    return FALSE;
}

static INT_PTR CALLBACK aboutproc(HWND d, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_INITDIALOG) return TRUE;
    if (m == WM_COMMAND && LOWORD(wp) == IDOK) { EndDialog(d, 0); return TRUE; }
    return FALSE;
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == ID_ABOUT) {
        DialogBoxParamA(hInst, MAKEINTRESOURCEA(101), w, aboutproc, 0);
        return 0;
    }
    if (m == WM_CLOSE) {
        if (!is_registered())
            DialogBoxParamA(hInst, MAKEINTRESOURCEA(103), w, nagproc, 0);
        DestroyWindow(w);
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    hInst = hi;
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "LinkGuard64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("LinkGuard64", is_registered() ? "LinkGuard 64" : "LinkGuard 64 (unregistered)",
                          WS_OVERLAPPEDWINDOW | WS_VISIBLE, CW_USEDEFAULT, CW_USEDEFAULT, 420, 150, NULL, NULL, hi, NULL);
    CreateWindowA("BUTTON", "About", WS_CHILD | WS_VISIBLE, 20, 20, 100, 28, hMain, (HMENU)ID_ABOUT, hi, NULL);
    hState = CreateWindowA("STATIC", "All your links are checked.", WS_CHILD | WS_VISIBLE, 20, 65, 380, 20, hMain,
                           (HMENU)ID_STATE, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        if (!IsDialogMessageA(hMain, &msg)) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    }
    return 0;
}
