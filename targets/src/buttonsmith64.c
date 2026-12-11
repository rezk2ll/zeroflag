/* Practice target for lesson 35: "ButtonSmith 64", a little web-button maker, protected with
   lena_poly.py (a polymorphic protector).
   - Three of the six button styles are locked in the trial version.
   - IsRegistered() always starts with "registered = 0" (a byte on the stack) and only sets it to 1
     when the key in buttonsmith.key is right. It's asked every time something is locked.
   - At startup, a registered copy is checked once more (DoubleCheck): a key that doesn't pass the
     second test quietly ends the program. A WinMain JE jumps past that call when not registered.
   - The title (set in WM_CREATE), the locked styles and the About box ask IsRegistered() again. */
#include <windows.h>

static const char *KEYFILE = ".\\buttonsmith.key";
static const char *STYLES[6] = { "Plain", "Rounded", "Flat", "Glass", "Neon", "Chrome" };
static HWND g_wnd, g_list, g_edit, g_status;

/* key: BS64-XXXXXXXX-YYYY  (X: hash of the name, Y: a second hash, only DoubleCheck looks at it) */
static DWORD hash1(const char *s)
{
    DWORD h = 0x811C9DC5;
    for (; *s; s++) h = (h ^ (BYTE)(ULONG_PTR)CharUpperA((LPSTR)(ULONG_PTR)(BYTE)*s)) * 0x01000193;
    return h;
}
static DWORD hash2(const char *s)
{
    DWORD h = 0x35;
    for (; *s; s++) h = h * 31 + (BYTE)(ULONG_PTR)CharUpperA((LPSTR)(ULONG_PTR)(BYTE)*s);
    return h & 0xFFFF;
}
static __attribute__((noinline)) int key_ok(const char *name, const char *code)
{
    char want[32], first[16];
    if (!name[0] || lstrlenA(code) < 13) return 0;
    wsprintfA(want, "BS64-%08X", hash1(name));
    lstrcpynA(first, code, 14);                         /* the first 13 characters */
    return !lstrcmpiA(want, first);
}

static __attribute__((noinline)) BYTE IsRegistered(void)
{
    volatile BYTE registered = 0;                       /* always start unregistered */
    char name[64], code[64];
    GetPrivateProfileStringA("Key", "Name", "", name, sizeof name, KEYFILE);
    GetPrivateProfileStringA("Key", "Code", "", code, sizeof code, KEYFILE);
    if (key_ok(name, code)) registered = 1;
    return registered;
}

/* a registered copy is checked once more: the last part of the key */
static __attribute__((noinline)) void DoubleCheck(void)
{
    char name[64], code[64], want[8];
    GetPrivateProfileStringA("Key", "Name", "", name, sizeof name, KEYFILE);
    GetPrivateProfileStringA("Key", "Code", "", code, sizeof code, KEYFILE);
    wsprintfA(want, "%04X", hash2(name));
    if (lstrlenA(code) != 18 || lstrcmpiA(code + 14, want))
        ExitProcess(0);                                 /* no message: just gone */
}

static void MakeButton(void)
{
    char text[64], msg[200];
    int s = (int)SendMessageA(g_list, LB_GETCURSEL, 0, 0);
    if (s < 0) s = 0;
    if (s >= 3 && !IsRegistered()) {
        MessageBoxA(g_wnd, "This style is locked in the trial version.\n"
                    "Please register ButtonSmith 64 to use all six styles.", "ButtonSmith 64", MB_ICONEXCLAMATION);
        return;
    }
    GetWindowTextA(g_edit, text, sizeof text);
    wsprintfA(msg, "Made the button \"%s\" in the %s style.", text, STYLES[s]);
    SetWindowTextA(g_status, msg);
}

static void About(void)
{
    MessageBoxA(g_wnd, IsRegistered() ? "ButtonSmith 64 v2.5\n\nRegistered version. Thank you!"
                : "ButtonSmith 64 v2.5\n\nTrial version: the Glass, Neon and Chrome styles are locked.",
                "About ButtonSmith 64", MB_ICONINFORMATION);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    switch (m) {
    case WM_CREATE: {
        HINSTANCE hi = ((CREATESTRUCTA *)lp)->hInstance;
        g_wnd = w;
        SetWindowTextA(w, IsRegistered() ? "ButtonSmith 64" : "ButtonSmith 64 - Trial");
        g_list = CreateWindowA("LISTBOX", "", WS_CHILD | WS_VISIBLE | WS_BORDER, 10, 10, 160, 110, w, (HMENU)10, hi, NULL);
        for (int i = 0; i < 6; i++) SendMessageA(g_list, LB_ADDSTRING, 0, (LPARAM)STYLES[i]);
        SendMessageA(g_list, LB_SETCURSEL, 0, 0);
        g_edit = CreateWindowA("EDIT", "Click me", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 180, 10, 190, 24, w, (HMENU)11, hi, NULL);
        CreateWindowA("BUTTON", "Make", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON, 180, 44, 90, 28, w, (HMENU)12, hi, NULL);
        g_status = CreateWindowA("STATIC", "Pick a style and make a button.", WS_CHILD | WS_VISIBLE, 10, 130, 360, 40, w, (HMENU)13, hi, NULL);
        return 0;
    }
    case WM_COMMAND:
        switch (LOWORD(wp)) {
        case 12: MakeButton(); break;
        case 101: DestroyWindow(w); break;
        case 102: About(); break;
        }
        return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    if (IsRegistered()) DoubleCheck();
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "TButtonForm";
    RegisterClassA(&wc);
    HMENU menu = CreateMenu(), file = CreateMenu(), help = CreateMenu();
    AppendMenuA(file, MF_STRING, 101, "E&xit");
    AppendMenuA(help, MF_STRING, 102, "&About");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)file, "&File");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)help, "&Help");
    CreateWindowA("TButtonForm", "ButtonSmith 64",
                  WS_OVERLAPPEDWINDOW | WS_VISIBLE, 200, 120, 400, 240, NULL, menu, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
