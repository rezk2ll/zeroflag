/* Practice target for lesson 29: a newsletter sender with editions (Standard, Pro, Platinum) that
   validates its serial with a licence server at every start. With no server reachable it keeps
   asking "are you behind a proxy?". The server would be on 127.0.0.1 only; for this lesson we
   don't even run it. Released packed with lena_protect.py imports. */
#include <winsock2.h>
#include <windows.h>

#define PORT 15128
static HWND hMain, hStatus;
static int g_edition;                                  /* 0 trial, 1 Standard, 2 Pro, 3 Platinum */
static const char *const editions[] = { "Trial", "Standard", "Pro", "Platinum" };

/* local check only: does it look like a serial at all?  NC-xxxx-xxxx */
static __attribute__((noinline)) char is_registered(const char *s)
{
    if (lstrlenA(s) != 12 || s[0] != 'N' || s[1] != 'C' || s[2] != '-' || s[7] != '-') return 0;
    return 1;
}

/* ask the server: -1 = no connection, 0 = invalid, 1..3 = edition */
static __attribute__((noinline)) int validate(const char *serial)
{
    WSADATA wd;
    if (WSAStartup(MAKEWORD(2, 2), &wd)) return -1;
    int r = -1;
    SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    struct sockaddr_in a = {0};
    a.sin_family = AF_INET;
    a.sin_port = htons(PORT);
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (s != INVALID_SOCKET && connect(s, (struct sockaddr *)&a, sizeof a) == 0) {
        char req[96], reply[16] = {0};
        int n = wsprintfA(req, "VALIDATE %s\n", serial);
        send(s, req, n, 0);
        if (recv(s, reply, sizeof reply - 1, 0) > 0) {
            r = 0;
            if (!lstrcmpA(reply, "STD\n")) r = 1;
            if (!lstrcmpA(reply, "PRO\n")) r = 2;
            if (!lstrcmpA(reply, "PLT\n")) r = 3;
        }
    }
    if (s != INVALID_SOCKET) closesocket(s);
    WSACleanup();
    return r;
}

static void startup_check(void)
{
    char serial[64];
    GetPrivateProfileStringA("Licence", "Serial", "", serial, sizeof serial, ".\\newscaster.ini");
    if (is_registered(serial)) {
        for (;;) {
            int r = validate(serial);
            if (r >= 0) { g_edition = r; break; }        /* did we reach the server? */
            if (MessageBoxA(NULL, "Cannot connect to the licence server.\nAre you behind a proxy server?",
                            "NewsCaster 64", MB_RETRYCANCEL | MB_ICONWARNING) != IDRETRY)
                break;
        }
    }
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == 101) {
        if (g_edition >= 2)
            SetWindowTextA(hStatus, "Newsletter sent to 1,024 subscribers. (demo)");
        else
            MessageBoxA(hMain, "This edition can only send a test mailing to yourself.\nUpgrade to Pro!",
                        "NewsCaster 64", MB_ICONINFORMATION);
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    startup_check();
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "NewsCaster64";
    RegisterClassA(&wc);
    char title[64];
    wsprintfA(title, "NewsCaster 64 - %s edition", editions[g_edition]);
    hMain = CreateWindowA("NewsCaster64", title, WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 440, 170, NULL, NULL, hi, NULL);
    hStatus = CreateWindowA("STATIC", "Ready.", WS_CHILD | WS_VISIBLE, 20, 15, 400, 20, hMain, (HMENU)100, hi, NULL);
    CreateWindowA("BUTTON", "Send newsletter", WS_CHILD | WS_VISIBLE, 20, 50, 150, 28, hMain, (HMENU)101, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
