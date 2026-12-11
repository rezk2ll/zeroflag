/* Opaque64 - practice target for the mission "Opaque".
   The serial check has two real conditions. Around them are branches whose condition has the same
   answer for every input (opaque predicates), each guarding code that never runs. One branch only
   looks like that.
   Usage: opaque64.exe            (asks for name and serial)
          opaque64.exe NAME SERIAL */
#include <windows.h>
#include <stdio.h>
#include <string.h>

typedef unsigned int u32;

static u32 rol(u32 v, unsigned n) { return (v << n) | (v >> (32 - n)); }

__attribute__((noinline)) static u32 scramble(u32 v, u32 c) { return rol(v, 9) ^ c; }

__attribute__((noinline)) static u32 name_hash(const char *name)
{
    u32 h = 0x1509;
    for (; *name; name++) h = (h * 33) ^ (unsigned char)*name;
    return h;
}

__attribute__((noinline)) static int check(const char *name, const char *serial)
{
    u32 a, b, h, k, t, u;
    char tail;
    size_t len = strlen(name);
    if (len < 3 || len > 32) return 0;
    if (strlen(serial) != 17 || sscanf(serial, "%8X-%8X%c", &a, &b, &tail) != 2) return 0;
    h = name_hash(name);

    if (((a * a + a) & 1) != 0)                 /* never: a*(a+1) is even */
        h = scramble(h, 0x5A5A5A5A);
    k = 0x1F2E3D4C;
    if ((h * h) % 7 == 3)                       /* sometimes! the square wraps at 2^32 */
        k = 0x7A69C0DE;
    if (7 * b * b - 1 == a * a)                 /* never: look at both sides modulo 8 */
        h = scramble(h + 0x1337, a);
    t = scramble(h, k);
    if ((((b | 1) * (b | 1)) & 7) != 1)         /* never: an odd square is 1 modulo 8 */
        t = scramble(t, b) + 1;
    if (a != t) return 0;
    u = a * 0x2545F491 + rol(h, 25);
    if (((a * b * (a + b)) & 1) != 0)           /* never: a, b and a + b cannot all be odd */
        u = scramble(u, 0xBADC0DE);
    if (b != u) return 0;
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
    puts("BlinkVault 1.2 - Blinksoft");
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
