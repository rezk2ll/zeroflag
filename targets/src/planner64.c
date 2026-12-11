/* TaskPlanner64 - practice target for lesson 12 (guiding a program by multiple patching).
   The registration routine has several checks, a strange error message for a bad serial,
   and it reaches the goodboy only through a table of function pointers (no direct jump). */
#include <windows.h>

enum { ID_NAME = 100, ID_SERIAL, ID_REG, ID_STATE };
static HWND hMain, hName, hSerial, hReg, hState;

typedef void (*outcome_fn)(HWND);
static void bad_serial(HWND w);
static void good_serial(HWND w);
static outcome_fn outcome[2] = { bad_serial, good_serial };   /* lives in .data */

static void show_state(void)
{
    int reg = GetFileAttributesA("taskplanner.key") != INVALID_FILE_ATTRIBUTES;
    SetWindowTextA(hState, reg ? "Status: registered" : "Status: unregistered (max. 10 tasks)");
    EnableWindow(hReg, !reg);
}

static void bad_serial(HWND w)
{
    MessageBoxA(w, "The serial you entered is not valid.", "TaskPlanner 64", MB_OK | MB_ICONERROR);
}

static void good_serial(HWND w)
{
    char name[64];
    DWORD put;
    GetWindowTextA(hName, name, sizeof name);
    HANDLE h = CreateFileA("taskplanner.key", GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
    WriteFile(h, name, lstrlenA(name), &put, NULL);
    CloseHandle(h);
    MessageBoxA(w, "Thank you! TaskPlanner 64 is now registered.", "TaskPlanner 64", MB_OK | MB_ICONINFORMATION);
    show_state();
}

__attribute__((noinline)) static unsigned name_sum(const char *s)
{
    unsigned v = 0;
    for (int i = 0; s[i]; i++) v = v * 7 + (unsigned char)s[i];
    return v;
}

__attribute__((noinline)) static int digits(const char *s, int n)
{
    int v = 0;
    for (int i = 0; i < n; i++) {
        if (s[i] < '0' || s[i] > '9') return -1;
        v = v * 10 + (s[i] - '0');
    }
    return v;
}

static void do_register(HWND w)
{
    char name[64], serial[32];
    GetWindowTextA(hName, name, sizeof name);
    GetWindowTextA(hSerial, serial, sizeof serial);
    if (!name[0] || !serial[0]) {
        MessageBoxA(w, "Please enter your name and serial.", "TaskPlanner 64", MB_OK);
        return;
    }
    /* serial looks like TP64-1234-5678 */
    if (lstrlenA(serial) != 14 || serial[4] != '-' || serial[9] != '-') {
        MessageBoxA(w, "Error 0x1F: task database index is damaged.", "TaskPlanner 64", MB_OK | MB_ICONERROR);
        return;
    }
    unsigned v = name_sum(name);
    int ok = 1;
    if (digits(serial + 5, 4) != (int)(v % 10000)) ok = 0;
    if (digits(serial + 10, 4) != (int)((v / 10000) % 10000)) ok = 0;
    if (serial[0] != 'T' || serial[1] != 'P') ok = 0;
    outcome[ok](w);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == ID_REG) { do_register(w); return 0; }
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
    wc.lpszClassName = "TaskPlanner64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("TaskPlanner64", "TaskPlanner 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 440, 200, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "Name:", WS_CHILD | WS_VISIBLE, 20, 20, 60, 20, hMain, NULL, hi, NULL);
    hName = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 90, 18, 200, 22,
                          hMain, (HMENU)ID_NAME, hi, NULL);
    CreateWindowA("STATIC", "Serial:", WS_CHILD | WS_VISIBLE, 20, 52, 60, 20, hMain, NULL, hi, NULL);
    hSerial = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 90, 50, 200, 22,
                            hMain, (HMENU)ID_SERIAL, hi, NULL);
    hReg = CreateWindowA("BUTTON", "Register", WS_CHILD | WS_VISIBLE, 300, 48, 100, 26, hMain, (HMENU)ID_REG, hi, NULL);
    hState = CreateWindowA("STATIC", "", WS_CHILD | WS_VISIBLE, 20, 100, 380, 20, hMain, (HMENU)ID_STATE, hi, NULL);
    show_state();
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
