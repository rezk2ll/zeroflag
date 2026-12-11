/* Guard64 - practice target for the mission "Guards guarding guards".
   The RSA licence check of rsalic64, with four checksum guards over the key and the code.
   A guard does not complain. Its result is mixed into the numbers the check compares.
   The table SEALS is filled in after linking by seal_guard64.py.
   Usage: guard64.exe            (asks for name and licence)
          guard64.exe NAME LICENCE        LICENCE = 256 hex digits */
#include <windows.h>
#include <stdio.h>
#include <string.h>
#include "rsalic64_key.h"

typedef unsigned int u32;
typedef unsigned long long u64;
#define LIMBS 32

typedef unsigned char u8;
typedef struct { u32 rva, len, expect; } Seal;
/* placeholders: seal_guard64.py finds them by their values and writes the real numbers */
static volatile Seal SEALS[4] = {
    {0x5EA10001, 0x5EA10002, 0x5EA10003},
    {0x5EA10011, 0x5EA10012, 0x5EA10013},
    {0x5EA10021, 0x5EA10022, 0x5EA10023},
    {0x5EA10031, 0x5EA10032, 0x5EA10033},
};

/* each guard: a checksum over one region of the running program, xored with what it must be. 0 = untouched */
#define GUARD(name, slot, seed, rot, add)                                  \
    __attribute__((noinline)) u32 name(void)                               \
    {                                                                      \
        const u8 *p = (const u8 *)GetModuleHandleA(NULL) + SEALS[slot].rva; \
        u32 n = SEALS[slot].len, s = seed;                                 \
        while (n--) {                                                      \
            s = ((s << rot) | (s >> (32 - rot))) ^ *p++;                   \
            s += add;                                                      \
        }                                                                  \
        return s ^ SEALS[slot].expect;                                     \
    }
GUARD(guard1, 0, 0x6A09E667, 5, 0x9E37)      /* the modulus */
GUARD(guard2, 1, 0xBB67AE85, 7, 0x7F4A)      /* guard4, the RSA code and the check */
GUARD(guard3, 2, 0x3C6EF372, 3, 0x1B87)      /* guard1 and guard2 */
GUARD(guard4, 3, 0xA54FF53A, 11, 0x85EB)     /* guard3 */

/* r = r - n when r >= n. r has LIMBS limbs plus a carry bit. */
static void reduce_once(u32 *r, u32 carry, const u32 *n)
{
    int i, ge = 1;
    if (!carry)
        for (i = LIMBS - 1; i >= 0; i--)
            if (r[i] != n[i]) { ge = r[i] > n[i]; break; }
    if (ge) {
        u64 borrow = 0;
        for (i = 0; i < LIMBS; i++) {
            u64 t = (u64)r[i] - n[i] - borrow;
            r[i] = (u32)t;
            borrow = (t >> 32) & 1;
        }
    }
}

/* r = a * b mod n, by double-and-add over the bits of a */
__attribute__((noinline)) void mulmod(u32 *r, const u32 *a, const u32 *b, const u32 *n)
{
    u32 acc[LIMBS] = {0};
    int bit, i;
    for (bit = LIMBS * 32 - 1; bit >= 0; bit--) {
        u32 carry = 0;
        for (i = 0; i < LIMBS; i++) {                  /* acc = acc * 2 */
            u32 next = acc[i] >> 31;
            acc[i] = (acc[i] << 1) | carry;
            carry = next;
        }
        reduce_once(acc, carry, n);
        if ((a[bit / 32] >> (bit % 32)) & 1) {         /* acc = acc + b */
            u64 c = 0;
            for (i = 0; i < LIMBS; i++) {
                c += (u64)acc[i] + b[i];
                acc[i] = (u32)c;
                c >>= 32;
            }
            reduce_once(acc, (u32)c, n);
        }
    }
    memcpy(r, acc, sizeof acc);
}

/* r = base ^ e mod n, square-and-multiply from the top bit of e */
__attribute__((noinline)) void modexp(u32 *r, const u32 *base, u32 e, const u32 *n)
{
    u32 acc[LIMBS] = {1};
    int bit;
    for (bit = 31; bit >= 0; bit--) {
        mulmod(acc, acc, acc, n);
        if ((e >> bit) & 1) mulmod(acc, acc, base, n);
    }
    memcpy(r, acc, sizeof acc);
}

static int hexval(int c)
{
    if (c >= '0' && c <= '9') return c - '0';
    c |= 0x20;
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    return -1;
}

__attribute__((noinline)) int check(const char *name, const char *licence, u32 salt)
{
    u32 sig[LIMBS] = {0}, want[LIMBS], got[LIMBS];
    unsigned char block[LIMBS * 4];
    size_t len = strlen(name), i;
    if (len < 3 || len > 32) return 0;
    if (strlen(licence) != LIMBS * 8) return 0;
    for (i = 0; i < LIMBS * 8; i++) {                  /* 256 hex digits, highest first */
        int v = hexval(licence[i]);
        size_t nib = LIMBS * 8 - 1 - i;
        if (v < 0) return 0;
        sig[nib / 8] |= (u32)v << (4 * (nib % 8));
    }
    sig[0] ^= guard1();
    /* the message every licence must decrypt to: 00 01 FF .. FF 00 name */
    memset(block, 0xFF, sizeof block);
    block[0] = 0x00;
    block[1] = 0x01;
    block[sizeof block - len - 1] = 0x00;
    memcpy(block + sizeof block - len, name, len);
    for (i = 0; i < LIMBS; i++) {
        const unsigned char *p = block + sizeof block - 4 - 4 * i;
        want[i] = ((u32)p[0] << 24) | ((u32)p[1] << 16) | ((u32)p[2] << 8) | p[3];
    }
    want[31] ^= guard3();
    modexp(got, sig, 0x10001, MODULUS);
    got[7] ^= guard4();
    got[16] ^= salt;
    return memcmp(got, want, sizeof got) == 0;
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
    char name[64], licence[320];
    int interactive = argc != 3;
    u32 salt = guard2();
    puts("BlinkNote Pro 4.1 - Blinksoft");
    if (interactive) {
        ask("Name   : ", name, sizeof name);
        ask("Licence: ", licence, sizeof licence);
    } else {
        strncpy(name, argv[1], sizeof name - 1);
        name[sizeof name - 1] = 0;
        strncpy(licence, argv[2], sizeof licence - 1);
        licence[sizeof licence - 1] = 0;
    }
    int ok = check(name, licence, salt);
    puts(ok ? "Licence accepted. Thank you for buying BlinkNote Pro!" : "Invalid licence.");
    if (interactive) {
        printf("Press Enter to close.");
        fflush(stdout);
        getchar();
    }
    return ok ? 0 : 1;
}
