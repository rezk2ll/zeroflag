/* Glasshouse 64 - the target of the capstone "Operation Glasshouse".
   A Lights Out game with five rooms. Without a licence: room 1. With glasshouse.lic: all five, and a vault phrase
   after the last one. The protection is the crew's Denuvo-style kit, all of it at once:
     - the licence is RSA-signed and holds six numbers; key = number XOR hash of something read from this machine
     - the keys are used, never compared: k[0] decrypts the bytecode that makes the boards, k[1] a text,
       k[2] and k[3] go into the bytecode, k[4] and the late k[5] into the vault phrase
     - four checksum guards over the key and the code, their results mixed into the keys
     - eighteen triggers in three functions: a wrong key silently spoils the phrase (and, in play, the board)
     - and build.sh packs the result (code encrypted, imports gone, a stub that leaves under a debugger)
   Usage: glasshouse64.exe [MOVES.txt]     moves are squares like c3 (column a-e, row 1-5), q quits
   Bytecode, texts and triggers come from glass_gen.py; the guard table is filled in by seal_glass64.py. */
#include <windows.h>
#include <stdio.h>
#include <string.h>
#include "rsalic64_key.h"

typedef unsigned int u32;
typedef unsigned long long u64;
typedef unsigned char u8;
#define LIMBS 32

u32 g_k[5], g_e5, g_acc = 0x6A09E667, g_taint, g_room, g_moves, g_board;
char g_name[40];
static inline __attribute__((always_inline)) u32 rol(u32 v, u32 n);
#define HIT(damage) do { g_taint ^= (damage); g_board ^= 1u << ((damage) % 25); } while (0)
#include "glasshouse64_code.h"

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
GUARD(guard2, 1, 0xBB67AE85, 7, 0x7F4A)      /* guard4 and all code after it up to the end of open_licence */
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

/* ---- the virtual CPU: makes the boards. opcode = low four bits of a byte ---- */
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

/* ---- the game ---- */
__attribute__((noinline)) u32 room_board(u32 room)
{
    u8 code[sizeof vm_code];
    if (room == 1) return ROOM1;
    stream(g_k[0], code, vm_code, sizeof vm_code);
    return vm_run(code, (const u8 *)"", room, g_k[2], g_k[3]) & 0x1FFFFFF;
}

__attribute__((noinline)) void enter_room(u32 room)
{
    g_room = room; g_moves = 0;
    g_board = room_board(room);
    g_acc = (rol(g_acc, 7) ^ g_board) * 0x01000193;
    TRIGGERS_ENTER
}

__attribute__((noinline)) void toggle(u32 pos)
{
    int r = (int)pos / 5, c = (int)pos % 5;
    g_board ^= 1u << pos;
    if (r > 0) g_board ^= 1u << (pos - 5);
    if (r < 4) g_board ^= 1u << (pos + 5);
    if (c > 0) g_board ^= 1u << (pos - 1);
    if (c < 4) g_board ^= 1u << (pos + 1);
    g_moves++;
    TRIGGERS_TOGGLE
}

/* the prize. e[5] is turned into its key here, late, from values read again on the spot */
__attribute__((noinline)) void vault(u32 *out)
{
    u32 a, b, c, d, build, k5;
    TRIGGERS_VAULT
    build = *(volatile u32 *)0x7FFE0260;
    CPUID(1, a, b, c, d);
    k5 = g_e5 ^ (build * 0x9E3779B1) ^ rol(a, 13);
    a = ((g_k[4] ^ rol(k5, 7)) * 0x85EBCA6B) ^ g_acc ^ g_taint ^ guard4();
    b = (rol(a, 9) + k5) * 0xC2B2AE35;
    out[0] = a;
    out[1] = b ^ (b >> 13);
}

/* opens the 128 bytes of a licence with the public key and turns e[0..4] into keys with this machine's fingerprint */
__attribute__((noinline)) int open_licence(const u8 *raw, u32 salt)
{
    u8 block[LIMBS * 4];
    u32 sig[LIMBS], got[LIMBS], e[6];
    size_t i, n;
    for (i = 0; i < LIMBS; i++) {
        const u8 *p = raw + LIMBS * 4 - 4 - 4 * i;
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
    if (i < 10 || i + 29 > sizeof block || block[i] != 0x00 || memcmp(block + i + 1, "GH1", 4) != 0) return 0;
    memcpy(e, block + i + 5, 24);
    n = sizeof block - (i + 29);
    if (n > 32) n = 32;
    memcpy(g_name, block + i + 29, n);
    g_name[n] = 0;
    g_k[0] = e[0] ^ fp_cpu();
    g_k[1] = e[1] ^ fp_vol();
    g_k[2] = e[2] ^ fp_name() ^ guard3();
    g_k[3] = e[3] ^ fp_kusd();
    g_k[4] = e[4] ^ fp_peb() ^ salt;
    g_e5 = e[5];
    return 1;
}

static int load_licence(u32 salt)
{
    u8 raw[LIMBS * 4];
    size_t n;
    FILE *f = fopen("glasshouse.lic", "rb");
    if (!f) return 0;
    n = fread(raw, 1, sizeof raw, f);
    fclose(f);
    return n == sizeof raw && open_licence(raw, salt);
}

static void show(void)
{
    int r, c;
    puts("    a b c d e");
    for (r = 0; r < 5; r++) {
        printf("  %d ", r + 1);
        for (c = 0; c < 5; c++) printf("%c ", (g_board >> (r * 5 + c)) & 1 ? '#' : '.');
        putchar('\n');
    }
}

int main(int argc, char **argv)
{
    char text[sizeof status_enc + 1], tok[16];
    u32 out[2], i, room, last = 1;
    FILE *in = stdin;
    u32 salt = guard2();
    puts("Glasshouse 64 - Blinksoft Games");
    if (argc > 1 && !(in = fopen(argv[1], "r"))) { puts("Cannot open the moves file."); return 2; }
    if (load_licence(salt)) {
        printf("Licensed to: %s\n", g_name);
        stream(g_k[1], (u8 *)text, status_enc, sizeof status_enc);
        for (i = 0; i < sizeof status_enc; i++)
            if ((u8)text[i] < 0x20 || (u8)text[i] > 0x7E) text[i] = '?';
        text[sizeof status_enc] = 0;
        printf("Status: %s\n", text);
        last = 5;
    } else puts("Demo: room 1 only. (No valid glasshouse.lic.)");
    for (room = 1; room <= last; room++) {
        enter_room(room);
        printf("Room %u\n", room);
        show();
        while (g_board) {
            if (fscanf(in, "%15s", tok) != 1 || tok[0] == 'q') { puts("Bye."); return 1; }
            if (tok[0] < 'a' || tok[0] > 'e' || tok[1] < '1' || tok[1] > '5' || tok[2]) { puts("A move is a square like c3."); continue; }
            toggle((u32)(tok[1] - '1') * 5 + (u32)(tok[0] - 'a'));
        }
        printf("Room %u cleared in %u moves.\n", room, g_moves);
    }
    if (last == 1) { puts("Buy Glasshouse to enter room 2."); return 0; }
    vault(out);
    printf("Vault phrase: %08X-%08X\n", out[0], out[1]);
    return 0;
}
