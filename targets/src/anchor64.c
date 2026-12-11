/* Anchor64 - practice target for the mission "Denuvo-style: bound to the machine".
   BlinkNote Pro 5.0. The licence file is signed with RSA and holds six numbers. Each one, xored with a
   hash of something read from this machine, gives a key: for the bytecode, for a text, for the export maths.
   There is no comparison with a right answer anywhere. On the wrong machine the program runs on garbage.
   Four checksum guards cover the key and the code; their results are mixed into the keys.
   Usage: anchor64.exe            (asks for a word)
          anchor64.exe WORD       prints the export code for WORD
   Needs blinknote.lic in the current folder. The bytecode comes from anchor_gen.py,
   the guard table is filled in after linking by seal_anchor64.py. */
#include <windows.h>
#include <stdio.h>
#include <string.h>
#include "rsalic64_key.h"
#include "anchor64_code.h"

typedef unsigned int u32;
typedef unsigned long long u64;
typedef unsigned char u8;
#define LIMBS 32

typedef struct { u32 rva, len, expect; } Seal;
static volatile Seal SEALS[4] = {
    {0x5EA10001, 0x5EA10002, 0x5EA10003},
    {0x5EA10011, 0x5EA10012, 0x5EA10013},
    {0x5EA10021, 0x5EA10022, 0x5EA10023},
    {0x5EA10031, 0x5EA10032, 0x5EA10033},
};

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
GUARD(guard2, 1, 0xBB67AE85, 7, 0x7F4A)      /* guard4 and everything after it up to the end of load_licence */
GUARD(guard3, 2, 0x3C6EF372, 3, 0x1B87)      /* guard1 and guard2 */
GUARD(guard4, 3, 0xA54FF53A, 11, 0x85EB)     /* guard3 */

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

