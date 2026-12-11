/* WBAES64 - practice target for the mission "The key is in the tables".
   BlinkVault's cipher: AES-128 with one fixed key, as lookup tables only (a white box).
   There is no key in this program and no S-box. The tables come from wb_gen.py.
   Usage: wbaes64.exe BLOCK        BLOCK = 32 hex digits; prints the encrypted block */
#include <stdio.h>
#include <string.h>
#include "wbaes64_tables.h"

typedef unsigned char u8;

__attribute__((noinline)) void wb_encrypt(u8 *s)
{
    u8 t[16];
    int r, c, i, j, p;
    for (r = 0; r < 9; r++) {
        for (c = 0; c < 4; c++) {
            u8 acc[4];
            for (i = 0; i < 4; i++) {
                p = i + 4 * ((c + i) & 3);                 /* ShiftRows: the byte that lands in row i of column c */
                const u8 *e = WB_T[r][p][s[p]];
                if (i == 0) memcpy(acc, e, 4);
                else for (j = 0; j < 4; j++) acc[j] = WB_XT[acc[j]][e[j]];
            }
            memcpy(t + 4 * c, acc, 4);
        }
        memcpy(s, t, 16);
    }
    for (i = 0; i < 16; i++) {
        p = (i & 3) + 4 * (((i >> 2) + (i & 3)) & 3);
        t[i] = WB_TL[i][s[p]];
    }
    memcpy(s, t, 16);
}

static int hexval(int c)
{
    if (c >= '0' && c <= '9') return c - '0';
    c |= 0x20;
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    return -1;
}

int main(int argc, char **argv)
{
    u8 s[16];
    int i;
    if (argc != 2 || strlen(argv[1]) != 32) {
        puts("BlinkVault cipher - Blinksoft\nusage: wbaes64.exe BLOCK     (32 hex digits)");
        return 2;
    }
    for (i = 0; i < 16; i++) {
        int hi = hexval(argv[1][2 * i]), lo = hexval(argv[1][2 * i + 1]);
        if (hi < 0 || lo < 0) { puts("not hex"); return 2; }
        s[i] = (u8)(hi << 4 | lo);
    }
    wb_encrypt(s);
    for (i = 0; i < 16; i++) printf("%02X", s[i]);
    putchar('\n');
    return 0;
}
