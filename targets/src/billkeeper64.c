/* BillKeeper64 - practice target for lesson 07 (intermediate patching).
   One function decides "registered or not"; it is called from three places.
   Serial = CRC32(name) XOR 0x0151E5A0, written as 8 hex digits. */
#include <windows.h>

enum { ID_NAME = 100, ID_SERIAL, ID_REG, ID_EXPORT, ID_STATE };
static unsigned crc_table[256];
static HWND hName, hSerial, hState, hMain;

static void make_crc_table(void)
{
    for (unsigned i = 0; i < 256; i++) {
        unsigned c = i;
        for (int k = 0; k < 8; k++)
            c = (c & 1) ? 0xEDB88320u ^ (c >> 1) : c >> 1;
        crc_table[i] = c;
    }
}

static unsigned crc32(const char *s)
{
    unsigned c = 0xFFFFFFFFu;
    while (*s) c = crc_table[(c ^ (unsigned char)*s++) & 0xFF] ^ (c >> 8);
    return c ^ 0xFFFFFFFFu;
}

__attribute__((noinline)) static int check_serial(const char *name, const char *serial)
{
    char want[16];
    if (lstrlenA(name) < 3) return 0;
    wsprintfA(want, "%08X", crc32(name) ^ 0x0151E5A0u);
    return lstrcmpA(want, serial) == 0;
}

static int load_license(char *name, char *serial)
{
    char buf[200] = {0};
    DWORD got = 0;
    HANDLE h = CreateFileA("billkeeper.lic", GENERIC_READ, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (h == INVALID_HANDLE_VALUE) return 0;
    ReadFile(h, buf, sizeof buf - 1, &got, NULL);
    CloseHandle(h);
    char *nl = buf;
    while (*nl && *nl != '\n') nl++;
    if (!*nl) return 0;
    *nl = 0;
    lstrcpynA(name, buf, 64);
    lstrcpynA(serial, nl + 1, 16);
    return 1;
}

static int registered_now(void)
{
    char name[64] = "", serial[16] = "";
    load_license(name, serial);
    return check_serial(name, serial);              /* caller 1 + 3 */
}

static void show_state(void)
{
    int r = registered_now();
    SetWindowTextA(hState, r ? "Status: REGISTERED. Thank you!" : "Status: unregistered (export disabled)");
    SetWindowTextA(hMain, r ? "BillKeeper 64" : "BillKeeper 64 - unregistered");
}

static void do_register(HWND w)
{
    char name[64], serial[16];
    GetWindowTextA(hName, name, sizeof name);
    GetWindowTextA(hSerial, serial, sizeof serial);
    if (check_serial(name, serial)) {                /* caller 2 */
        DWORD put;
        HANDLE h = CreateFileA("billkeeper.lic", GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
        WriteFile(h, name, lstrlenA(name), &put, NULL);
        WriteFile(h, "\n", 1, &put, NULL);
        WriteFile(h, serial, lstrlenA(serial), &put, NULL);
        CloseHandle(h);
        MessageBoxA(w, "Thank you for registering!", "BillKeeper 64", MB_OK | MB_ICONINFORMATION);
    } else {
        MessageBoxA(w, "Sorry, that serial is not valid.", "BillKeeper 64", MB_OK | MB_ICONERROR);
    }
    show_state();
}

static void do_export(HWND w)
{
    if (!registered_now())
        MessageBoxA(w, "Export is only available in the registered version.", "BillKeeper 64", MB_OK | MB_ICONWARNING);
    else
        MessageBoxA(w, "All bills exported to bills.csv.", "BillKeeper 64", MB_OK | MB_ICONINFORMATION);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND) {
        if (LOWORD(wp) == ID_REG) do_register(w);
        if (LOWORD(wp) == ID_EXPORT) do_export(w);
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    make_crc_table();
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "BillKeeper64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("BillKeeper64", "BillKeeper 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 460, 230, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "Name:", WS_CHILD | WS_VISIBLE, 20, 20, 60, 20, hMain, NULL, hi, NULL);
    hName = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 90, 18, 200, 22,
                          hMain, (HMENU)ID_NAME, hi, NULL);
    CreateWindowA("STATIC", "Serial:", WS_CHILD | WS_VISIBLE, 20, 52, 60, 20, hMain, NULL, hi, NULL);
    hSerial = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 90, 50, 200, 22,
                            hMain, (HMENU)ID_SERIAL, hi, NULL);
    CreateWindowA("BUTTON", "Register", WS_CHILD | WS_VISIBLE, 300, 17, 110, 26, hMain, (HMENU)ID_REG, hi, NULL);
    CreateWindowA("BUTTON", "Export bills", WS_CHILD | WS_VISIBLE, 300, 49, 110, 26, hMain, (HMENU)ID_EXPORT, hi, NULL);
    hState = CreateWindowA("STATIC", "", WS_CHILD | WS_VISIBLE, 20, 100, 400, 22, hMain, (HMENU)ID_STATE, hi, NULL);
    show_state();
    if (!registered_now())
        MessageBoxA(hMain, "BillKeeper 64 is not registered.\nEnter your name and serial to unlock all features.",
                    "BillKeeper 64", MB_OK | MB_ICONINFORMATION);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        if (!IsDialogMessageA(hMain, &msg)) {
            TranslateMessage(&msg);
            DispatchMessageA(&msg);
        }
    }
    ExitProcess(0);
}
