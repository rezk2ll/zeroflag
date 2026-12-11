/* Trigger64 - practice target for the mission "Triggers".
   BlinkCalc 2.0, a stack calculator. One visible licence check at start, and fifty small checks
   ("triggers") inside the operations. A trigger runs only now and then, and when it fails it
   changes the result next to it without a word. The triggers come from trig_gen.py.
   Usage: trigger64.exe NAME LICENCE [SESSION.txt]
          LICENCE = XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX. Without a session file it reads the keyboard.
   Words: a number, + - * / % neg dup swap sum max min, sto0..sto7, rcl0..rcl7, = (print), q (quit) */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef unsigned int u32;
typedef unsigned char u8;

volatile u8 KEY[16];          /* the licence, decoded */
volatile u8 NH[16];           /* the hash of the name */
static u32 stk[64], mem[8], sp, total, n_op[14];

#define ROL3(x) ((u8)(((x) << 3) | ((x) >> 5)))
#ifdef TRACE
static u8 seen[64];
#define SEEN(j) (seen[j] = 1)
#else
#define SEEN(j) ((void)0)
#endif
#include "trigger64_trigs.h"

static u32 pop(void) { return sp ? stk[--sp] : 0; }
static void push(u32 v) { if (sp < 64) stk[sp++] = v; }
#define OP(name) __attribute__((noinline)) u32 name(void)

OP(op_add)  { u32 b = pop(), a = pop(), v = a + b;            n_op[1]++;  TRIGS_1(v);  push(v); return v; }
OP(op_sub)  { u32 b = pop(), a = pop(), v = a - b;            n_op[2]++;  TRIGS_2(v);  push(v); return v; }
OP(op_mul)  { u32 b = pop(), a = pop(), v = a * b;            n_op[3]++;  TRIGS_3(v);  push(v); return v; }
OP(op_div)  { u32 b = pop(), a = pop(), v = b ? a / b : 0;    n_op[4]++;  TRIGS_4(v);  push(v); return v; }
OP(op_mod)  { u32 b = pop(), a = pop(), v = b ? a % b : 0;    n_op[5]++;  TRIGS_5(v);  push(v); return v; }
OP(op_neg)  { u32 v = 0 - pop();                              n_op[6]++;  TRIGS_6(v);  push(v); return v; }
OP(op_dup)  { u32 v = pop(); push(v);                         n_op[7]++;  TRIGS_7(v);  push(v); return v; }
OP(op_swap) { u32 b = pop(), a = pop(), v = a; push(b);       n_op[8]++;  TRIGS_8(v);  push(v); return v; }
OP(op_sum)  { u32 v = 0; while (sp) v += pop();               n_op[9]++;  TRIGS_9(v);  push(v); return v; }
OP(op_max)  { u32 b = pop(), a = pop(), v = a > b ? a : b;    n_op[10]++; TRIGS_10(v); push(v); return v; }
OP(op_min)  { u32 b = pop(), a = pop(), v = a < b ? a : b;    n_op[11]++; TRIGS_11(v); push(v); return v; }
__attribute__((noinline)) u32 op_num(u32 v)  {                n_op[0]++;  TRIGS_0(v);  push(v); return v; }
__attribute__((noinline)) u32 op_sto(u32 i)  { u32 v = pop(); n_op[12]++; TRIGS_12(v); mem[i & 7] = v; return v; }
__attribute__((noinline)) u32 op_rcl(u32 i)  { u32 v = mem[i & 7]; n_op[13]++; TRIGS_13(v); push(v); return v; }

/* 16 bytes from the name */
__attribute__((noinline)) void name_hash(const char *name, volatile u8 *out)
{
    u32 s = 0x811C9DC5, i;
    for (i = 0; i < 16; i++) {
        const u8 *p = (const u8 *)name;
        while (*p) s = (s ^ *p++) * 0x01000193;
        s = (s ^ i) * 0x01000193;
        out[i] = (u8)(s >> 13);
    }
}

static int hexval(int c)
{
    if (c >= '0' && c <= '9') return c - '0';
    c |= 0x20;
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    return -1;
}

/* XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX into 16 bytes. Returns 0 if the text has the wrong shape. */
__attribute__((noinline)) int decode(const char *lic, volatile u8 *out)
{
    int i, n = 0;
    if (strlen(lic) != 35) return 0;
    for (i = 0; i < 35; i++) {
        if (i % 9 == 8) { if (lic[i] != '-') return 0; continue; }
        int hi = hexval(lic[i]), lo = hexval(lic[i + 1]);
        if (hi < 0 || lo < 0) return 0;
        out[n++] = (u8)(hi << 4 | lo);
        i++;
    }
    return n == 16;
}

int main(int argc, char **argv)
{
    char word[32];
    u32 digest = 0x811C9DC5, v;
    FILE *in = stdin;
    const u8 *p;
    puts("BlinkCalc 2.0 - Blinksoft");
    if (argc < 3) { puts("usage: trigger64.exe NAME LICENCE [SESSION.txt]"); return 2; }
    name_hash(argv[1], NH);
    if (!decode(argv[2], KEY) || KEY[0] != (u8)(ROL3(NH[0]) ^ NH[5] ^ 0x3A)) {
        puts("Unregistered copy. The licence does not match the name.");
        return 1;
    }
    printf("Licensed to: %s\n", argv[1]);
    if (argc > 3 && !(in = fopen(argv[3], "r"))) { puts("cannot open the session file"); return 2; }
    while (fscanf(in, "%31s", word) == 1) {
        total++;
        if (word[0] >= '0' && word[0] <= '9') v = op_num((u32)strtoul(word, NULL, 10));
        else if (!strcmp(word, "+")) v = op_add();
        else if (!strcmp(word, "-")) v = op_sub();
        else if (!strcmp(word, "*")) v = op_mul();
        else if (!strcmp(word, "/")) v = op_div();
        else if (!strcmp(word, "%")) v = op_mod();
        else if (!strcmp(word, "neg")) v = op_neg();
        else if (!strcmp(word, "dup")) v = op_dup();
        else if (!strcmp(word, "swap")) v = op_swap();
        else if (!strcmp(word, "sum")) v = op_sum();
        else if (!strcmp(word, "max")) v = op_max();
        else if (!strcmp(word, "min")) v = op_min();
        else if (!strncmp(word, "sto", 3) && word[3]) v = op_sto((u32)(word[3] - '0'));
        else if (!strncmp(word, "rcl", 3) && word[3]) v = op_rcl((u32)(word[3] - '0'));
        else if (!strcmp(word, "=")) { printf("%u\n", sp ? stk[sp - 1] : 0); total--; continue; }
        else if (!strcmp(word, "q")) break;
        else { printf("? %s\n", word); total--; continue; }
        digest = (digest ^ v) * 0x01000193;
    }
    printf("Top of stack: %u\n", sp ? stk[sp - 1] : 0);
    for (p = (const u8 *)argv[1]; *p; p++) digest = (digest ^ *p) * 0x01000193;
    printf("Session digest: %08X\n", digest);
#ifdef TRACE
    { int j, n = 0; for (j = 0; j < 50; j++) n += seen[j]; printf("triggers evaluated: %d\n", n);
      for (j = 0; j < 50; j++) if (seen[j]) printf("%d ", j); putchar('\n'); }
#endif
    return 0;
}
