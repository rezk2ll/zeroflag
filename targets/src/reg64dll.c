/* reg64.dll: the registration DLL of lesson 39's target (Video Converter 64).
   RegVerify(product, out) reads the key from reg64.ini (next to the DLL), and checks it with Blowfish:
   the key is 16 hex digits, 8 bytes. Decrypted with Blowfish, using the product name + version as the
   Blowfish key, they must read "VC64" and then a license number from 1 to 99999 (big-endian).
   The result goes into the caller's buffer as text: the license number ("1234"), or "0".
   With no key, or a key of the wrong length, the buffer isn't touched at all.
   build.sh compresses this DLL with lena_compact.py (lesson 32's packer, DLL mode), whose stub checks
   the compressed code before unpacking it: its verdict arrives in crc_ok below.
   No C runtime: the entry point is DllEntry. */
#include <windows.h>
#include "blowfish_pi.h"

/* written by lena_compact.py's stub: 1 = the compressed code was intact. Its marker lets the packer find it. */
__attribute__((used)) volatile struct { char marker[8]; unsigned int ok; } crc_ok = { "LENACRC!", 1 };

static HINSTANCE self;
static unsigned int P[18], S[4][256];

void *memcpy(void *d, const void *s, size_t n) { char *a = d; const char *b = s; while (n--) *a++ = *b++; return d; }
void *memset(void *d, int c, size_t n) { char *a = d; while (n--) *a++ = (char)c; return d; }

static unsigned int F(unsigned int x)
{
    return ((S[0][x >> 24] + S[1][(x >> 16) & 255]) ^ S[2][(x >> 8) & 255]) + S[3][x & 255];
}

static void bf_encrypt(unsigned int *l, unsigned int *r)
{
    unsigned int a = *l, b = *r, t;
    for (int i = 0; i < 16; i++) { a ^= P[i]; b ^= F(a); t = a; a = b; b = t; }
    t = a; a = b; b = t;
    b ^= P[16]; a ^= P[17];
    *l = a; *r = b;
}

static void bf_decrypt(unsigned int *l, unsigned int *r)
{
    unsigned int a = *l, b = *r, t;
    for (int i = 17; i > 1; i--) { a ^= P[i]; b ^= F(a); t = a; a = b; b = t; }
    t = a; a = b; b = t;
    b ^= P[1]; a ^= P[0];
    *l = a; *r = b;
}

static void bf_init(const unsigned char *key, int len)
{
    int j = 0;
    for (int i = 0; i < 18; i++) {
        unsigned int d = 0;
        for (int k = 0; k < 4; k++) { d = d << 8 | key[j]; if (++j == len) j = 0; }
        P[i] = BF_P0[i] ^ d;
    }
    for (int i = 0; i < 4; i++) for (int k = 0; k < 256; k++) S[i][k] = BF_S0[i][k];
    unsigned int l = 0, r = 0;
    for (int i = 0; i < 18; i += 2) { bf_encrypt(&l, &r); P[i] = l; P[i + 1] = r; }
    for (int i = 0; i < 4; i++)
        for (int k = 0; k < 256; k += 2) { bf_encrypt(&l, &r); S[i][k] = l; S[i][k + 1] = r; }
}

static int hexval(char c)
{
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    return -1;
}

__declspec(dllexport) int RegVerify(const char *product, char *out)
{
    char path[MAX_PATH], key[64];
    int n = GetModuleFileNameA(self, path, MAX_PATH);
    while (n > 0 && path[n - 1] != '\\') n--;
    lstrcpyA(path + n, "reg64.ini");
    GetPrivateProfileStringA("Registration", "Key", "", key, sizeof key, path);
    if (lstrlenA(key) != 16) return 0;                 /* no key, or not 16 digits: out stays as it is */

    unsigned int half[2] = { 0, 0 };
    for (int i = 0; i < 16; i++) {
        int v = hexval(key[i]);
        if (v < 0) return 0;                            /* not hex: out stays as it is */
        half[i / 8] = half[i / 8] << 4 | v;
    }
    bf_init((const unsigned char *)product, lstrlenA(product));
    bf_decrypt(&half[0], &half[1]);
    unsigned int license = half[1];
    if (half[0] != 0x56433634 || license == 0 || license > 99999)   /* "VC64" */
        license = 0;
    wsprintfA(out, "%u", license);                      /* the result, as text */
    return 1;
}

BOOL WINAPI DllEntry(HINSTANCE dll, DWORD reason, LPVOID reserved)
{
    if (reason == DLL_PROCESS_ATTACH) {
        self = dll;
        if (!crc_ok.ok) {
            MessageBoxA(NULL, "Corrupt file: reg64.dll", "reg64.dll", MB_ICONERROR);
            ExitProcess(1);
        }
    }
    return TRUE;
}
