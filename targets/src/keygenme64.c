/* KeygenMe64 - practice target for lesson 17 (basic self-keygenning).
   The right serial is calculated from the name and kept in memory right next to the badboy. */
#include <windows.h>

enum { ID_NAME = 106, ID_SERIAL = 107, ID_CHECK = 108 };
static HWND hMain;

__attribute__((noinline)) static void check(HWND w)
{
    char name[26], serial[32], good[32];
    if (!GetDlgItemTextA(w, ID_NAME, name, sizeof name) || !GetDlgItemTextA(w, ID_SERIAL, serial, sizeof serial)) {
        MessageBoxA(w, "Please enter a name and a serial.", "KeygenMe 64", MB_OK);
        return;
    }
    int len = lstrlenA(name);
    unsigned v = 0;
    for (int i = 0; i < len; i++) {
        unsigned c = (unsigned char)name[i];
        v += c * c;                      /* square of the character */
        v += c >> 1;                     /* plus half of it */
    }
    v = v * len ^ 0x151;
    wsprintfA(good, "%u-%X", v, len * 0x64);
    if (lstrcmpA(good, serial) == 0)
        MessageBoxA(w, "Well done! Now write a keygen :)", "KeygenMe 64", MB_OK | MB_ICONINFORMATION);
    else
        MessageBoxA(w, "Sorry, wrong serial. Try again!", "KeygenMe 64", MB_OK | MB_ICONERROR);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == ID_CHECK) { check(w); return 0; }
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
    wc.lpszClassName = "KeygenMe64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("KeygenMe64", "KeygenMe 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 420, 170, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "Name:", WS_CHILD | WS_VISIBLE, 20, 20, 60, 20, hMain, NULL, hi, NULL);
    CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 90, 18, 200, 22, hMain,
                  (HMENU)ID_NAME, hi, NULL);
    CreateWindowA("STATIC", "Serial:", WS_CHILD | WS_VISIBLE, 20, 52, 60, 20, hMain, NULL, hi, NULL);
    CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 90, 50, 200, 22, hMain,
                  (HMENU)ID_SERIAL, hi, NULL);
    CreateWindowA("BUTTON", "Check", WS_CHILD | WS_VISIBLE, 300, 48, 90, 26, hMain, (HMENU)ID_CHECK, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
