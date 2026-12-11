/* Practice target for lesson 30: a 30-day trial. Its nag texts are UTF-16 and only exist in
   memory: the file holds them scrambled, so a plain string search finds nothing.
   Released packed with lena_protect.py imports. */
#include <windows.h>

#define TRIAL_DAYS 30
static HWND hMain;

/* the texts, XOR 5Ah per byte: built at runtime */
static const unsigned char s_expired[] = {
#define X(c) (c) ^ 0x5A
    X('Y'),X('o'),X('u'),X('r'),X(' '),X('t'),X('r'),X('i'),X('a'),X('l'),X(' '),X('h'),X('a'),X('s'),X(' '),
    X('e'),X('x'),X('p'),X('i'),X('r'),X('e'),X('d'),X(' '),X('%'),X('d'),X(' '),X('d'),X('a'),X('y'),X('s'),
    X(' '),X('a'),X('g'),X('o'),X('.'),X(' '),X('P'),X('l'),X('e'),X('a'),X('s'),X('e'),X(' '),X('b'),X('u'),X('y'),
    X(' '),X('P'),X('h'),X('o'),X('t'),X('o'),X('C'),X('o'),X('p'),X('y'),X(' '),X('6'),X('4'),X('.'), 0x5A };
static const unsigned char s_left[] = {
    X('T'),X('r'),X('i'),X('a'),X('l'),X(' '),X('v'),X('e'),X('r'),X('s'),X('i'),X('o'),X('n'),X(':'),X(' '),
    X('%'),X('d'),X(' '),X('d'),X('a'),X('y'),X('s'),X(' '),X('l'),X('e'),X('f'),X('t'),X('.'), 0x5A };

static volatile unsigned char g_key = 0x5A;          /* volatile: the compiler may not decode at build time */

static __attribute__((noinline)) void unscramble(const unsigned char *in, WCHAR *out)
{
    while ((*out++ = (WCHAR)(*in++ ^ g_key))) ;
}

static int days_since_1601(void)
{
    FILETIME ft;
    GetSystemTimeAsFileTime(&ft);
    return (int)((((ULONGLONG)ft.dwHighDateTime << 32) | ft.dwLowDateTime) / 864000000000ULL);
}

static __attribute__((noinline)) int days_used(void)
{
    int today = days_since_1601();
    int first = GetPrivateProfileIntA("Trial", "FirstDay", 0, ".\\photocopy.ini");
    if (!first) {
        char v[16];
        wsprintfA(v, "%d", today);
        WritePrivateProfileStringA("Trial", "FirstDay", v, ".\\photocopy.ini");
        first = today;
    }
    return today - first;
}

static WCHAR *g_nag;                                    /* the nag text, built on the heap */

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WCHAR fmt[128];
    int used = days_used();
    g_nag = HeapAlloc(GetProcessHeap(), 0, 512);
    if (used > TRIAL_DAYS) {
        unscramble(s_expired, fmt);
        wsprintfW(g_nag, fmt, used - TRIAL_DAYS);
        MessageBoxW(NULL, g_nag, L"PhotoCopy 64", MB_ICONSTOP);
        return 1;
    }
    unscramble(s_left, fmt);
    wsprintfW(g_nag, fmt, TRIAL_DAYS - used);
    MessageBoxW(NULL, g_nag, L"PhotoCopy 64", MB_ICONINFORMATION);

    WNDCLASSW wc = {0};
    wc.lpfnWndProc = DefWindowProcW;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = L"PhotoCopy64";
    RegisterClassW(&wc);
    hMain = CreateWindowW(L"PhotoCopy64", L"PhotoCopy 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 400, 150, NULL, NULL, hi, NULL);
    CreateWindowW(L"STATIC", L"Scanner ready. (demo)", WS_CHILD | WS_VISIBLE, 20, 20, 300, 20, hMain, NULL, hi, NULL);
    MSG msg;
    while (GetMessageW(&msg, NULL, 0, 0) > 0) {
        if (msg.message == WM_NULL) continue;
        TranslateMessage(&msg); DispatchMessageW(&msg);
        if (!IsWindow(hMain)) break;
    }
    return 0;
}
