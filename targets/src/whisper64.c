/* Whisper 64 - practice target for the mission "Script the tools".
   A console program that keeps every string encrypted (whisper_gen.py writes the table): each string has its own
   key, and one routine, S(number), decrypts on demand. Most call sites pass a constant; the banner is printed in a
   loop (the number is a variable there), and two strings are only reached through a table of numbers. */
#include <windows.h>
#include <stdio.h>
#include <string.h>
#include "whisper64_data.h"

static char g_buf[8][96];
static int g_slot;

/* decrypt string number id into one of eight rotating buffers */
__attribute__((noinline)) static char *S(int id)
{
    char *out = g_buf[g_slot++ & 7];
    const unsigned char *e = CRYPT + TAB[id].off;
    unsigned char k = TAB[id].key;
    int n = TAB[id].len;
    for (int i = 0; i < n; i++) {
        unsigned char v = e[i] ^ k ^ 0xA5;
        v = (unsigned char)((v << 3) | (v >> 5));
        out[i] = (char)(v - k - i * 5);
    }
    out[n] = 0;
    return out;
}

static const volatile unsigned char ABOUT_IDS[2] = { 20, 21 };   /* strings reached through a table only */

__attribute__((noinline)) static void diagnostics(void)
{
    puts(S(8));
    puts(S(9));
    puts(S(10));
    puts(S(11));
    puts(S(12));
}

__attribute__((noinline)) static void vault(void)
{
    puts(S(13));
    puts(S(14));
    puts(S(15));
    puts(S(16));
}

__attribute__((noinline)) static void about(void)
{
    for (int i = 0; i < 2; i++) puts(S(ABOUT_IDS[i]));
}

int main(int argc, char **argv)
{
    char line[128];
    SYSTEMTIME st;
    for (int i = 0; i < 3; i++) puts(S(i));                      /* the banner */
    GetSystemTime(&st);
    if (st.wYear > 2031) { puts(S(17)); return 3; }
    if (IsDebuggerPresent()) { puts(S(18)); return 4; }
    if (argc > 1) {
        if (strcmp(argv[1], S(7)) == 0) { diagnostics(); return 0; }
        if (argc > 2 && argv[2][0] == '?' && argv[1][0] == '?') about();   /* a leftover: "? ?" */
        puts(S(19));
        return 2;
    }
    fputs(S(3), stdout); fflush(stdout);
    if (!fgets(line, sizeof line, stdin)) return 1;
    line[strcspn(line, "\r\n")] = 0;
    if (strcmp(line, S(6)) != 0) { puts(S(4)); return 1; }
    puts(S(5));
    vault();
    return 0;
}
