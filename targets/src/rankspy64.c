/* Practice target for lesson 28: a program that asks a licence server whether your e-mail address
   is registered. The "server" is x64\tools\license_server.py, which only listens on 127.0.0.1:
   nothing in this course ever goes on the internet. Without the server running, the program
   can't reach it at all. Released packed with lena_protect.py imports. */
#include <winsock2.h>
#include <windows.h>

#define PORT 15128
static HWND hMain, hEmail, hStatus, hCheck;
static char g_email[96];
static int g_licensed, g_from_cache, g_server_said_ok;

/* 0 = can't reach the server, 1 = server says no, 2 = server says yes */
static __attribute__((noinline)) int server_check(const char *email)
{
    WSADATA wd;
    if (WSAStartup(MAKEWORD(2, 2), &wd)) return 0;
    int result = 0;
    SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    struct sockaddr_in a = {0};
    a.sin_family = AF_INET;
    a.sin_port = htons(PORT);
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);              /* 127.0.0.1: localhost only */
    if (s != INVALID_SOCKET && connect(s, (struct sockaddr *)&a, sizeof a) == 0) {
        char req[160], reply[16] = {0};
        int n = wsprintfA(req, "CHECK %s RS64-%08lX\n", email, GetTickCount() & 0 | 0x1E2A7C51);
        send(s, req, n, 0);
        if (recv(s, reply, sizeof reply - 1, 0) > 0) {
            result = 1;
            if (reply[0] == 'O' && reply[1] == 'K') { result = 2; g_server_said_ok = 1; }
        }
    }
    if (s != INVALID_SOCKET) closesocket(s);
    WSACleanup();
    return result;
}

static __attribute__((noinline)) void register_me(void)              /* the "register-me" call */
{
    g_licensed = 1;
    SetWindowTextA(hMain, "RankSpy 64 - Licensed");
    SetWindowTextA(hStatus, "Licence OK. Click Check rankings.");
    EnableWindow(hCheck, TRUE);
}

static void verify(void)
{
    GetWindowTextA(hEmail, g_email, sizeof g_email);
    SetWindowTextA(hStatus, "Contacting the licence server...");
    int r = server_check(g_email);
    if (r == 0) {
        SetWindowTextA(hStatus, "Not licensed.");
        MessageBoxA(hMain, "Cannot reach the RankSpy licence server.\nCheck your internet connection.",
                    "RankSpy 64", MB_ICONERROR);
        return;
    }
    if (r != 2) {
        SetWindowTextA(hStatus, "Not licensed.");
        MessageBoxA(hMain, "This e-mail address is not registered.", "RankSpy 64", MB_ICONERROR);
        return;
    }
    WritePrivateProfileStringA("Licence", "Email", g_email, ".\\rankspy.ini");
    WritePrivateProfileStringA("Licence", "Status", "PRO", ".\\rankspy.ini");
    register_me();
}

static void check_rankings(void)
{
    if (!g_licensed || !(g_from_cache || g_server_said_ok)) {      /* doublecheck */
        MessageBoxA(hMain, "Your licence could not be confirmed.", "RankSpy 64", MB_ICONERROR);
        return;
    }
    SetWindowTextA(hStatus, "Rankings: lena151.example #1, reversing tutorials #1. (demo data)");
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == 102) { verify(); return 0; }
    if (m == WM_COMMAND && LOWORD(wp) == 103) { check_rankings(); return 0; }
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
    wc.lpszClassName = "RankSpy64";
    RegisterClassA(&wc);
    hMain = CreateWindowA("RankSpy64", "RankSpy 64 - Not licensed", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                          CW_USEDEFAULT, CW_USEDEFAULT, 460, 200, NULL, NULL, hi, NULL);
    hStatus = CreateWindowA("STATIC", "Enter the e-mail address you registered with.", WS_CHILD | WS_VISIBLE,
                            20, 15, 420, 20, hMain, (HMENU)100, hi, NULL);
    hEmail = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL,
                           20, 48, 300, 22, hMain, (HMENU)101, hi, NULL);
    CreateWindowA("BUTTON", "Verify", WS_CHILD | WS_VISIBLE, 330, 46, 90, 26, hMain, (HMENU)102, hi, NULL);
    hCheck = CreateWindowA("BUTTON", "Check rankings", WS_CHILD | WS_VISIBLE | WS_DISABLED,
                           20, 95, 140, 28, hMain, (HMENU)103, hi, NULL);

    /* already registered on this PC? then no need to ask the server */
    char status[16];
    GetPrivateProfileStringA("Licence", "Status", "", status, sizeof status, ".\\rankspy.ini");
    GetPrivateProfileStringA("Licence", "Email", "", g_email, sizeof g_email, ".\\rankspy.ini");
    SetWindowTextA(hEmail, g_email);
    if (lstrcmpA(status, "PRO") == 0) {
        g_from_cache = 1;
        register_me();
    }
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
