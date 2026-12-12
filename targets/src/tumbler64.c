/* Tumbler 64 - practice target for the mission "Let the solver do it" (Z3, angr).
   A console program: tumbler64.exe NAME XXXXXXXX-XXXXXXXX. There is no "right key" anywhere in it to read or to
   emulate: check_key() takes the two halves of the key through six mixing rounds (keyed with a hash of the name)
   and only looks at where they end up. The key has to be found backwards. */
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static unsigned rol(unsigned v, int n) { return (v << n) | (v >> (32 - n)); }

static const volatile unsigned ROUND_KEYS[6] = { 0x243F6A88, 0x85A308D3, 0x13198A2E, 0x03707344, 0xA4093822, 0x299F31D0 };

/* capitals, spaces skipped */
__attribute__((noinline)) unsigned name_hash(const char *name)
{
    unsigned h = 0x811C9DC5;
    for (; *name; name++) {
        unsigned char c = (unsigned char)*name;
        if (c == ' ') continue;
        if (c >= 'a' && c <= 'z') c -= 0x20;
        h = (h ^ c) * 0x01000193;
    }
    return h;
}

/* 1 = this key fits this name */
__attribute__((noinline)) int check_key(unsigned h, unsigned x, unsigned y)
{
    for (int r = 0; r < 6; r++) {
        unsigned k = ROUND_KEYS[r] ^ rol(h, r * 5 + 1);
        unsigned f = ((rol(y, 5) * 0x9E3779B1u) ^ (y >> 7)) + k;
        unsigned t = x ^ f;
        x = y;
        y = t;
    }
    return x == 0x0FFB1E55 && y == 0xC0DEF00D;
}

int main(int argc, char **argv)
{
    char *end;
    puts("Tumbler 64 - Blinksoft");
    if (argc < 3) { puts("usage: tumbler64.exe NAME XXXXXXXX-XXXXXXXX"); return 2; }
    const char *key = argv[2];
    if (strlen(key) != 17 || key[8] != '-') { puts("A key looks like XXXXXXXX-XXXXXXXX."); return 2; }
    unsigned x = strtoul(key, &end, 16);
    if (end != key + 8) { puts("A key looks like XXXXXXXX-XXXXXXXX."); return 2; }
    unsigned y = strtoul(key + 9, &end, 16);
    if (end != key + 17) { puts("A key looks like XXXXXXXX-XXXXXXXX."); return 2; }
    if (!check_key(name_hash(argv[1]), x, y)) { puts("Invalid key."); return 1; }
    printf("Key accepted. Licensed to %s.\n", argv[1]);
    return 0;
}
