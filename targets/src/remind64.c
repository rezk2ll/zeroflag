/* Practice target for lesson 34: a reminder program, protected with lena_protect.py (imports crc).
   - The "am I registered" flag is a byte in the application object, at +6D0h.
   - It's set to 0 in one place, and set to 1 only with a valid key. It's compared in four places:
     the startup nag, the title, the 5-reminder limit and the About box.
   - A second, camouflaged check runs right after (with the reminders) and sets it to 0 again.
   - All of that happens 300 ms after the window appears (a timer), and in that order.
   - WinMain keeps the instance handle in a global first thing: a good "the program is running" DWORD
     for a loader that has to wait until the protector is done. */
#include <windows.h>
#include <stddef.h>

typedef struct TRemindApp {
    HWND wnd, list, edit;
    int count;
    char name[64], code[64];
    char reminders[20][64];
    char reserved[0x6D0 - 24 - 4 - 128 - 20 * 64];
    volatile BYTE registered;                           /* +6D0h */
} TRemindApp;
_Static_assert(offsetof(TRemindApp, registered) == 0x6D0, "flag at +6D0h");

HINSTANCE g_hinst;                                      /* the loader waits for this one */
static TRemindApp *App;
static const char *KEYFILE = ".\\remind.key";

/* a key: name hash -> RM64-XXXXXXXX */
static DWORD name_hash(const char *s)
{
    DWORD h = 0x2545F491;
    for (; *s; s++) h = (h ^ (BYTE)CharUpperA((LPSTR)(ULONG_PTR)(BYTE)*s)) * 0x01000193;
    return h;
}
static __attribute__((noinline)) int key_ok(const char *name, const char *code)
{
    char want[32];
    if (!name[0]) return 0;
    wsprintfA(want, "RM64-%08X", name_hash(name));
    return !lstrcmpiA(want, code);
}
/* the second check: the last two hex digits of the key are a check sum over the first six */
static __attribute__((noinline)) int key_sum_ok(const char *code)
{
    int s = 0, n = lstrlenA(code);
    if (n != 13) return 0;
    for (int i = 5; i < 11; i++) s += (BYTE)code[i];
    char want[4];
    wsprintfA(want, "%02X", s & 0xFF);
    return 0 == lstrcmpiA(want, code + 11) || key_ok(App->name, code);   /* (a real key passes anyway) */
}

static __attribute__((noinline)) void CheckRegistration(TRemindApp *a)
{
    a->registered = 0;                                  /* "only one MOV" */
    GetPrivateProfileStringA("Key", "Name", "", a->name, sizeof a->name, KEYFILE);
    GetPrivateProfileStringA("Key", "Code", "", a->code, sizeof a->code, KEYFILE);
    if (key_ok(a->name, a->code)) a->registered = 1;
}

static void set_title(TRemindApp *a)
{
    SetWindowTextA(a->wnd, a->registered ? "Remind 64" : "Remind 64 - Evaluation");
}

/* loads the reminders, and checks the key once more on the way */
static __attribute__((noinline)) void LoadReminders(TRemindApp *a)
{
    char key[16], val[64];
    a->count = 0;
    for (int i = 0; i < 20; i++) {
        wsprintfA(key, "R%d", i + 1);
        if (!GetPrivateProfileStringA("Reminders", key, "", val, sizeof val, ".\\remind.ini")) break;
        lstrcpyA(a->reminders[a->count++], val);
        SendMessageA(a->list, LB_ADDSTRING, 0, (LPARAM)val);
    }
    if (!key_sum_ok(a->code))
        a->registered = 0;                              /* the camouflaged one */
}

static __attribute__((noinline, disable_tail_calls)) void StartupNag(TRemindApp *a)
{
    MessageBoxA(a->wnd, "This is an evaluation copy of Remind 64.\n\n"
                "The evaluation version keeps 5 reminders at most.\n"
                "Please register to remove this limit and this message.",
                "Remind 64 - Evaluation", MB_ICONINFORMATION);
}

static __attribute__((noinline, disable_tail_calls)) void Startup(TRemindApp *a)
{
    CheckRegistration(a);
    LoadReminders(a);
    set_title(a);
    if (!a->registered) StartupNag(a);
}

static void AddReminder(TRemindApp *a)
{
    char val[64];
    GetWindowTextA(a->edit, val, sizeof val);
    if (!val[0]) return;
    if (!a->registered && a->count >= 5) {
        MessageBoxA(a->wnd, "The evaluation version keeps 5 reminders at most.", "Remind 64", MB_ICONEXCLAMATION);
        return;
    }
    if (a->count >= 20) return;
    char key[16];
    lstrcpyA(a->reminders[a->count], val);
    wsprintfA(key, "R%d", ++a->count);
    WritePrivateProfileStringA("Reminders", key, val, ".\\remind.ini");
    SendMessageA(a->list, LB_ADDSTRING, 0, (LPARAM)val);
    SetWindowTextA(a->edit, "");
}

static void About(TRemindApp *a)
{
    char s[200];
    if (a->registered) wsprintfA(s, "Remind 64 v5.5\n\nRegistered to: %s", a->name);
    else lstrcpyA(s, "Remind 64 v5.5\n\nEvaluation version: please register.");
    MessageBoxA(a->wnd, s, "About Remind 64", MB_ICONINFORMATION);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    switch (m) {
    case WM_CREATE:
        App->wnd = w;
        App->list = CreateWindowA("LISTBOX", "", WS_CHILD | WS_VISIBLE | WS_BORDER | WS_VSCROLL, 10, 10, 360, 140, w, (HMENU)10, g_hinst, NULL);
        App->edit = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL, 10, 160, 270, 24, w, (HMENU)11, g_hinst, NULL);
        CreateWindowA("BUTTON", "Add", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON, 290, 158, 80, 28, w, (HMENU)12, g_hinst, NULL);
        SetTimer(w, 1, 300, NULL);                      /* the key and the reminders are read a moment after the window */
        return 0;
    case WM_TIMER:
        KillTimer(w, 1);
        Startup(App);
        return 0;
    case WM_COMMAND:
        switch (LOWORD(wp)) {
        case 12: AddReminder(App); break;
        case 101: DestroyWindow(w); break;
        case 102: About(App); break;
        }
        return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    g_hinst = hi;
    App = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(TRemindApp));
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "TRemindForm";
    RegisterClassA(&wc);
    HMENU menu = CreateMenu(), file = CreateMenu(), help = CreateMenu();
    AppendMenuA(file, MF_STRING, 101, "E&xit");
    AppendMenuA(help, MF_STRING, 102, "&About");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)file, "&File");
    AppendMenuA(menu, MF_POPUP, (UINT_PTR)help, "&Help");
    CreateWindowA("TRemindForm", "Remind 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE, 200, 120, 400, 260, NULL, menu, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
