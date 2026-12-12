/* dropper64.exe - the "sample" of the mission "Sample from the wild". Written by us, and harmless:
   it decrypts its config, takes a mutex, looks whether a file exists and reads four bytes of it. That is all.
   No network code, nothing written, nothing started. Shaped like the first stage of a real dropper so that the
   analysis is the real analysis. No window, no output: the exit code is the only thing it gives back.
   Built for the windows subsystem, then packed (build.sh). Config from dropper_gen.py. */
#include <windows.h>
#include <string.h>
#include "dropper64_cfg.h"

char g_cfg[sizeof cfg_blob + 1];

__attribute__((noinline)) static void rc4(const unsigned char *key, unsigned keylen, const unsigned char *in, char *out, unsigned n)
{
    unsigned char s[256], t;
    unsigned i, j = 0, k;
    for (i = 0; i < 256; i++) s[i] = (unsigned char)i;
    for (i = 0; i < 256; i++) {
        j = (j + s[i] + key[i % keylen]) & 255;
        t = s[i]; s[i] = s[j]; s[j] = t;
    }
    i = j = 0;
    for (k = 0; k < n; k++) {
        i = (i + 1) & 255;
        j = (j + s[i]) & 255;
        t = s[i]; s[i] = s[j]; s[j] = t;
        out[k] = (char)(in[k] ^ s[(s[i] + s[j]) & 255]);
    }
}

/* copies the value of "name=" from the config into out */
__attribute__((noinline)) static int setting(const char *name, char *out, unsigned max)
{
    size_t n = strlen(name);
    const char *p = g_cfg;
    while (*p) {
        const char *e = strchr(p, '\n');
        if (!e) e = p + strlen(p);
        if (!strncmp(p, name, n) && p[n] == '=') {
            size_t len = (size_t)(e - p) - n - 1;
            if (len >= max) return 0;
            memcpy(out, p + n + 1, len);
            out[len] = 0;
            return 1;
        }
        p = *e ? e + 1 : e;
    }
    return 0;
}

int main(void)
{
    char name[64], raw[128], path[MAX_PATH], magic[4];
    DWORD got = 0;
    HANDLE h;
    rc4(cfg_key, sizeof cfg_key, cfg_blob, g_cfg, sizeof cfg_blob);
    if (!setting("mutex", name, sizeof name) || !setting("stage2", raw, sizeof raw)) return 2;
    CreateMutexA(NULL, TRUE, name);
    if (GetLastError() == ERROR_ALREADY_EXISTS) return 0;          /* one copy at a time */
    ExpandEnvironmentStringsA(raw, path, sizeof path);
    h = CreateFileA(path, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    if (h == INVALID_HANDLE_VALUE) return 3;                       /* stage 2 is not here */
    ReadFile(h, magic, 4, &got, NULL);
    CloseHandle(h);
    return got == 4 && !memcmp(magic, "BLNK", 4) ? 4 : 5;          /* this build stops here either way */
}
