/* TypeWriter64 - practice target for lesson 08 (deadlisting, RVA/VA/offset, hex editing).
   In the source the serial is stored XOR-ed with 0x5A, but the compiler decodes it at
   compile time: the program ends up with one compare per character, which is exactly
   what you'll read in the deadlisting. */
#include <windows.h>

enum { ID_SERIAL = 100, ID_OK };
static HWND hSerial;
static const unsigned char hidden[] = {   /* "TW64-LENA-151" ^ 0x5A */
    0x0E, 0x0D, 0x6C, 0x6E, 0x77, 0x16, 0x1F, 0x14, 0x1B, 0x77, 0x6B, 0x6F, 0x6B, 0x00
};

__attribute__((noinline)) static int serial_ok(const char *s)
{
    for (int i = 0; hidden[i]; i++)
        if ((unsigned char)s[i] != (hidden[i] ^ 0x5A))
            return 0;                   /* first wrong character -> fail at once */
    return s[sizeof hidden - 1] == 0;
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == ID_OK) {
        char s[64];
        GetWindowTextA(hSerial, s, sizeof s);
        if (serial_ok(s))
            MessageBoxA(w, "Serial accepted. TypeWriter 64 is now registered!", "TypeWriter 64", MB_OK | MB_ICONINFORMATION);
        else
            MessageBoxA(w, "Wrong serial!", "TypeWriter 64", MB_OK | MB_ICONERROR);
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "TypeWriter64";
    RegisterClassA(&wc);
    HWND w = CreateWindowA("TypeWriter64", "TypeWriter 64 - enter your serial", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                           CW_USEDEFAULT, CW_USEDEFAULT, 420, 140, NULL, NULL, hi, NULL);
    hSerial = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 20, 20, 250, 24,
                            w, (HMENU)ID_SERIAL, hi, NULL);
    CreateWindowA("BUTTON", "OK", WS_CHILD | WS_VISIBLE, 280, 19, 90, 26, w, (HMENU)ID_OK, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageA(&msg);
    }
    ExitProcess(0);
}
