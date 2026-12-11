/* PhoneBook64 - practice target for lesson 4 (64-bit remake). A crippled "trial" phone book. */
#include <windows.h>

#define MAX_FREE_ENTRIES 4
#define MAX_FREE_GROUPS  3
enum { ID_NAME = 100, ID_ADD, ID_GROUP, ID_LIST, ID_GROUPS };

static volatile int registered = 0;
static int entries, groups;
static HWND hName, hList, hGroups;

static int limit_reached(int count, int limit)
{
    return !registered && count >= limit;
}

static void add_entry(HWND w)
{
    char name[128];
    if (!GetWindowTextA(hName, name, sizeof name)) return;
    if (limit_reached(entries, MAX_FREE_ENTRIES)) {
        MessageBoxA(w, "The unregistered version is limited to 4 entries.\nPlease register!",
                    "PhoneBook 64", MB_OK | MB_ICONWARNING);
        return;
    }
    SendMessageA(hList, LB_ADDSTRING, 0, (LPARAM)name);
    entries++;
    SetWindowTextA(hName, "");
}

static void add_group(HWND w)
{
    char name[64];
    if (limit_reached(groups, MAX_FREE_GROUPS)) {
        MessageBoxA(w, "The unregistered version is limited to 3 groups.\nPlease register!",
                    "PhoneBook 64", MB_OK | MB_ICONWARNING);
        return;
    }
    groups++;
    wsprintfA(name, "Group %d", groups);
    SendMessageA(hGroups, LB_ADDSTRING, 0, (LPARAM)name);
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    switch (m) {
    case WM_COMMAND:
        if (LOWORD(wp) == ID_ADD) add_entry(w);
        if (LOWORD(wp) == ID_GROUP) add_group(w);
        return 0;
    case WM_PAINT: {
        PAINTSTRUCT ps;
        HDC dc = BeginPaint(w, &ps);
        if (!registered) {
            SetTextColor(dc, RGB(200, 0, 0));
            SetBkMode(dc, TRANSPARENT);
            TextOutA(dc, 20, 250, "Thank you for trying PhoneBook 64. Please register!", 51);
        }
        EndPaint(w, &ps);
        return 0;
    }
    case WM_DESTROY:
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "PhoneBook64";
    RegisterClassA(&wc);
    HWND w = CreateWindowA("PhoneBook64", "PhoneBook 64 - UNREGISTERED VERSION",
                           WS_OVERLAPPEDWINDOW | WS_VISIBLE, CW_USEDEFAULT, CW_USEDEFAULT,
                           520, 330, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "Name:", WS_CHILD | WS_VISIBLE, 20, 20, 50, 20, w, NULL, hi, NULL);
    hName = CreateWindowA("EDIT", "", WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL,
                          70, 18, 200, 22, w, (HMENU)ID_NAME, hi, NULL);
    CreateWindowA("BUTTON", "Add entry", WS_CHILD | WS_VISIBLE, 280, 17, 90, 24, w,
                  (HMENU)ID_ADD, hi, NULL);
    CreateWindowA("BUTTON", "Add group", WS_CHILD | WS_VISIBLE, 380, 17, 90, 24, w,
                  (HMENU)ID_GROUP, hi, NULL);
    hList = CreateWindowA("LISTBOX", NULL, WS_CHILD | WS_VISIBLE | WS_BORDER, 20, 55, 250, 180,
                          w, (HMENU)ID_LIST, hi, NULL);
    hGroups = CreateWindowA("LISTBOX", NULL, WS_CHILD | WS_VISIBLE | WS_BORDER, 280, 55, 190, 180,
                            w, (HMENU)ID_GROUPS, hi, NULL);

    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        if (!IsDialogMessageA(w, &msg)) {
            TranslateMessage(&msg);
            DispatchMessageA(&msg);
        }
    }
    ExitProcess(0);
}
