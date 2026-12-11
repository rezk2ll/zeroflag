/* ReverseMe64 - practice target for lessons 1 and 2 (64-bit remake). */
#include <windows.h>

static const char TITLE[] = "Key File ReverseMe 64";
static char keybuf[70];

static void badboy(const char *msg)
{
    MessageBoxA(NULL, msg, TITLE, MB_OK | MB_ICONERROR);
    ExitProcess(1);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    HANDLE h = CreateFileA("Keyfile.dat", GENERIC_READ, FILE_SHARE_READ, NULL,
                           OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
    if (h == INVALID_HANDLE_VALUE)
        badboy("Evaluation period out of date. Purchase new license");

    DWORD got = 0;
    if (!ReadFile(h, keybuf, sizeof keybuf, &got, NULL))
        badboy("Keyfile is not valid. Sorry.");
    CloseHandle(h);

    if (got < 16)
        badboy("Keyfile is not valid. Sorry.");

    int gs = 0;
    for (const char *p = keybuf; *p; p++)
        if (*p == 'G')
            gs++;
    if (gs < 8)
        badboy("Keyfile is not valid. Sorry.");

    MessageBoxA(NULL, "You really did it! Congratz !!!", TITLE, MB_OK | MB_ICONINFORMATION);
    ExitProcess(0);
}
