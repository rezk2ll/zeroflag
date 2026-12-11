/* SpyCleaner64 - practice target for lesson 13 (APIs as breakpoints, doublechecks, exceptions).
   Registration is checked twice by two different routines: one when you click Register,
   and another one (the real one) at startup, in the About box and right after registering.
   At startup it also raises an exception on purpose and handles it itself. */
#include <windows.h>

enum { ID_NAME = 100, ID_SERIAL, ID_REG, ID_ABOUT, ID_STATE };
static HWND hMain, hName, hSerial, hState;
static const char ini[] = ".\\cleaner.ini";

static LONG CALLBACK on_exception(EXCEPTION_POINTERS *e)
{
    if (e->ExceptionRecord->ExceptionCode == EXCEPTION_ILLEGAL_INSTRUCTION) {
        e->ContextRecord->Rip += 2;                 /* skip the ud2 and carry on */
        return EXCEPTION_CONTINUE_EXECUTION;
    }
    return EXCEPTION_CONTINUE_SEARCH;
}

static unsigned hash(const char *s)
{
    unsigned h = 0x5C64;
    while (*s) h = (h << 5) + h + (unsigned char)(*s++ | 0x20);
    return h;
}

/* check 1: only used by the Register button */
__attribute__((noinline)) static int check_input(const char *name, const char *serial)
{
    char want[16];
    if (lstrlenA(name) < 4) return 0;
    wsprintfA(want, "SC-%06u", hash(name) % 1000000);
    return lstrcmpA(want, serial) == 0;
}

/* check 2: the real one. Reads cleaner.ini and computes the serial in its own way */
__attribute__((noinline)) static char is_registered(void)
{
    char name[64], serial[32];
    char ok = 0;
    GetPrivateProfileStringA("License", "Name", "", name, sizeof name, ini);
    GetPrivateProfileStringA("License", "Serial", "", serial, sizeof serial, ini);
    if (lstrlenA(name) >= 4 && serial[0] == 'S' && serial[1] == 'C' && serial[2] == '-') {
        unsigned n = 0;
        for (int i = 3; serial[i] >= '0' && serial[i] <= '9'; i++) n = n * 10 + (serial[i] - '0');
        if (n == hash(name) % 1000000 && lstrlenA(serial) == 9) ok = 1;
    }
    return ok;
}

static void show_state(void)
{
    char r = is_registered();
    SetWindowTextA(hState, r ? "REGISTERED version" : "UNREGISTERED version: scanning only, no removal");
}

static void do_register(HWND w)
{
    char name[64], serial[32];
    GetWindowTextA(hName, name, sizeof name);
    GetWindowTextA(hSerial, serial, sizeof serial);
    if (!check_input(name, serial)) {
        MessageBoxA(w, "Invalid registration code.", "SpyCleaner 64", MB_OK | MB_ICONERROR);
        return;
    }
    WritePrivateProfileStringA("License", "Name", name, ini);
    WritePrivateProfileStringA("License", "Serial", serial, ini);
    MessageBoxA(w, "Registration successful. Thank you!", "SpyCleaner 64", MB_OK | MB_ICONINFORMATION);
    if (!is_registered())                           /* the doublecheck */
        MessageBoxA(w, "Your registration information could not be verified.\nSpyCleaner 64 is not registered.",
                    "SpyCleaner 64", MB_OK | MB_ICONWARNING);
    show_state();
}

static void do_about(HWND w)
{
    MessageBoxA(w, is_registered() ? "SpyCleaner 64\nRegistered version." : "SpyCleaner 64\nThis copy is NOT registered.",
                "About", MB_OK);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND) {
        if (LOWORD(wp) == ID_REG) do_register(w);
        if (LOWORD(wp) == ID_ABOUT) do_about(w);
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    AddVectoredExceptionHandler(1, on_exception);
    __asm__ volatile("ud2");                        /* raises EXCEPTION_ILLEGAL_INSTRUCTION */
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "SpyCleaner64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("SpyCleaner64", "SpyCleaner 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 460, 210, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "Name:", WS_CHILD | WS_VISIBLE, 20, 20, 60, 20, hMain, NULL, hi, NULL);
    hName = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 90, 18, 200, 22,
                          hMain, (HMENU)ID_NAME, hi, NULL);
    CreateWindowA("STATIC", "Code:", WS_CHILD | WS_VISIBLE, 20, 52, 60, 20, hMain, NULL, hi, NULL);
    hSerial = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 90, 50, 200, 22,
                            hMain, (HMENU)ID_SERIAL, hi, NULL);
    CreateWindowA("BUTTON", "Register", WS_CHILD | WS_VISIBLE, 300, 48, 100, 26, hMain, (HMENU)ID_REG, hi, NULL);
    CreateWindowA("BUTTON", "About", WS_CHILD | WS_VISIBLE, 300, 80, 100, 26, hMain, (HMENU)ID_ABOUT, hi, NULL);
    hState = CreateWindowA("STATIC", "", WS_CHILD | WS_VISIBLE, 20, 125, 400, 20, hMain, (HMENU)ID_STATE, hi, NULL);
    show_state();
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
