/* MBACheck64 - practice target for the mission "Arithmetic that lies".
   No VM this time. The serial check is plain x64, but its four arithmetic steps are written as
   mixed boolean-arithmetic (MBA): sums of bitwise terms that hide a simple operation.
   Usage: mbacheck64.exe            (asks for name and serial)
          mbacheck64.exe NAME SERIAL */
#include <windows.h>
#include <stdio.h>
#include <string.h>

typedef unsigned int u32;
#define MBA __attribute__((noinline)) static u32

/* x + y */
MBA f1(u32 x, u32 y) { return 6 * (x & y) - 1 * x - 3 * (x ^ y) + 5 * (x | y) - 8 * y + 7 * (~x & y); }
/* x ^ y */
MBA f2(u32 x, u32 y) { return -10 * y - 7 * (x & ~y) + 2 * (x & y) - 3 * x - 5 * ~(x | y) + 6 * (x | y) - 0x5; }
/* x - y */
MBA f3(u32 x, u32 y) { return 5 * ~(x ^ y) - 12 * (x & y) + 6 * x - 4 * (x | y) - 6 * (~x & y) + 10 * y + 4 * (x ^ y) + 0x5; }
/* x + 2*y + 0x1337 */
MBA f4(u32 x, u32 y) { return -1 * y - 6 * ~(x ^ y) + 2 * (x | y) - 5 * (x & ~y) - 5 * (x ^ y) - 1 * (x & y) + 3 * x + 0x1331; }

static u32 rol(u32 v, unsigned n) { return (v << n) | (v >> (32 - n)); }

__attribute__((noinline)) static u32 name_hash(const char *name)
{
    u32 h = 0x811C9DC5;
    for (; *name; name++) h = rol(h ^ (unsigned char)*name, 11) * 0x01000193 + 0x9E37;
    return h;
}

__attribute__((noinline)) static int check(const char *name, const char *serial)
{
    u32 a, b, h;
    char tail;
    size_t len = strlen(name);
    if (len < 3 || len > 32) return 0;
    if (strlen(serial) != 17 || sscanf(serial, "%8X-%8X%c", &a, &b, &tail) != 2) return 0;
    h = name_hash(name);
    if (f2(f1(a, h), rol(h, 7)) != 0x0DEFACED) return 0;
    if (f4(f3(b, a), h) != 0x5EC0DE42) return 0;
    return 1;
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
    puts("BlinkVault 1.5 - Blinksoft");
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
