/* Flat64 - practice target for the mission "Flattened".
   The serial check is a small function with a loop and a few ifs. It was flattened: every block
   hangs off one dispatcher, and a state variable says which block runs next.
   Usage: flat64.exe            (asks for name and serial)
          flat64.exe NAME SERIAL */
#include <windows.h>
#include <stdio.h>
#include <string.h>

typedef unsigned int u32;

static u32 rol(u32 v, unsigned n) { return (v << n) | (v >> (32 - n)); }

/* the states, in the order of the original code (the numbers are random) */
enum {
    S_INIT = 0x6B1F0C3A,
    S_HEAD = 0x1D94E7B2,
    S_BODY = 0xC3A05F17,
    S_ODD  = 0x52E8B90D,
    S_EVEN = 0xA47C21E6,
    S_NEXT = 0x09F3D45B,
    S_CHKA = 0xE60B7A91,
    S_CHKB = 0x7F25C8D4,
    S_GOOD = 0x38D16E0F,
    S_BAD  = 0x94B2A3C8,
    S_END  = 0xD17E4F63,
};

__attribute__((noinline)) static int verify(const char *name, u32 len, u32 a, u32 b)
{
    volatile u32 state = S_INIT;
    u32 h = 0, i = 0, result = 0;
    for (;;) {
        switch (state) {
        case S_INIT: h = 0x2F6B8A91; i = 0; state = S_HEAD; break;
        case S_HEAD: state = i < len ? S_BODY : S_CHKA; break;
        case S_BODY: h = (h ^ (unsigned char)name[i]) * 0x01000193; state = (i & 1) ? S_ODD : S_EVEN; break;
        case S_ODD:  h = rol(h, 5) + i; state = S_NEXT; break;
        case S_EVEN: h ^= h >> 13; state = S_NEXT; break;
        case S_NEXT: i++; state = S_HEAD; break;
        case S_CHKA: state = (a == (rol(h, 7) ^ 0x0FF5E7ED)) ? S_CHKB : S_BAD; break;
        case S_CHKB: state = (b == (a + h) * 0x9E3779B1) ? S_GOOD : S_BAD; break;
        case S_GOOD: result = 1; state = S_END; break;
        case S_BAD:  result = 0; state = S_END; break;
        case S_END:  return result;
        }
    }
}

__attribute__((noinline)) static int check(const char *name, const char *serial)
{
    u32 a, b;
    char tail;
    size_t len = strlen(name);
    if (len < 3 || len > 32) return 0;
    if (strlen(serial) != 17 || sscanf(serial, "%8X-%8X%c", &a, &b, &tail) != 2) return 0;
    return verify(name, (u32)len, a, b);
}

static void ask(const char *what, char *buf, int size)
{
    printf("%s", what);
    fflush(stdout);
    if (!fgets(buf, size, stdin)) buf[0] = 0;
    buf[strcspn(buf, "\r\n")] = 0;
}

int main(int argc, char **argv)
{
    char name[64], serial[64];
    int interactive = argc != 3;
    puts("BlinkVault 1.4 - Blinksoft");
    if (interactive) {
        ask("Name  : ", name, sizeof name);
        ask("Serial: ", serial, sizeof serial);
    } else {
        strncpy(name, argv[1], sizeof name - 1);
        name[sizeof name - 1] = 0;
        strncpy(serial, argv[2], sizeof serial - 1);
        serial[sizeof serial - 1] = 0;
    }
    int ok = check(name, serial);
    puts(ok ? "Licence accepted. Thank you for buying BlinkVault!" : "Invalid licence.");
    if (interactive) {
        printf("Press Enter to close.");
        fflush(stdout);
        getchar();
    }
    return ok ? 0 : 1;
}
