/* Practice target for lesson 40: "HideMe 64", a reverseme in the spirit of Lena's ReverseMe#8.
   The sensitive code is in hideme64_guard.S, byte coded with obfuscation: every line starts with a
   jump over two bytes (81 84) that are never executed, but make a disassembler read the line wrongly.
   It is registered by a keyfile, hideme64.key, next to the program. The keyfile is machine specific,
   and its last 7 bytes are code the program runs.
   This C part: the TLS callback that starts the clock, a SoftICE check, the window, and the helpers
   the assembly calls. Its strings are encrypted. The plain strings in .rdata are decoys. */
#include <windows.h>
#include <intrin.h>

/* shared with hideme64_guard.S */
unsigned long long t0;                    /* rdtsc in the TLS callback */
unsigned long long hm_delta;              /* rdtsc in prot() minus t0 (for the curious) */
volatile unsigned char in_keycode;        /* 1 while the keyfile's code runs */
unsigned long long saved_rsp;             /* rsp before jumping into the keyfile */
extern char recover[];                    /* where the exception handler puts the program back */
void prot(void);                          /* the checks, at start */
void regsite(void);                       /* the hidden call to the registration */

static HWND mainwnd;
enum { ID_STATUS = 100 };

/* decoys: nothing uses them */
__attribute__((used)) static const char *decoys[] = {
    "Registered to: %s", "Thank you for registering!", "license.key", "Invalid keyfile!", "Your trial has expired",
};

#define X(c) ((char)((c) ^ 0x5A))
static char k_name[] = { X('h'), X('i'), X('d'), X('e'), X('m'), X('e'), X('6'), X('4'), X('.'), X('k'), X('e'), X('y'), 0 };
static char k_sice[] = { X('\\'), X('\\'), X('.'), X('\\'), X('S'), X('I'), X('C'), X('E'), 0 };
static char k_ntice[] = { X('\\'), X('\\'), X('.'), X('\\'), X('N'), X('T'), X('I'), X('C'), X('E'), 0 };
static char k_sicebox[] = { X('S'), X('o'), X('f'), X('t'), X('I'), X('C'), X('E'), X(' '), X('f'), X('o'), X('u'), X('n'), X('d'), X('.'), 0 };

static void xs(char *s) { for (; *s; s++) *s ^= 0x5A; }

/* the clock starts before the entry point */
static void NTAPI tls_clock(PVOID dll, DWORD reason, PVOID reserved)
{
    if (reason == DLL_PROCESS_ATTACH) t0 = __rdtsc();
}
__attribute__((section(".CRT$XLL"), used)) PIMAGE_TLS_CALLBACK p_tls_clock = tls_clock;

/* "a typical verification for Softice (anti) being installed" */
static void sice_check(void)
{
    char *names[2] = { k_sice, k_ntice };
    for (int i = 0; i < 2; i++) {
        xs(names[i]);
        HANDLE h = CreateFileA(names[i], GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, NULL, OPEN_EXISTING, 0, NULL);
        xs(names[i]);
        if (h != INVALID_HANDLE_VALUE) {
            CloseHandle(h);
            xs(k_sicebox); MessageBoxA(NULL, k_sicebox, "HideMe 64", MB_ICONERROR); ExitProcess(1);
        }
    }
}

/* ---- helpers for the assembly */
int hm_hwbp(void)                          /* hardware breakpoints set in this thread? */
{
    CONTEXT c;
    c.ContextFlags = CONTEXT_DEBUG_REGISTERS;
    if (!GetThreadContext(GetCurrentThread(), &c)) return 0;
    return (c.Dr0 || c.Dr1 || c.Dr2 || c.Dr3) ? 1 : 0;
}

static char keypath[MAX_PATH];
char *hm_keyname(void)                     /* the keyfile's full name, decrypted for a moment */
{
    int n = GetModuleFileNameA(NULL, keypath, MAX_PATH);
    while (n > 0 && keypath[n - 1] != '\\') n--;
    xs(k_name); lstrcpyA(keypath + n, k_name); xs(k_name);
    return keypath;
}
void hm_keyname_wipe(void) { SecureZeroMemory(keypath, sizeof keypath); }

static unsigned char machine[4];
unsigned char *hm_machine(void)            /* computer name chars 2 and 3, volume serial bytes 3 and 4 */
{
    char comp[MAX_COMPUTERNAME_LENGTH + 1] = { 0 };
    DWORD len = sizeof comp, serial = 0;
    GetComputerNameA(comp, &len);
    GetVolumeInformationA("C:\\", NULL, 0, &serial, NULL, NULL, NULL, 0);
    machine[0] = comp[1]; machine[1] = comp[2];
    machine[2] = (unsigned char)(serial >> 16); machine[3] = (unsigned char)(serial >> 24);
    return machine;
}

/* "a SEH": keeps the program on the rails if the keyfile's code goes wrong */
LONG CALLBACK hm_veh(EXCEPTION_POINTERS *e)
{
    if (!in_keycode) return EXCEPTION_CONTINUE_SEARCH;
    in_keycode = 0;
    e->ContextRecord->Rsp = saved_rsp;
    e->ContextRecord->Rip = (DWORD64)recover;
    return EXCEPTION_CONTINUE_EXECUTION;
}

/* the important call: short and unprotected */
void show_registered(const char *name)
{
    static volatile unsigned int enc[4] = { 0x49474552 ^ 0x5A5A5A5A, 0x52455453 ^ 0x5A5A5A5A,
                                   0x74204445 ^ 0x5A5A5A5A, 0x00203A6F ^ 0x5A5A5A5A };   /* "REGISTERED to: " */
    char text[96];
    unsigned int *d = (unsigned int *)text;
    for (int i = 0; i < 4; i++) d[i] = enc[i] ^ 0x5A5A5A5A;
    lstrcpynA(text + 15, name, sizeof text - 15);
    SetDlgItemTextA(mainwnd, ID_STATUS, text);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_CREATE) {
        HINSTANCE hi = ((CREATESTRUCTA *)lp)->hInstance;
        CreateWindowA("STATIC", "UNREGISTERED", WS_CHILD | WS_VISIBLE | SS_CENTER, 10, 40, 380, 20, w, (HMENU)ID_STATUS, hi, NULL);
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    sice_check();
    prot();
    WNDCLASSA wc = { 0 };
    wc.lpfnWndProc = wndproc; wc.hInstance = hi; wc.lpszClassName = "THideMe64";
    wc.hCursor = LoadCursor(NULL, IDC_ARROW); wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    RegisterClassA(&wc);
    mainwnd = CreateWindowA("THideMe64", "HideMe 64 - a lesson 40 reverseme", WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_VISIBLE,
                            CW_USEDEFAULT, CW_USEDEFAULT, 410, 140, NULL, NULL, hi, NULL);
    regsite();
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
