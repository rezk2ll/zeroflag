/* Practice target for lesson 25: protected with lena_protect.py using anti-debug, import
   elimination and API redirection. One registration routine, used at startup (guardian.key)
   and by the Register button, returns its verdict in AL. */
#include <windows.h>

static HWND hName, hSerial, hStatus, hMain;

static __attribute__((noinline)) char check_reg(const char *name, const char *serial)
{
    unsigned a = 0xC0DE, b = 0;
    int n = lstrlenA(name);
    if (n < 3) return 0;
    for (int i = 0; i < n; i++) { a = a * 33 + (unsigned char)name[i]; b += (unsigned char)name[i] * (i + 1); }
    char want[40];
    wsprintfA(want, "GRD-%04X-%04X", a & 0xFFFF, (b ^ 0x151) & 0xFFFF);
    return lstrcmpA(want, serial) == 0;
}

static void show_state(char reg)
{
    SetWindowTextA(hMain, reg ? "Guardian 64 - Registered" : "Guardian 64 - Trial version");
    SetWindowTextA(hStatus, reg ? "Your files are guarded. Thank you for registering!"
                                : "Trial version: real-time guarding is disabled.");
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == 103) {
        char name[64], serial[64];
        GetWindowTextA(hName, name, sizeof name);
        GetWindowTextA(hSerial, serial, sizeof serial);
        if (check_reg(name, serial)) {
            HANDLE f = CreateFileA("guardian.key", GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
            if (f != INVALID_HANDLE_VALUE) {
                DWORD wr; char buf[140];
                int len = wsprintfA(buf, "%s\r\n%s", name, serial);
                WriteFile(f, buf, len, &wr, NULL);
                CloseHandle(f);
            }
            MessageBoxA(hMain, "Registration successful. Thank you!", "Guardian 64", MB_ICONINFORMATION);
            show_state(1);
        } else
            MessageBoxA(hMain, "Wrong name or serial.", "Guardian 64", MB_ICONERROR);
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

static char registered_at_startup(void)
{
    char buf[140] = {0};
    DWORD rd = 0;
    HANDLE f = CreateFileA("guardian.key", GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    if (f == INVALID_HANDLE_VALUE) return 0;
    ReadFile(f, buf, sizeof buf - 1, &rd, NULL);
    CloseHandle(f);
    char *serial = buf;
    while (*serial && *serial != '\r') serial++;
    if (!*serial) return 0;
    *serial = 0; serial += 2;
    return check_reg(buf, serial);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "Guardian64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("Guardian64", "", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 440, 220, NULL, NULL, hi, NULL);
    hStatus = CreateWindowA("STATIC", "", WS_CHILD | WS_VISIBLE, 20, 15, 400, 20, hMain, (HMENU)100, hi, NULL);
    CreateWindowA("STATIC", "Name:", WS_CHILD | WS_VISIBLE, 20, 50, 60, 20, hMain, NULL, hi, NULL);
    hName = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL,
                          90, 48, 300, 22, hMain, (HMENU)101, hi, NULL);
    CreateWindowA("STATIC", "Serial:", WS_CHILD | WS_VISIBLE, 20, 85, 60, 20, hMain, NULL, hi, NULL);
    hSerial = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL,
                            90, 83, 300, 22, hMain, (HMENU)102, hi, NULL);
    CreateWindowA("BUTTON", "Register", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON,
                  160, 125, 100, 28, hMain, (HMENU)103, hi, NULL);
    show_state(registered_at_startup());
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        if (!IsDialogMessageA(hMain, &msg)) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    }
    return 0;
}
