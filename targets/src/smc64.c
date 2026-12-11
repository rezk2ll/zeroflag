/* ReverseMe Tutorial 64 - practice target for lesson 18
   (diversion code, encryption/decryption, self-modifying code).
   After building, smc_pack.py encrypts the .smc section (code, XOR 5A) and the .sdat section
   (the nag's texts, XOR B3), and replaces the first byte of the nag routine with RET (C3).
   At runtime the program decrypts both, writes the real first byte back (self-modifying code),
   shows the nag, and encrypts everything again. */
#include <windows.h>

__attribute__((section(".sdat"))) static char nag_text[] =
    "This is the real nag of ReverseMe Tutorial 64.\nRemove it!";
__attribute__((section(".sdat"))) static char nag_title[] = "ReverseMe Tutorial 64 - nag";

/* the only function in .smc, so it starts at the section's first byte */
__attribute__((section(".smc"), noinline)) void real_nag(void)
{
    MessageBoxA(NULL, nag_text, nag_title, MB_OK | MB_ICONWARNING);
}

static unsigned char *find_section(const char *name, DWORD *size)
{
    unsigned char *base = (unsigned char *)GetModuleHandleA(NULL);
    IMAGE_NT_HEADERS64 *nt = (IMAGE_NT_HEADERS64 *)(base + ((IMAGE_DOS_HEADER *)base)->e_lfanew);
    IMAGE_SECTION_HEADER *s = IMAGE_FIRST_SECTION(nt);
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++, s++)
        if (lstrcmpA((char *)s->Name, name) == 0) { *size = s->Misc.VirtualSize; return base + s->VirtualAddress; }
    return NULL;
}

__attribute__((noinline)) static void crypt(unsigned char *p, DWORD n, unsigned char key)
{
    for (DWORD i = 0; i < n; i++) p[i] ^= key;
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    /* diversion code: looks like the nag, but this condition is never true */
    if (GetTickCount() == 0x5A5A5A5A)
        MessageBoxA(NULL, "This is the nag of ReverseMe Tutorial 64.\nRemove it!", "ReverseMe Tutorial 64 - nag", MB_OK);

    DWORD ncode, ndata;
    unsigned char *code = find_section(".smc", &ncode);
    unsigned char *data = find_section(".sdat", &ndata);
    crypt(code, ncode, 0x5A);                    /* decrypt the code */
    *(volatile unsigned char *)code = 0x55;      /* self-modifying: put back "push rbp" */
    crypt(data, ndata, 0xB3);                    /* decrypt the texts */
    ((void (*)(void))code)();                    /* the real nag */
    crypt(data, ndata, 0xB3);                    /* and hide everything again */
    crypt(code, ncode, 0x5A);

    WNDCLASSA wc = {0};
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "ReverseMeTutorial64";
    RegisterClassA(&wc);
    HWND h = CreateWindowA("ReverseMeTutorial64", "ReverseMe Tutorial 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                           CW_USEDEFAULT, CW_USEDEFAULT, 440, 140, NULL, NULL, hi, NULL);
    CreateWindowA("STATIC", "Remove the nag with a 1 or 2 byte patch. Don't trust the strings!",
                  WS_CHILD | WS_VISIBLE, 20, 30, 400, 20, h, NULL, hi, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
