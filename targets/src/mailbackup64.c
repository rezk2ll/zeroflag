/* Practice target for lesson 26: the registration check doesn't run in the program's own code.
   At startup the program decrypts it from section .rchk into a block of memory it allocates
   itself, at an address that depends on the computer's name. So a loader that patches a fixed
   address only works on one machine. Released packed with lena_protect.py. */
#include <windows.h>

typedef char (*check_fn)(const char *name, const char *serial);
static check_fn g_check;
static HWND hName, hSerial, hStatus, hMain;

/* ---- the check: copied to the allocated block at runtime, so it must not call or reference anything */
__attribute__((section(".rchk"), noinline, used)) static char verify_key(const char *name, const char *serial)
{
    unsigned h = 0x2005, v = 0;
    int n = 0, bad = 0;
    for (const char *p = name; *p; p++) h = (h ^ (unsigned char)*p) * 0x01000193u;
    for (const char *p = serial; *p; p++, n++) {
        unsigned c = (unsigned char)*p, d;
        if (c >= '0' && c <= '9') d = c - '0';
        else if (c >= 'A' && c <= 'F') d = c - 'A' + 10;
        else { bad = 1; d = 0; }
        v = v * 16 + d;
    }
    char ok = 1;                                       /* start "registered"... */
    if (bad || n != 8 || v != (h ^ 0x15115151u)) ok ^= 1;  /* ...unless the key is wrong */
    return ok;
}

static void load_check(void)
{
    BYTE *base = (BYTE *)GetModuleHandleA(NULL);
    IMAGE_NT_HEADERS64 *nt = (IMAGE_NT_HEADERS64 *)(base + ((IMAGE_DOS_HEADER *)base)->e_lfanew);
    IMAGE_SECTION_HEADER *s = IMAGE_FIRST_SECTION(nt);
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++, s++) {
        if (lstrcmpA((char *)s->Name, ".rchk")) continue;
        /* "machine specific": the block's address depends on the computer name */
        char comp[64] = "";
        unsigned h = 0;
        GetEnvironmentVariableA("COMPUTERNAME", comp, sizeof comp);
        for (char *p = comp; *p; p++) h = h * 31 + (unsigned char)*p;
        BYTE *blk = VirtualAlloc((void *)(ULONG_PTR)(0x20000000 + (h % 0x200) * 0x10000), 0x1000,
                                 MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);
        if (!blk) blk = VirtualAlloc(NULL, 0x1000, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);
        BYTE *src = base + s->VirtualAddress;
        for (DWORD j = 0; j < s->Misc.VirtualSize && j < 0x1000; j++) blk[j] = src[j] ^ 0x26;
        DWORD old;
        VirtualProtect(blk, 0x1000, PAGE_EXECUTE_READ, &old);
        g_check = (check_fn)(blk + ((BYTE *)verify_key - src));
    }
}

static void show_state(char reg)
{
    SetWindowTextA(hMain, reg ? "MailBackup 64" : "MailBackup 64 - UNREGISTERED");
    SetWindowTextA(hStatus, reg ? "Registered version. Thank you!" : "Unregistered: only 3 backups can be kept.");
}

static char registered_at_startup(void);

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == 103) {
        char name[64], serial[64];
        GetWindowTextA(hName, name, sizeof name);
        GetWindowTextA(hSerial, serial, sizeof serial);
        if (g_check(name, serial)) {
            HANDLE f = CreateFileA("mailbackup.key", GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
            if (f != INVALID_HANDLE_VALUE) {
                DWORD wr; char buf[140];
                int len = wsprintfA(buf, "%s\r\n%s", name, serial);
                WriteFile(f, buf, len, &wr, NULL);
                CloseHandle(f);
            }
            MessageBoxA(hMain, "Thank you for registering MailBackup 64!", "MailBackup 64", MB_ICONINFORMATION);
            show_state(1);
        } else
            MessageBoxA(hMain, "Wrong registration code.", "MailBackup 64", MB_ICONERROR);
        return 0;
    }
    if (m == WM_TIMER) {                /* the licence check, half a second after startup */
        KillTimer(w, 1);
        show_state(registered_at_startup());
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

static char registered_at_startup(void)
{
    char buf[140] = {0};
    DWORD rd = 0;
    HANDLE f = CreateFileA("mailbackup.key", GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    if (f == INVALID_HANDLE_VALUE) return 0;
    ReadFile(f, buf, sizeof buf - 1, &rd, NULL);
    CloseHandle(f);
    char *serial = buf;
    while (*serial && *serial != '\r') serial++;
    if (!*serial) return 0;
    *serial = 0; serial += 2;
    return g_check(buf, serial);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    load_check();
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "MailBackup64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("MailBackup64", "", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 440, 220, NULL, NULL, hi, NULL);
    hStatus = CreateWindowA("STATIC", "", WS_CHILD | WS_VISIBLE, 20, 15, 400, 20, hMain, (HMENU)100, hi, NULL);
    CreateWindowA("STATIC", "Name:", WS_CHILD | WS_VISIBLE, 20, 50, 60, 20, hMain, NULL, hi, NULL);
    hName = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL,
                          90, 48, 300, 22, hMain, (HMENU)101, hi, NULL);
    CreateWindowA("STATIC", "Key:", WS_CHILD | WS_VISIBLE, 20, 85, 60, 20, hMain, NULL, hi, NULL);
    hSerial = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL,
                            90, 83, 300, 22, hMain, (HMENU)102, hi, NULL);
    CreateWindowA("BUTTON", "Register", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON,
                  160, 125, 100, 28, hMain, (HMENU)103, hi, NULL);
    SetWindowTextA(hMain, "MailBackup 64");
    SetWindowTextA(hStatus, "Checking your licence...");
    SetTimer(hMain, 1, 500, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        if (!IsDialogMessageA(hMain, &msg)) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    }
    return 0;
}
