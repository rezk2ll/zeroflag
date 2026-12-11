/* Trial64 - practice target for lesson 5 (64-bit remake).
   A 5-run trial. The run counter lives in trial.dat next to the program. */
#include <windows.h>

#define TRIAL_RUNS 5
static const char TITLE[] = "Trial 64";
static char location[MAX_PATH];

static int read_counter(void)
{
    int runs = 0;
    DWORD got;
    HANDLE h = CreateFileA("trial.dat", GENERIC_READ, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (h != INVALID_HANDLE_VALUE) {
        if (!ReadFile(h, &runs, sizeof runs, &got, NULL) || got != sizeof runs) runs = 0;
        CloseHandle(h);
    }
    return runs;
}

static void write_counter(int runs)
{
    DWORD put;
    HANDLE h = CreateFileA("trial.dat", GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
    if (h != INVALID_HANDLE_VALUE) {
        WriteFile(h, &runs, sizeof runs, &put, NULL);
        CloseHandle(h);
    }
}

/* Unimportant work, there to make the code path longer (the original had one too). */
static void read_location(void)
{
    GetModuleFileNameA(NULL, location, sizeof location);
    for (char *p = location; *p; p++)
        if (*p == '/') *p = '\\';
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    char text[200];
    read_location();
    int runs = read_counter() + 1;
    write_counter(runs);
    int expired = runs > TRIAL_RUNS;

    if (expired) {
        MessageBoxA(NULL, "Your trial period is over.\nThe program will run in limited mode.",
                    TITLE, MB_OK | MB_ICONSTOP);
    } else {
        wsprintfA(text, "This is run %d of your %d trial runs.", runs, TRIAL_RUNS);
        MessageBoxA(NULL, text, TITLE, MB_OK | MB_ICONINFORMATION);
    }

    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_WINDOW + 1);
    wc.lpszClassName = "Trial64";
    RegisterClassA(&wc);
    HWND w = CreateWindowA("Trial64", expired ? "Trial 64 - LIMITED MODE" : "Trial 64 - trial version",
                           WS_OVERLAPPEDWINDOW | WS_VISIBLE, CW_USEDEFAULT, CW_USEDEFAULT,
                           420, 200, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", expired ? "Limited mode: saving is disabled." : "All features enabled during the trial.",
                  WS_CHILD | WS_VISIBLE, 20, 40, 380, 40, w, NULL, hi, NULL);

    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageA(&msg);
    }

    if (expired)
        MessageBoxA(NULL, "Buy Trial 64 today and get rid of this ugly closing screen!",
                    TITLE, MB_OK | MB_ICONEXCLAMATION);
    ExitProcess(0);
}
