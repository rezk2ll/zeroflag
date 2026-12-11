/* Practice target for lesson 27: a little notes editor that won't save unless registered.
   The licence state lives in a structure on the heap, at +24h, and is used in several places,
   which makes it a good target for plain, intermediate and advanced patching.
   Released packed with lena_protect.py imports table (API table redirection). */
#include <windows.h>

typedef struct {
    HWND main, edit, status;   /* +00 +08 +10 */
    DWORD saves;               /* +18 */
    DWORD pad;                 /* +1C */
    DWORD reserved;            /* +20 */
    BYTE licensed;             /* +24 */
} app_t;

static app_t *g_app;

static __attribute__((noinline)) BYTE is_licensed(app_t *a) { return a->licensed; }

static __attribute__((noinline)) void license_init(app_t *a)
{
    char key[64] = {0};
    DWORD rd = 0;
    HANDLE f = CreateFileA("notekeeper.lic", GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    if (f != INVALID_HANDLE_VALUE) { ReadFile(f, key, sizeof key - 1, &rd, NULL); CloseHandle(f); }
    unsigned x = 0x5EED;
    for (int i = 0; i < 12; i++) x = (x << 5) + x + (unsigned char)key[i];
    a->licensed = lstrlenA(key) == 12 && key[0] == 'N' && key[1] == 'K' && (x & 0xFFFF) == 0x0151;
}

static __attribute__((noinline)) void nag(void)
{
    MessageBoxA(g_app->main, "Saving is disabled in the unregistered version.\nPlease register NoteKeeper 64.",
                "NoteKeeper 64", MB_ICONWARNING);
}

static __attribute__((noinline)) void save(const char *file, const char *what)
{
    int n = GetWindowTextLengthA(g_app->edit);
    char *buf = HeapAlloc(GetProcessHeap(), 0, n + 1);
    GetWindowTextA(g_app->edit, buf, n + 1);
    HANDLE f = CreateFileA(file, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
    DWORD wr = 0;
    if (f != INVALID_HANDLE_VALUE) { WriteFile(f, buf, n, &wr, NULL); CloseHandle(f); }
    HeapFree(GetProcessHeap(), 0, buf);
    g_app->saves++;
    char msg[96];
    wsprintfA(msg, "%s: %lu bytes written to %s.", what, wr, file);
    SetWindowTextA(g_app->status, msg);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_COMMAND && LOWORD(wp) == 201) {
        if (is_licensed(g_app)) save("notes.txt", "Saved"); else nag();
        return 0;
    }
    if (m == WM_COMMAND && LOWORD(wp) == 202) {
        if (is_licensed(g_app)) save("notes-copy.txt", "Copy saved"); else nag();
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    g_app = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(app_t));
    license_init(g_app);
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "NoteKeeper64";
    RegisterClassA(&wc);
    /* the title reads the flag directly, not through is_licensed() */
    g_app->main = CreateWindowA("NoteKeeper64", g_app->licensed ? "NoteKeeper 64" : "NoteKeeper 64 (unregistered)",
                                WS_OVERLAPPEDWINDOW | WS_VISIBLE, CW_USEDEFAULT, CW_USEDEFAULT, 480, 320, NULL, NULL, hi, NULL);
    g_app->edit = CreateWindowA("EDIT", "Write your notes here.", WS_CHILD | WS_VISIBLE | WS_BORDER | WS_VSCROLL |
                                ES_MULTILINE | ES_AUTOVSCROLL, 10, 10, 445, 190, g_app->main, (HMENU)200, hi, NULL);
    CreateWindowA("BUTTON", "Save", WS_CHILD | WS_VISIBLE, 10, 210, 100, 28, g_app->main, (HMENU)201, hi, NULL);
    CreateWindowA("BUTTON", "Save copy", WS_CHILD | WS_VISIBLE, 120, 210, 100, 28, g_app->main, (HMENU)202, hi, NULL);
    g_app->status = CreateWindowA("STATIC", "", WS_CHILD | WS_VISIBLE, 10, 250, 445, 20, g_app->main, (HMENU)203, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
