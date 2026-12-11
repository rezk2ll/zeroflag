/* Practice target for lesson 39: "Video Converter 64". It converts nothing (Lena's didn't either: she left
   out the codecs). The registration check lives in reg64.dll (Blowfish): RegVerify writes a license
   number into regstate as text, and the program turns that into "registered" with atoi.
   build.sh protects the program with lena_protect.py (imports, stolen bytes, code CRC: our "ASProtect")
   and compresses reg64.dll with lena_compact.py (our "PECompact"), as Lena's target was. */
#include <windows.h>
#include <stdlib.h>

__declspec(dllimport) int RegVerify(const char *product, char *out);

static const char PRODUCT[] = "Video Converter 64 v1.0";
static char regstate[16];            /* the "pointer": RegVerify's answer, as text */
static int registered;               /* what the program makes of it */
static HWND mainwnd;

enum { ID_CONVERT = 1, ID_REGISTER, ID_ABOUT, ID_EXIT, ID_KEY = 10, ID_OK, ID_CANCEL, ID_BUY = 20, ID_TRIAL };

static const char *status = "Unregistered";

static __attribute__((noinline)) void make_registered(void) { registered = 1; status = "Registered"; }
static __attribute__((noinline)) void make_unregistered(void) { registered = 0; status = "Unregistered"; }

static __attribute__((noinline)) void check_registration(void)
{
    RegVerify(PRODUCT, regstate);
    int license = atoi(regstate);
    if (license <= 0 || license >= 99999) make_unregistered();
    else make_registered();
}

static void show_state(void)
{
    char t[96];
    wsprintfA(t, "%s - %s", PRODUCT, status);
    SetWindowTextA(mainwnd, t);
}

/* ---- the "Please purchase" window, a window of its own (no MessageBox) */
static LRESULT CALLBACK nagproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && (LOWORD(wp) == ID_BUY || LOWORD(wp) == ID_TRIAL)) { DestroyWindow(w); return 0; }
    if (m == WM_DESTROY) { EnableWindow(mainwnd, TRUE); SetForegroundWindow(mainwnd); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

static void nag(void)
{
    HINSTANCE hi = GetModuleHandleA(NULL);
    HWND w = CreateWindowA("TVCNag", "Video Converter 64 - Trial", WS_POPUP | WS_CAPTION | WS_SYSMENU | WS_VISIBLE,
                           200, 200, 360, 170, mainwnd, NULL, hi, NULL);
    CreateWindowA("STATIC", "This trial version doesn't convert.\nPlease purchase Video Converter 64.",
                  WS_CHILD | WS_VISIBLE, 16, 16, 320, 40, w, NULL, hi, NULL);
    CreateWindowA("BUTTON", "Buy now", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON, 60, 80, 100, 26, w, (HMENU)ID_BUY, hi, NULL);
    CreateWindowA("BUTTON", "Continue trial", WS_CHILD | WS_VISIBLE, 180, 80, 120, 26, w, (HMENU)ID_TRIAL, hi, NULL);
    EnableWindow(mainwnd, FALSE);
}

static void convert(void)
{
    if (!registered) { nag(); return; }
    MessageBoxA(mainwnd, "Title 1 converted.\n(Well, not really: there are no codecs. But you're registered!)",
                "Video Converter 64", MB_ICONINFORMATION);
}

/* ---- the registration window */
static LRESULT CALLBACK regproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == ID_OK) {
        char key[64], path[MAX_PATH];
        GetDlgItemTextA(w, ID_KEY, key, sizeof key);
        int n = GetModuleFileNameA(NULL, path, MAX_PATH);
        while (n > 0 && path[n - 1] != '\\') n--;
        lstrcpyA(path + n, "reg64.ini");
        WritePrivateProfileStringA("Registration", "Key", key, path);
        check_registration();
        show_state();
        if (registered) MessageBoxA(w, "Thank you for registering!", "Video Converter 64", MB_ICONINFORMATION);
        else MessageBoxA(w, "This key is not valid.", "Video Converter 64", MB_ICONERROR);
        DestroyWindow(w);
        return 0;
    }
    if (m == WM_COMMAND && LOWORD(wp) == ID_CANCEL) { DestroyWindow(w); return 0; }
    if (m == WM_DESTROY) { EnableWindow(mainwnd, TRUE); SetForegroundWindow(mainwnd); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

static void register_window(void)
{
    HINSTANCE hi = GetModuleHandleA(NULL);
    HWND w = CreateWindowA("TVCRegister", "Register Video Converter 64", WS_POPUP | WS_CAPTION | WS_SYSMENU | WS_VISIBLE,
                           180, 180, 380, 150, mainwnd, NULL, hi, NULL);
    CreateWindowA("STATIC", "Key (16 hex digits):", WS_CHILD | WS_VISIBLE, 16, 16, 140, 20, w, NULL, hi, NULL);
    CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 160, 14, 190, 22, w, (HMENU)ID_KEY, hi, NULL);
    CreateWindowA("BUTTON", "OK", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON, 90, 60, 90, 26, w, (HMENU)ID_OK, hi, NULL);
    CreateWindowA("BUTTON", "Cancel", WS_CHILD | WS_VISIBLE, 200, 60, 90, 26, w, (HMENU)ID_CANCEL, hi, NULL);
    EnableWindow(mainwnd, FALSE);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    switch (m) {
    case WM_CREATE: {
        HINSTANCE hi = ((CREATESTRUCTA *)lp)->hInstance;
        CreateWindowA("STATIC", "Source: DVD drive", WS_CHILD | WS_VISIBLE, 16, 16, 300, 20, w, NULL, hi, NULL);
        CreateWindowA("STATIC", "Title 1   1:52:07   MPEG-2", WS_CHILD | WS_VISIBLE, 16, 40, 300, 20, w, NULL, hi, NULL);
        CreateWindowA("BUTTON", "Convert", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON, 16, 76, 100, 28, w, (HMENU)ID_CONVERT, hi, NULL);
        return 0;
    }
    case WM_COMMAND:
        switch (LOWORD(wp)) {
        case ID_CONVERT: convert(); break;
        case ID_REGISTER: register_window(); break;
        case ID_ABOUT: MessageBoxA(w, "Video Converter 64 v1.0\n\nA lena151 lesson 39 target.", "About", MB_ICONINFORMATION); break;
        case ID_EXIT: DestroyWindow(w); break;
        }
        return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WNDCLASSA wc = {0};
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpfnWndProc = nagproc; wc.lpszClassName = "TVCNag"; RegisterClassA(&wc);
    wc.lpfnWndProc = regproc; wc.lpszClassName = "TVCRegister"; RegisterClassA(&wc);
    wc.lpfnWndProc = wndproc; wc.lpszClassName = "TVideoConverter"; RegisterClassA(&wc);
    HMENU menu = CreateMenu(), file = CreateMenu(), help = CreateMenu();
    AppendMenuA(file, MF_STRING, ID_EXIT, "E&xit");
    AppendMenuA(help, MF_STRING, ID_REGISTER, "&Register...");
    AppendMenuA(help, MF_STRING, ID_ABOUT, "&About");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)file, "&File");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)help, "&Help");
    mainwnd = CreateWindowA("TVideoConverter", PRODUCT, WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                            CW_USEDEFAULT, CW_USEDEFAULT, 420, 200, NULL, menu, hi, NULL);
    check_registration();
    show_state();
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
