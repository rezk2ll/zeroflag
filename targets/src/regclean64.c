/* Practice target for lesson 24: a "registry cleaner" whose registration check sits behind
   the Register button. The release is packed with lena_protect.py, so the check can't be
   patched in the file: the code there is encrypted. Patch it at runtime with a loader. */
#include <windows.h>

static HWND hName, hSerial, hStatus, hMain;

static __attribute__((noinline)) int serial_ok(const char *name, const char *serial)
{
    unsigned x = 0x1505;
    int n = 0;
    for (const char *p = name; *p; p++, n++) x = (x * 31) ^ (unsigned char)*p;
    if (n < 4) return 0;
    char want[32];
    wsprintfA(want, "RC-%05u-%c", x % 100000, 'A' + x % 26);
    return lstrcmpA(want, serial) == 0;
}

static void do_register(void)
{
    char name[64], serial[64];
    GetWindowTextA(hName, name, sizeof name);
    GetWindowTextA(hSerial, serial, sizeof serial);
    if (serial_ok(name, serial)) {
        MessageBoxA(hMain, "Thank you for registering RegClean 64!", "Registered", MB_ICONINFORMATION);
        SetWindowTextA(hMain, "RegClean 64 - Registered");
        SetWindowTextA(hStatus, "Full version: all 1,024 registry problems can be fixed.");
    } else
        MessageBoxA(hMain, "Invalid registration code.", "RegClean 64", MB_ICONERROR);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == 103) { do_register(); return 0; }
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
    wc.lpszClassName = "RegClean64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("RegClean64", "RegClean 64 - UNREGISTERED", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 440, 220, NULL, NULL, hi, NULL);
    hStatus = CreateWindowA("STATIC", "Scan found 1,024 registry problems. Register to fix them.",
                            WS_CHILD | WS_VISIBLE, 20, 15, 400, 20, hMain, (HMENU)100, hi, NULL);
    CreateWindowA("STATIC", "Name:", WS_CHILD | WS_VISIBLE, 20, 50, 60, 20, hMain, NULL, hi, NULL);
    hName = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL,
                          90, 48, 300, 22, hMain, (HMENU)101, hi, NULL);
    CreateWindowA("STATIC", "Serial:", WS_CHILD | WS_VISIBLE, 20, 85, 60, 20, hMain, NULL, hi, NULL);
    hSerial = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL,
                            90, 83, 300, 22, hMain, (HMENU)102, hi, NULL);
    CreateWindowA("BUTTON", "Register", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON,
                  160, 125, 100, 28, hMain, (HMENU)103, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        if (!IsDialogMessageA(hMain, &msg)) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    }
    return 0;
}
