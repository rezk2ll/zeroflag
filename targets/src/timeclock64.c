/* Second practice target for lesson 36 ("template B"): "TimeClock 64", by the same author as
   TimeClock 64, with the same name scheme (abbreviation "TC") plus a machine ID.
   - The machine ID is 8 hex digits (from the serial number of drive C:), shown in the registration box.
   - The serial is: <name part> "-TC-" <5 groups of 5 characters calculated from the ID>.
     The name part is WeekPlanner's number (letter * K - 1, added up, K for "TC"), without "WPK-".
     Each group: x = 1505h + group * 101h; for every character of the ID (in capitals): x = x * 33 XOR c;
     then 5 characters from "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 5 bits of x each, lowest bits first. */
#include <windows.h>

#define IDD_REG    101
#define IDC_NAME   1001
#define IDC_SERIAL 1002

static char g_in_name[64], g_in_serial[64], g_id[16];             /* straight from the registration box */
static struct { char name[64]; char serial[64]; int letters; } g_reg;
static char g_about_name[64];                           /* for the About box */
static char g_work[64];                                 /* the name, in capitals, for the calculation */
static int g_registered;
static const char *KEYFILE = ".\\timeclock.key";
static const char ALPHABET[] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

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

static __attribute__((noinline)) DWORD NamePart(const char *name)
{
    DWORD k = ProductConstant(g_product);
    lstrcpyA(g_work, name);
    ToUpper(g_work);
    DWORD s = 0;
    for (const volatile char *p = g_work; *p; p++) {
        if (*p == ' ') continue;
        s += (BYTE)*p * k - 1;
    }
    return s;
}

static __attribute__((noinline)) void IdPart(const char *id, char *out)
{
    char u[16];
    lstrcpynA(u, id, sizeof u);
    ToUpper(u);
    for (int g = 0; g < 5; g++) {
        DWORD x = 0x1505 + g * 0x101;
        for (const volatile char *p = u; *p; p++) x = x * 33 ^ (BYTE)*p;
        for (int j = 0; j < 5; j++) *out++ = ALPHABET[(x >> (5 * j)) & 31];
        if (g < 4) *out++ = '-';
    }
    *out = 0;
}

static __attribute__((noinline)) void MakeSerial(const char *name, char *out)
{
    char ids[40];
    wsprintfA(out, "%lu", NamePart(name));
    lstrcatA(out, "-TC-");
    IdPart(g_id, ids);
    lstrcatA(out, ids);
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
    case WM_INITDIALOG: SetDlgItemTextA(d, 1003, g_id); return TRUE;
    case WM_COMMAND:
        if (LOWORD(wp) == IDOK) {
            GetDlgItemTextA(d, IDC_NAME, g_in_name, sizeof g_in_name);
            GetDlgItemTextA(d, IDC_SERIAL, g_in_serial, sizeof g_in_serial);
            int r = CheckSerial();
            if (r < 0) MessageBoxA(d, "Please enter a name of at least 3 letters.", "TimeClock 64", MB_ICONEXCLAMATION);
            else if (!r) MessageBoxA(d, "Wrong serial number. Please check it and try again.", "TimeClock 64", MB_ICONERROR);
            else {
                char s[128];
                wsprintfA(s, "Thank you for registering, %s!", g_about_name);
                MessageBoxA(d, s, "TimeClock 64", MB_ICONINFORMATION);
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
            if (g_registered) wsprintfA(s, "TimeClock 64 v1.4\n\nRegistered to %s.", g_about_name);
            else lstrcpyA(s, "TimeClock 64 v1.4\n\nUnregistered copy.");
            MessageBoxA(w, s, "About TimeClock 64", MB_ICONINFORMATION);
            break;
        }
        case 103:
            if (DialogBoxParamA(GetModuleHandleA(NULL), MAKEINTRESOURCEA(IDD_REG), w, RegProc, 0))
                SetWindowTextA(w, "TimeClock 64");
            break;
        }
        return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    lstrcpyA(g_product, "TC");
    DWORD vs = 0;
    GetVolumeInformationA("C:\\", NULL, 0, &vs, NULL, NULL, NULL, 0);
    wsprintfA(g_id, "%08X", vs);              /* the machine ID */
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
    wc.lpszClassName = "TTimeClock";
    RegisterClassA(&wc);
    HMENU menu = CreateMenu(), file = CreateMenu(), help = CreateMenu();
    AppendMenuA(file, MF_STRING, 101, "E&xit");
    if (!g_registered) AppendMenuA(help, MF_STRING, 103, "&Register...");
    AppendMenuA(help, MF_STRING, 102, "&About");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)file, "&File");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)help, "&Help");
    CreateWindowA("TTimeClock", g_registered ? "TimeClock 64" : "TimeClock 64 - Unregistered",
                  WS_OVERLAPPEDWINDOW | WS_VISIBLE, 200, 120, 360, 220, NULL, menu, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
