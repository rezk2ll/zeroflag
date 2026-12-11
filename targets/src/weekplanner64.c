/* Practice target for lesson 36: "WeekPlanner 64", keygenning.
   - Unregistered, it starts with its registration box (name + serial).
   - The serial is "WPK-" + a number calculated from the name in capitals: for every letter that isn't
     a space, letter * K - 1, added up (32 bits). K comes from a table of the author's products: one
     scheme for all his programs, only the abbreviation ("WP"), K and the fixed part differ.
   - On the way, the name is copied around a few times (and counted, and kept for the About box):
     a hardware breakpoint on the name finds the calculation only after some detours. */
#include <windows.h>

#define IDD_REG    101
#define IDC_NAME   1001
#define IDC_SERIAL 1002

static char g_in_name[64], g_in_serial[64];             /* straight from the registration box */
static struct { char name[64]; char serial[64]; int letters; } g_reg;
static char g_about_name[64];                           /* for the About box */
static char g_work[64];                                 /* the name, in capitals, for the calculation */
static int g_registered;
static const char *KEYFILE = ".\\weekplanner.key";

/* the author's products: abbreviation -> constant */
static const struct { char abbr[4]; DWORD k; } PRODUCTS[] = {
    { "MC", 0x7A2 }, { "PB", 0x5F1 }, { "TC", 0x3E9 }, { "WP", 0x9C4 }, { "AX", 0x2B7 },
};
static char g_product[4];                               /* which of his programs am I? set at startup */

static const void *volatile g_table = PRODUCTS;          /* (so the compiler really searches the table) */

static __attribute__((noinline)) DWORD ProductConstant(const char *abbr)
{
    const struct { char abbr[4]; DWORD k; } *p = g_table;
    for (int i = 0; i < (int)(sizeof PRODUCTS / sizeof PRODUCTS[0]); i++)
        if (p[i].abbr[0] == abbr[0] && p[i].abbr[1] == abbr[1]) return p[i].k;
    return 0x100;
}

/* how many letters that aren't spaces? (the name needs 3) */
static __attribute__((noinline)) int CountLetters(const char *s)
{
    int n = 0;
    for (; *s; s++) if (*s != ' ') n++;
    return n;
}

static __attribute__((noinline)) void ToUpper(char *s)
{
    for (; *s; s++) if (*s >= 'a' && *s <= 'z') *s -= 0x20;
}

static __attribute__((noinline)) void MakeSerial(const char *name, char *out)
{
    char num[16];
    DWORD k = ProductConstant(g_product);
    lstrcpyA(g_work, name);
    ToUpper(g_work);
    DWORD s = 0;
    for (const volatile char *p = g_work; *p; p++) {
        if (*p == ' ') continue;
        s += (BYTE)*p * k - 1;
    }
    lstrcpyA(out, "WPK-");
    wsprintfA(num, "%lu", s);
    lstrcatA(out, num);
}

/* 1 = right, 0 = wrong, -1 = name too short */
static __attribute__((noinline)) int CheckSerial(void)
{
    char want[64];
    lstrcpynA(g_reg.name, g_in_name, sizeof g_reg.name);
    g_reg.letters = CountLetters(g_reg.name);
    if (g_reg.letters < 3) return -1;
    lstrcpyA(g_about_name, g_reg.name);
    lstrcpynA(g_reg.serial, g_in_serial, sizeof g_reg.serial);
    ToUpper(g_reg.serial);
    MakeSerial(g_reg.name, want);
    return lstrcmpA(want, g_reg.serial) == 0;
}

static INT_PTR CALLBACK RegProc(HWND d, UINT m, WPARAM wp, LPARAM lp)
{
    switch (m) {
    case WM_INITDIALOG: return TRUE;
    case WM_COMMAND:
        if (LOWORD(wp) == IDOK) {
            GetDlgItemTextA(d, IDC_NAME, g_in_name, sizeof g_in_name);
            GetDlgItemTextA(d, IDC_SERIAL, g_in_serial, sizeof g_in_serial);
            int r = CheckSerial();
            if (r < 0) MessageBoxA(d, "Please enter a name of at least 3 letters.", "WeekPlanner 64", MB_ICONEXCLAMATION);
            else if (!r) MessageBoxA(d, "Wrong serial number. Please check it and try again.", "WeekPlanner 64", MB_ICONERROR);
            else {
                char s[128];
                wsprintfA(s, "Thank you for registering, %s!", g_about_name);
                MessageBoxA(d, s, "WeekPlanner 64", MB_ICONINFORMATION);
                WritePrivateProfileStringA("Key", "Name", g_in_name, KEYFILE);
                WritePrivateProfileStringA("Key", "Serial", g_in_serial, KEYFILE);
                g_registered = 1;
                EndDialog(d, 1);
            }
            return TRUE;
        }
        if (LOWORD(wp) == IDCANCEL) { EndDialog(d, 0); return TRUE; }
        break;
    }
    return FALSE;
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    switch (m) {
    case WM_CREATE: {
        HINSTANCE hi = ((CREATESTRUCTA *)lp)->hInstance;
        CreateWindowA("STATIC", "Mon\r\nTue\r\nWed\r\nThu\r\nFri\r\nSat\r\nSun", WS_CHILD | WS_VISIBLE, 10, 10, 80, 120, w, (HMENU)10, hi, NULL);
        return 0;
    }
    case WM_COMMAND:
        switch (LOWORD(wp)) {
        case 101: DestroyWindow(w); break;
        case 102: {
            char s[160];
            if (g_registered) wsprintfA(s, "WeekPlanner 64 v3.1\n\nRegistered to %s.", g_about_name);
            else lstrcpyA(s, "WeekPlanner 64 v3.1\n\nUnregistered copy.");
            MessageBoxA(w, s, "About WeekPlanner 64", MB_ICONINFORMATION);
            break;
        }
        case 103:
            if (DialogBoxParamA(GetModuleHandleA(NULL), MAKEINTRESOURCEA(IDD_REG), w, RegProc, 0))
                SetWindowTextA(w, "WeekPlanner 64");
            break;
        }
        return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    lstrcpyA(g_product, "WP");
    /* a registered copy has its key file: check it quietly */
    GetPrivateProfileStringA("Key", "Name", "", g_in_name, sizeof g_in_name, KEYFILE);
    GetPrivateProfileStringA("Key", "Serial", "", g_in_serial, sizeof g_in_serial, KEYFILE);
    g_registered = g_in_name[0] && CheckSerial() == 1;
    if (!g_registered) DialogBoxParamA(hi, MAKEINTRESOURCEA(IDD_REG), NULL, RegProc, 0);

    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "TWeekPlanner";
    RegisterClassA(&wc);
    HMENU menu = CreateMenu(), file = CreateMenu(), help = CreateMenu();
    AppendMenuA(file, MF_STRING, 101, "E&xit");
    if (!g_registered) AppendMenuA(help, MF_STRING, 103, "&Register...");
    AppendMenuA(help, MF_STRING, 102, "&About");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)file, "&File");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)help, "&Help");
    CreateWindowA("TWeekPlanner", g_registered ? "WeekPlanner 64" : "WeekPlanner 64 - Unregistered",
                  WS_OVERLAPPEDWINDOW | WS_VISIBLE, 200, 120, 360, 220, NULL, menu, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
