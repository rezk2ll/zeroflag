/* PuzzleMaker64 - practice target for lesson 11 (following a byte with x64dbg's info pane).
   A license byte travels through the stack before the program decides what to show.
   It also quits silently when it sees a debugger (IsDebuggerPresent). */
#include <windows.h>

enum { ID_EXPORT = 100, ID_STATE };
static HWND hMain, hState;

__attribute__((noinline)) static int key_valid(void)
{
    char buf[64] = {0};
    DWORD got = 0;
    HANDLE h = CreateFileA("puzzle.key", GENERIC_READ, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (h == INVALID_HANDLE_VALUE) return 0;
    ReadFile(h, buf, sizeof buf - 1, &got, NULL);
    CloseHandle(h);
    if (got < 12 || buf[0] != 'P' || buf[1] != 'M') return 0;
    unsigned sum = 0;
    for (int i = 0; i < 12; i++) sum += (unsigned char)buf[i];
    return sum % 64 == 0x15;
}

__attribute__((noinline)) static void read_license(char *state)
{
    *state = 0;                         /* assume unregistered */
    if (!key_valid()) return;
    *state = 1;
}

static void show_state(void)
{
    char reg;
    read_license(&reg);
    SetWindowTextA(hMain, reg ? "PuzzleMaker 64" : "PuzzleMaker 64 - unregistered");
    SetWindowTextA(hState, reg ? "Thank you for registering!" : "Unregistered: export is disabled.");
}

static void do_export(HWND w)
{
    char reg;
    read_license(&reg);
    if (reg) MessageBoxA(w, "Puzzle exported to puzzle.html.", "PuzzleMaker 64", MB_OK | MB_ICONINFORMATION);
    else MessageBoxA(w, "Export is not available in the unregistered version.", "PuzzleMaker 64", MB_OK | MB_ICONWARNING);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == ID_EXPORT) { do_export(w); return 0; }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    if (IsDebuggerPresent()) ExitProcess(0);        /* no message, it just leaves */
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "PuzzleMaker64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("PuzzleMaker64", "PuzzleMaker 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 420, 160, NULL, NULL, hi, NULL);
    CreateWindowA("BUTTON", "Export as HTML", WS_CHILD | WS_VISIBLE, 20, 20, 140, 28, hMain, (HMENU)ID_EXPORT, hi, NULL);
    hState = CreateWindowA("STATIC", "", WS_CHILD | WS_VISIBLE, 20, 65, 360, 20, hMain, (HMENU)ID_STATE, hi, NULL);
    show_state();
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
