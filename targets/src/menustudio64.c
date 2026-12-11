/* MenuStudio64 - practice target for lesson 14 (an expired trial, KillTimer, a first inline patch).
   A 30-day trial. Once expired it remembers that in menustudio.dat, even if you set the clock back.
   The nag is started from a timer after the main window is built. */
#include <windows.h>

enum { ID_CODE = 100, ID_CONTINUE, ID_REGISTER, ID_EXIT };
static HWND hMain, hNag, hCode, hContinue;
static HINSTANCE hInst;
static int days_left;

/* the program's "am I licensed?" byte, in the .data section */
__attribute__((section(".data"))) static volatile char g_licensed = 0;

/* returns how many of the 4 checks the code passes; 4 = valid */
__attribute__((noinline)) static int check_code(const char *c)
{
    int score = 0;
    if (lstrlenA(c) == 14) score++;
    if (c[0] == 'M' && c[1] == 'S' && c[2] == '6' && c[3] == '4' && c[4] == '-') score++;
    if (c[9] == '-') score++;
    int sum = 0;
    for (int i = 5; i < 14; i++)
        if (c[i] >= '0' && c[i] <= '9') sum += c[i] - '0';
    if (sum == 60) score++;
    return score;
}

static void load_license(void)
{
    char code[32] = {0};
    DWORD got = 0;
    HANDLE h = CreateFileA("menustudio.key", GENERIC_READ, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (h == INVALID_HANDLE_VALUE) return;
    ReadFile(h, code, sizeof code - 1, &got, NULL);
    CloseHandle(h);
    if (check_code(code) == 4) g_licensed = 1;
}

static void check_trial(void)
{
    struct { FILETIME first; char expired; } d = {0};
    FILETIME now;
    DWORD n = 0;
    GetSystemTimeAsFileTime(&now);
    HANDLE h = CreateFileA("menustudio.dat", GENERIC_READ, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (h != INVALID_HANDLE_VALUE) { ReadFile(h, &d, sizeof d, &n, NULL); CloseHandle(h); }
    if (n != sizeof d) { d.first = now; d.expired = 0; }
    ULARGE_INTEGER a = { .LowPart = d.first.dwLowDateTime, .HighPart = d.first.dwHighDateTime };
    ULARGE_INTEGER b = { .LowPart = now.dwLowDateTime, .HighPart = now.dwHighDateTime };
    LONGLONG used = b.QuadPart > a.QuadPart ? (LONGLONG)((b.QuadPart - a.QuadPart) / 864000000000ULL) : 0;
    if (used >= 30) d.expired = 1;
    days_left = d.expired ? 0 : 30 - (int)used;
    h = CreateFileA("menustudio.dat", GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
    WriteFile(h, &d, sizeof d, &n, NULL);
    CloseHandle(h);
}

static void do_register(void)
{
    char code[32];
    GetWindowTextA(hCode, code, sizeof code);
    if (check_code(code) == 4) {
        DWORD put;
        HANDLE h = CreateFileA("menustudio.key", GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
        WriteFile(h, code, lstrlenA(code), &put, NULL);
        CloseHandle(h);
        g_licensed = 1;
        MessageBoxA(hNag, "Thank you for registering MenuStudio 64!", "MenuStudio 64", MB_OK | MB_ICONINFORMATION);
        DestroyWindow(hNag);
    } else {
        MessageBoxA(hNag, "This registration code is not valid.", "MenuStudio 64", MB_OK | MB_ICONERROR);
    }
}

static LRESULT CALLBACK nagproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND) {
        switch (LOWORD(wp)) {
        case ID_CONTINUE: DestroyWindow(w); break;
        case ID_REGISTER: do_register(); break;
        case ID_EXIT: DestroyWindow(hMain); break;
        }
        return 0;
    }
    if (m == WM_CLOSE) { DestroyWindow(hMain); return 0; }
    if (m == WM_DESTROY) { EnableWindow(hMain, TRUE); SetForegroundWindow(hMain); hNag = NULL; return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

static void show_nag(void)
{
    char text[128];
    if (days_left > 0) wsprintfA(text, "This is a 30-day trial. You have %d days left.", days_left);
    else lstrcpyA(text, "Your trial period has expired. Please register to continue.");
    hNag = CreateWindowA("MenuStudioNag", "Register MenuStudio 64", WS_POPUP | WS_CAPTION | WS_SYSMENU | WS_VISIBLE,
                         200, 200, 440, 190, hMain, NULL, hInst, NULL);
    CreateWindowA("STATIC", text, WS_CHILD | WS_VISIBLE, 20, 15, 400, 20, hNag, NULL, hInst, NULL);
    CreateWindowA("STATIC", "Code:", WS_CHILD | WS_VISIBLE, 20, 52, 50, 20, hNag, NULL, hInst, NULL);
    hCode = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 75, 50, 200, 22,
                          hNag, (HMENU)ID_CODE, hInst, NULL);
    CreateWindowA("BUTTON", "Register", WS_CHILD | WS_VISIBLE, 290, 48, 110, 26, hNag, (HMENU)ID_REGISTER, hInst, NULL);
    hContinue = CreateWindowA("BUTTON", "Continue trial", WS_CHILD | WS_VISIBLE, 75, 100, 130, 28, hNag,
                              (HMENU)ID_CONTINUE, hInst, NULL);
    CreateWindowA("BUTTON", "Exit", WS_CHILD | WS_VISIBLE, 220, 100, 100, 28, hNag, (HMENU)ID_EXIT, hInst, NULL);
    EnableWindow(hContinue, days_left > 0);
    EnableWindow(hMain, FALSE);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_TIMER && wp == 1) {
        KillTimer(w, 1);
        if (!g_licensed) show_nag();
        else SetWindowTextA(w, "MenuStudio 64 - [Untitled] - registered");
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    hInst = hi;
    check_trial();
    load_license();
    WNDCLASSA wc = {0};
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpfnWndProc = nagproc;
    wc.lpszClassName = "MenuStudioNag";
    RegisterClassA(&wc);
    wc.lpfnWndProc = wndproc;
    wc.lpszClassName = "MenuStudio64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("MenuStudio64", "MenuStudio 64 - [Untitled]", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 640, 420, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "(your DVD menu goes here)", WS_CHILD | WS_VISIBLE, 20, 20, 300, 20, hMain, NULL, hi, NULL);
    SetTimer(hMain, 1, 300, NULL);               /* the nag comes after the main window is built */
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
