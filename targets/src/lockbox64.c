/* Lockbox 64 - practice target for the mission "Hook it live" (Frida).
   A console program: lockbox64.exe PIN. Three gates, each asking the outside world something:
   1. the date (GetLocalTime): the trial ended with 2024;
   2. the machine (GetComputerNameA, compared with a scrambled name through lstrcmpiA);
   3. the PIN: five digits, checked by check_pin() against a hash.
   The vault text is then decrypted with a key made from the machine name and the PIN: forcing a check to say
   "yes" opens nothing, the program has to see the right name and get the right PIN. */
#include <windows.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include "lockbox64_data.h"

static unsigned rol(unsigned v, int n) { return (v << n) | (v >> (32 - n)); }

__attribute__((noinline)) static unsigned fnv(const unsigned char *p, int n)
{
    unsigned h = 0x811C9DC5;
    for (int i = 0; i < n; i++) h = (h ^ p[i]) * 0x01000193;
    return h;
}

/* 1 = the right PIN */
__attribute__((noinline)) int check_pin(const char *pin)
{
    if (strlen(pin) != 5) return 0;
    for (int i = 0; i < 5; i++) if (pin[i] < '0' || pin[i] > '9') return 0;
    unsigned h = fnv((const unsigned char *)pin, 5);
    for (unsigned i = 0; i < 64; i++) h = (rol(h, 5) ^ (h * 0x9E3779B1u)) + i;
    return h == PIN_HASH;
}

__attribute__((noinline)) static void wanted_name(char *out)
{
    for (int i = 0; i < NAME_LEN; i++) out[i] = (char)(NAME_X[i] ^ (0x5A + i * 3));
    out[NAME_LEN] = 0;
}

__attribute__((noinline)) static int open_vault(const char *host, const char *pin, char *out)
{
    char up[64];
    int n = 0;
    for (; host[n] && n < 63; n++) up[n] = (host[n] >= 'a' && host[n] <= 'z') ? host[n] - 0x20 : host[n];
    unsigned x = fnv((const unsigned char *)up, n) ^ ((unsigned)atoi(pin) * 0x9E3779B1u);
    if (!x) x = 1;
    for (int i = 0; i < VAULT_LEN; i++) {
        x ^= x << 13; x ^= x >> 17; x ^= x << 5;
        out[i] = (char)(VAULT_X[i] ^ (unsigned char)x);
    }
    out[VAULT_LEN] = 0;
    return memcmp(out, "VAULT:", 6) == 0;
}

int main(int argc, char **argv)
{
    SYSTEMTIME st;
    char host[64], want[32], text[128];
    DWORD n = sizeof host;
    puts("Lockbox 64 - Blinksoft");
    if (IsDebuggerPresent()) { puts("No debuggers, please."); return 9; }
    GetLocalTime(&st);
    if (st.wYear > 2024) { printf("Your trial ended on 31 December 2024. (Today: %04d-%02d-%02d)\n", st.wYear, st.wMonth, st.wDay); return 2; }
    host[0] = 0;
    GetComputerNameA(host, &n);
    wanted_name(want);
    if (lstrcmpiA(host, want) != 0) { puts("This copy is licensed to another machine."); return 3; }
    if (argc < 2 || !check_pin(argv[1])) { puts("Wrong PIN."); return 4; }
    if (!open_vault(host, argv[1], text)) { puts("Vault damaged."); return 5; }
    puts(text);
    return 0;
}
