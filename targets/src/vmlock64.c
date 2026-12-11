/* VMLock64 - practice target for the mission "Break a better VM".
   A stack machine with no dispatcher loop: every handler fetches the next opcode itself and jumps to
   the next handler. The bytecode is encrypted with a rolling key, the high bits of every opcode are
   noise, and two instructions have two handlers each.
   Usage: vmlock64.exe            (asks for name and serial)
          vmlock64.exe NAME SERIAL
   The bytecode comes from vm2_asm.py. */
#include <windows.h>
#include <stdio.h>
#include <string.h>
#include "vmlock64_code.h"

typedef struct vm vm;
typedef void (*handler)(vm *);

struct vm {
    handler tab[16];          /* +00  handler for each opcode, filled in at run time */
    unsigned int stk[16];     /* +80  the stack */
    unsigned int r[4];        /* +C0  scratch registers */
    unsigned int sp;          /* +D0  number of values on the stack */
    unsigned int pc;          /* +D4  offset of the next byte of bytecode */
    unsigned int key;         /* +D8  rolling key, one byte */
    unsigned int result;      /* +DC */
    const unsigned char *code;/* +E0 */
    const unsigned char *name;/* +E8 */
    unsigned int in[3];       /* +F0  length of the name, first serial half, second serial half */
};

#define INLINE __attribute__((always_inline)) static inline
#define H(n) __attribute__((noinline)) static void n(vm *m)

INLINE unsigned char fetch(vm *m)
{
    unsigned char b = m->code[m->pc++] ^ (unsigned char)m->key;
    m->key = (unsigned char)(m->key + b + 0x3D);
    return b;
}
INLINE unsigned int fetch32(vm *m)
{
    unsigned int v = fetch(m);
    v |= (unsigned int)fetch(m) << 8;
    v |= (unsigned int)fetch(m) << 16;
    v |= (unsigned int)fetch(m) << 24;
    return v;
}
INLINE int fetch16(vm *m)
{
    unsigned int v = fetch(m);
    v |= (unsigned int)fetch(m) << 8;
    return (short)v;
}
INLINE unsigned int pop(vm *m) { return m->stk[--m->sp & 15]; }
INLINE void push(vm *m, unsigned int v) { m->stk[m->sp++ & 15] = v; }

/* the end of every handler: new key from pc, fetch an opcode, jump to its handler */
#define NEXT                                                     \
    do {                                                         \
        m->key = (unsigned char)(m->pc * 0x6B + 0xC5);           \
        __attribute__((musttail)) return m->tab[fetch(m) & 15](m); \
    } while (0)

H(h_xor)    { unsigned b = pop(m), a = pop(m); push(m, a ^ b); NEXT; }
H(h_xor2)   { unsigned b = pop(m), a = pop(m); push(m, (a | b) - (a & b)); NEXT; }   /* the compiler sees through this one: it comes out as a plain xor */
H(h_add)    { unsigned b = pop(m), a = pop(m); push(m, a + b); NEXT; }
H(h_add2)   { unsigned b = pop(m), a = pop(m); push(m, (a ^ b) + 2 * (a & b)); NEXT; }
H(h_sub)    { unsigned b = pop(m), a = pop(m); push(m, a - b); NEXT; }
H(h_mul)    { unsigned b = pop(m), a = pop(m); push(m, a * b); NEXT; }
H(h_rol)    { unsigned n = fetch(m) & 31, a = pop(m); push(m, (a << n) | (a >> ((32 - n) & 31))); NEXT; }
H(h_pushi)  { push(m, fetch32(m)); NEXT; }
H(h_pushin) { push(m, m->in[fetch(m) % 3]); NEXT; }
H(h_load)   { push(m, m->r[fetch(m) & 3]); NEXT; }
H(h_store)  { unsigned n = fetch(m) & 3; m->r[n] = pop(m); NEXT; }
H(h_ldb)    { push(m, m->name[pop(m)]); NEXT; }
H(h_jmp)    { int rel = fetch16(m); m->pc += rel; NEXT; }
H(h_jz)     { int rel = fetch16(m); if (pop(m) == 0) m->pc += rel; NEXT; }
H(h_jnz)    { int rel = fetch16(m); if (pop(m) != 0) m->pc += rel; NEXT; }
H(h_halt)   { m->result = pop(m); }

/* in the file the handlers stand in this order; the VM puts handler i at opcode (i * 7 + 3) & 15 */
static const handler shuffled[16] = {
    h_mul, h_load, h_jmp, h_halt, h_rol, h_add, h_add2, h_pushi,
    h_sub, h_store, h_xor2, h_xor, h_ldb, h_jnz, h_jz, h_pushin,
};

__attribute__((noinline)) static unsigned int vm_run(vm *m)
{
    for (unsigned i = 0; i < 16; i++) m->tab[(i * 7 + 3) & 15] = shuffled[i];
    m->sp = 0;
    m->pc = 0;
    m->key = 0xC5;
    m->tab[fetch(m) & 15](m);
    return m->result;
}

__attribute__((noinline)) static int check(const char *name, const char *serial)
{
    vm m;
    unsigned int a, b;
    char tail;
    size_t len = strlen(name);
    if (len < 3 || len > 32) return 0;
    if (strlen(serial) != 17 || sscanf(serial, "%8X-%8X%c", &a, &b, &tail) != 2) return 0;
    memset(&m, 0, sizeof m);
    m.code = vm_code;
    m.name = (const unsigned char *)name;
    m.in[0] = (unsigned int)len;
    m.in[1] = a;
    m.in[2] = b;
    return vm_run(&m) == 1;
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
    puts("BlinkVault 3.0 - Blinksoft");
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