__attribute__((noinline)) void mulmod(u32 *r, const u32 *a, const u32 *b, const u32 *n)
{
    u32 acc[LIMBS] = {0};
    int bit, i;
    for (bit = LIMBS * 32 - 1; bit >= 0; bit--) {
        u32 carry = 0;
        for (i = 0; i < LIMBS; i++) {
            u32 next = acc[i] >> 31;
            acc[i] = (acc[i] << 1) | carry;
            carry = next;
        }
        reduce_once(acc, carry, n);
        if ((a[bit / 32] >> (bit % 32)) & 1) {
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

/* ---- the fingerprint: five things read from the machine, each hashed to 32 bits ---- */
static inline __attribute__((always_inline)) u32 mix(u32 s, const void *data, u32 n)
{
    const u8 *p = data;
    while (n--) s = (s ^ *p++) * 0x01000193;
    return s ^ (s >> 15);
}

#define CPUID(leaf, a, b, c, d) __asm__ volatile("cpuid" : "=a"(a), "=b"(b), "=c"(c), "=d"(d) : "a"(leaf), "c"(0))

/* the processor: vendor text and family/model/stepping, straight from the CPUID instruction */
__attribute__((noinline)) u32 fp_cpu(void)
{
    u32 a, b, c, d, buf[4];
    CPUID(0, a, b, c, d);
    buf[0] = b; buf[1] = d; buf[2] = c;
    CPUID(1, a, b, c, d);
    buf[3] = a;
    return mix(0x811C9DC5, buf, 16);
}

/* the serial number of drive C:, through the Windows API */
__attribute__((noinline)) u32 fp_vol(void)
{
    DWORD serial = 0;
    GetVolumeInformationA("C:\\", NULL, 0, &serial, NULL, NULL, NULL, 0);
    return mix(0x1F3D5B79, &serial, 4);
}

/* the computer name, through the Windows API */
__attribute__((noinline)) u32 fp_name(void)
{
    char name[64] = {0};
    DWORD n = sizeof name;
    GetComputerNameA(name, &n);
    return mix(0x9747B28C, name, (u32)strlen(name));
}

/* Windows build and version, read from the page every process shares with the kernel. No API call. */
__attribute__((noinline)) u32 fp_kusd(void)
{
    u32 buf[3];
    buf[0] = *(volatile u32 *)0x7FFE0260;     /* NtBuildNumber */
    buf[1] = *(volatile u32 *)0x7FFE026C;     /* NtMajorVersion */
    buf[2] = *(volatile u32 *)0x7FFE0270;     /* NtMinorVersion */
    return mix(0x2545F491, buf, 12);
}

/* number of processors and the build again, read from the PEB. No API call. */
__attribute__((noinline)) u32 fp_peb(void)
{
    const u8 *peb = (const u8 *)__readgsqword(0x60);
    u32 buf[2];
    buf[0] = *(const u32 *)(peb + 0xB8);              /* NumberOfProcessors */
    buf[1] = *(const unsigned short *)(peb + 0x120);  /* OSBuildNumber */
    return mix(0x5BD1E995, buf, 8);
}

/* ---- the virtual CPU: runs the export maths. opcode = low four bits of a byte ---- */
static inline __attribute__((always_inline)) u32 rol(u32 v, u32 n)
{
    n &= 31;
    return (v << n) | (v >> ((32 - n) & 31));
}

__attribute__((noinline)) u32 vm_run(const u8 *code, const u8 *word, u32 len, u32 k2, u32 k3)
{
    u32 stk[16] = {0}, r[4] = {0}, in[3], sp = 0, pc = 0, budget = 4096, a, b;
    in[0] = len; in[1] = k2; in[2] = k3;
#define POP() (sp ? stk[--sp & 15] : 0)
#define PUSH(v) do { if (sp == 16) { memmove(stk, stk + 1, 60); sp = 15; } stk[sp++] = (v); } while (0)
#define ARG() code[pc & 127]
    while (budget--) {
        u32 op = code[pc++ & 127] & 15;
        switch (op) {
        case 0: return POP();
        case 1: a = ARG(); pc++; a |= (u32)ARG() << 8; pc++; a |= (u32)ARG() << 16; pc++; a |= (u32)ARG() << 24; pc++; PUSH(a); break;
        case 2: a = in[ARG() % 3]; pc++; PUSH(a); break;
        case 3: a = POP() & 31; PUSH(a < len ? word[a] : 0); break;
        case 4: b = POP(); a = POP(); PUSH(a + b); break;
        case 5: b = POP(); a = POP(); PUSH(a ^ b); break;
        case 6: b = POP(); a = POP(); PUSH(a * b); break;
        case 7: a = POP(); PUSH(rol(a, ARG())); pc++; break;
        case 8: PUSH(r[ARG() & 3]); pc++; break;
        case 9: r[ARG() & 3] = POP(); pc++; break;
        case 10: a = POP(); pc = a ? ARG() : pc + 1; break;
        case 11: b = POP(); a = POP(); PUSH(a - b); break;
        case 12: a = POP(); PUSH(a); PUSH(a); break;
        case 13: (void)POP(); break;
        case 14: break;
        case 15: b = POP(); a = POP(); PUSH(b); PUSH(a); break;
        }
    }
    return 0;
}

static void stream(u32 seed, u8 *out, const u8 *in, u32 n)
{
    u32 x = seed, i;
    for (i = 0; i < n; i++) {
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        out[i] = in[i] ^ (u8)x;
    }
}

/* the Pro feature. e[5] is turned into its key here, late, from values read again on the spot */
__attribute__((noinline)) void export_code(const u32 *k, u32 e5, const char *word, u32 *out)
{
    u8 code[sizeof vm_code];
    u32 a, b, c, d, v, build, k5;
    u32 len = (u32)strlen(word);
    if (len > 32) len = 32;
    stream(k[0], code, vm_code, sizeof vm_code);
    v = vm_run(code, (const u8 *)word, len, k[2], k[3]);
    v ^= guard4();
    build = *(volatile u32 *)0x7FFE0260;
    CPUID(1, a, b, c, d);
    k5 = e5 ^ (build * 0x9E3779B1) ^ rol(a, 13);
    out[0] = v ^ k[4];
    b = (rol(v, 9) + k5) * 0x85EBCA6B;
    out[1] = b ^ (b >> 13);
}

/* reads blinknote.lic, opens it with the public key, and turns e[0..4] into keys with this machine's fingerprint */
__attribute__((noinline)) int load_licence(u32 *k, u32 *e5, char *name, u32 salt)
{
    u8 raw[LIMBS * 4], block[LIMBS * 4];
    u32 sig[LIMBS], got[LIMBS], e[6];
    size_t i, n;
    FILE *f = fopen("blinknote.lic", "rb");
    if (!f) return 0;
    n = fread(raw, 1, sizeof raw, f);
    fclose(f);
    if (n != sizeof raw) return 0;
    for (i = 0; i < LIMBS; i++) {
        const u8 *p = raw + sizeof raw - 4 - 4 * i;
        sig[i] = ((u32)p[0] << 24) | ((u32)p[1] << 16) | ((u32)p[2] << 8) | p[3];
    }
    sig[0] ^= guard1();
    modexp(got, sig, 0x10001, MODULUS);
    for (i = 0; i < LIMBS; i++) {
        u8 *p = block + sizeof block - 4 - 4 * i;
        p[0] = (u8)(got[i] >> 24); p[1] = (u8)(got[i] >> 16); p[2] = (u8)(got[i] >> 8); p[3] = (u8)got[i];
    }
    if (block[0] != 0x00 || block[1] != 0x01) return 0;
    for (i = 2; i < sizeof block && block[i] == 0xFF; i++) ;
    if (i < 10 || i + 29 > sizeof block || block[i] != 0x00 || memcmp(block + i + 1, "BN5", 4) != 0) return 0;
    memcpy(e, block + i + 5, 24);
    n = sizeof block - (i + 29);
    if (n > 32) n = 32;
    memcpy(name, block + i + 29, n);
    name[n] = 0;
    k[0] = e[0] ^ fp_cpu();
    k[1] = e[1] ^ fp_vol();
    k[2] = e[2] ^ fp_name() ^ guard3();
    k[3] = e[3] ^ fp_kusd();
    k[4] = e[4] ^ fp_peb() ^ salt;
    *e5 = e[5];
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
    char name[40], word[64], text[sizeof status_enc + 1];
    u32 k[5], e5, out[2], i;
    int interactive = argc != 2;
    u32 salt = guard2();
    puts("BlinkNote Pro 5.0 - Blinksoft");
    if (!load_licence(k, &e5, name, salt)) {
        puts("No valid licence file (blinknote.lic).");
        if (interactive) { printf("Press Enter to close."); fflush(stdout); getchar(); }
        return 1;
    }
    printf("Licensed to: %s\n", name);
    stream(k[1], (u8 *)text, status_enc, sizeof status_enc);
    for (i = 0; i < sizeof status_enc; i++)
        if ((u8)text[i] < 0x20 || (u8)text[i] > 0x7E) text[i] = '?';
    text[sizeof status_enc] = 0;
    printf("Status: %s\n", text);
    if (interactive) ask("Word to export: ", word, sizeof word);
    else { strncpy(word, argv[1], sizeof word - 1); word[sizeof word - 1] = 0; }
    export_code(k, e5, word, out);
    printf("Export code: %08X-%08X\n", out[0], out[1]);
    if (interactive) { printf("Press Enter to close."); fflush(stdout); getchar(); }
    return 0;
}
