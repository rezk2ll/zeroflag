/* Maze 64 - practice target for the mission "Follow the data".
   A console program: maze64.exe CODE. main copies the code into a global and then runs 64 handlers through a table
   of pointers. 61 of them stir a scratch area and mean nothing. Three matter, far apart from each other:
     h_copy   input -> c->a, each byte XORed with a rolling key
     h_mix    c->a  -> c->b, each byte plus 3*i + 7
     h_check  length first, then c->b against a table, byte by byte, leaving at the first wrong one
   Nothing says which three. The mission finds them by following the input, not by reading 64 functions. */
#include <windows.h>
#include <stdio.h>
#include <string.h>

struct ctx { unsigned scratch[16]; unsigned char a[40]; unsigned char b[40]; int len; int ok; };
static unsigned rol(unsigned v, int n) { return (v << n) | (v >> (32 - n)); }
char g_in[40];
struct ctx g_ctx;

__attribute__((noinline)) static void h_copy(struct ctx *c);
__attribute__((noinline)) static void h_mix(struct ctx *c);
__attribute__((noinline)) static void h_check(struct ctx *c);
#include "maze64_data.h"

static void h_copy(struct ctx *c)
{
    int i = 0;
    for (; g_in[i]; i++) c->a[i] = (unsigned char)(g_in[i] ^ (0x5A + 0x1D * i));
    c->len = i;
}
static void h_mix(struct ctx *c)
{
    for (int i = 0; i < c->len; i++) c->b[i] = (unsigned char)(c->a[i] + 3 * i + 7);
}
static void h_check(struct ctx *c)
{
    if (c->len != CODE_LEN) return;
    for (int i = 0; i < CODE_LEN; i++)
        if (c->b[i] != WANT[i]) return;
    c->ok = 1;
}

int main(int argc, char **argv)
{
    puts("Maze 64 - Blinksoft");
    if (argc < 2) { puts("usage: maze64.exe CODE"); return 2; }
    lstrcpynA(g_in, argv[1], 33);
    for (int i = 0; i < 16; i++) g_ctx.scratch[i] = 0x9E3779B9u * (i + 1);
    for (int i = 0; i < 64; i++) HANDLERS[i](&g_ctx);
    if (!g_ctx.ok) { puts("Access denied."); return 1; }
    puts("Access granted. Welcome back.");
    return 0;
}
