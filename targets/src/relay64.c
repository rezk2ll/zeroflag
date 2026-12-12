/* Relay 64 - practice target for the mission "Emulate the hard part" (Unicorn).
   A console program: relay64.exe NAME SERIAL. It makes the right serial for NAME itself and compares.
   - init_table() fills a 256-byte table from a seed. It reads the BeingDebugged byte straight from the PEB
     (gs:[60h] + 2) and mixes it into the seed: under a debugger the table is another one, silently, and so is
     every serial. Nothing ever says "debugger found".
   - make_serial() mixes the name with that table (it asks lstrlenA for the length: one imported call inside).
   Run alone it is honest. The mission cuts init_table and make_serial out and runs them in an emulator. */
#include <windows.h>
#include <stdio.h>
#include <string.h>

static unsigned char g_table[256];
static volatile unsigned g_seed = 0x5EED1E55;

static unsigned rol(unsigned v, int n) { return (v << n) | (v >> (32 - n)); }

__attribute__((noinline)) void init_table(void)
{
    unsigned char *peb;
    __asm__("movq %%gs:0x60, %0" : "=r"(peb));
    unsigned s = g_seed ^ (peb[2] * 0x01010101u);          /* BeingDebugged: 0, or 1 and a different table */
    for (int i = 0; i < 256; i++) {
        s = s * 1664525u + 1013904223u;
        g_table[i] = (unsigned char)(s >> 24);
    }
}

__attribute__((noinline)) static char *hex4(char *out, unsigned v)
{
    static const char digits[] = "0123456789ABCDEF";
    for (int i = 3; i >= 0; i--) *out++ = digits[(v >> (4 * i)) & 15];
    return out;
}

__attribute__((noinline)) void make_serial(const char *name, char *out)
{
    int n = lstrlenA(name);
    unsigned a = 0x13579BDF, b = 0x2468ACE0, c = (unsigned)n * 0x01000193u;
    for (int r = 0; r < 4; r++)
        for (int i = 0; i < n; i++) {
            unsigned ch = (unsigned char)name[i];
            a = rol(a ^ g_table[(ch + i + r) & 255], 5) + b;
            b = (b ^ a) * 0x9E3779B1u + g_table[(a >> 8) & 255];
            c = rol(c + (a ^ b), 11) ^ g_table[(b ^ ch) & 255];
        }
    out = hex4(out, (a ^ (c >> 16)) & 0xFFFF); *out++ = '-';
    out = hex4(out, (b ^ (a >> 16)) & 0xFFFF); *out++ = '-';
    out = hex4(out, (c ^ (b >> 16)) & 0xFFFF); *out = 0;
}

int main(int argc, char **argv)
{
    char want[32];
    puts("Relay 64 - Blinksoft");
    if (argc < 3) { puts("usage: relay64.exe NAME SERIAL"); return 2; }
    init_table();
    make_serial(argv[1], want);
    if (lstrcmpiA(want, argv[2]) != 0) { puts("Invalid serial."); return 1; }
    printf("Registered to %s.\n", argv[1]);
    return 0;
}
