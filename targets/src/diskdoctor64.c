/* DiskDoctor64 - practice target for lesson 06 (plain stupid patching).
   The registration check is asked in three separate places. */
#include <windows.h>

enum { ID_SCAN = 101, ID_ABOUT, ID_OUT };
static char owner[64];
static HWND hOut;

/* A valid diskdoctor.key holds "DD64-" followed by the owner's name.
   noinline keeps it a real function with three separate callers. */
__attribute__((noinline)) static int license_ok(void)
{
    char buf[80] = {0};
    DWORD got = 0;
    HANDLE h = CreateFileA("diskdoctor.key", GENERIC_READ, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (h == INVALID_HANDLE_VALUE) return 0;
    ReadFile(h, buf, sizeof buf - 1, &got, NULL);
    CloseHandle(h);
    if (got < 6 || buf[0] != 'D' || buf[1] != 'D' || buf[2] != '6' || buf[3] != '4' || buf[4] != '-')
        return 0;
    lstrcpynA(owner, buf + 5, sizeof owner);
    return 1;
}

static void scan(HWND w)
{
    static const char *drives[] = { "C:", "D:", "E:", "F:", "G:", "H:" };
    char line[400] = "";
    int n = 6;
    if (!license_ok()) {
        n = 2;
        MessageBoxA(w, "Trial version: only the first 2 drives are scanned.\nRegister to scan all drives.",
                    "DiskDoctor 64", MB_OK | MB_ICONINFORMATION);
    }
    for (int i = 0; i < n; i++) {
        lstrcatA(line, drives[i]);
        lstrcatA(line, " healthy   ");
    }
    SetWindowTextA(hOut, line);
}

static void about(HWND w)
{
    char text[200];
    if (!license_ok())
        lstrcpyA(text, "DiskDoctor 64 v1.0\n\nUnregistered copy. Please buy a license!");
    else
        wsprintfA(text, "DiskDoctor 64 v1.0\n\nRegistered to: %s", owner);
    MessageBoxA(w, text, "About DiskDoctor 64", MB_OK | MB_ICONINFORMATION);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND) {
        if (LOWORD(wp) == ID_SCAN) scan(w);
        if (LOWORD(wp) == ID_ABOUT) about(w);
        return 0;
    }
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
    wc.lpszClassName = "DiskDoctor64";
    RegisterClassA(&wc);
    const char *title = license_ok() ? "DiskDoctor 64" : "DiskDoctor 64 - UNREGISTERED TRIAL";
    HWND w = CreateWindowA("DiskDoctor64", title, WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                           CW_USEDEFAULT, CW_USEDEFAULT, 520, 200, NULL, NULL, hi, NULL);
    CreateWindowA("BUTTON", "Scan drives", WS_CHILD | WS_VISIBLE, 20, 20, 110, 26, w, (HMENU)ID_SCAN, hi, NULL);
    CreateWindowA("BUTTON", "About", WS_CHILD | WS_VISIBLE, 140, 20, 80, 26, w, (HMENU)ID_ABOUT, hi, NULL);
    hOut = CreateWindowA("STATIC", "Click 'Scan drives'.", WS_CHILD | WS_VISIBLE, 20, 65, 470, 60, w,
                         (HMENU)ID_OUT, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageA(&msg);
    }
    ExitProcess(0);
}
