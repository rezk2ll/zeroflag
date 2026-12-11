/* VMCrack64 - practice target for the mission "Break a VM".
   The serial check is not x64 code: it is a program for a small virtual CPU that lives in this file.
   Usage: vmcrack64.exe            (asks for name and serial)
          vmcrack64.exe NAME SERIAL
   The bytecode comes from vm_asm.py. */
#include <windows.h>
#include <stdio.h>
#include <string.h>
#include "vmcrack64_code.h"

typedef struct vm {
    unsigned int r[8];        /* eight 32-bit registers */
    unsigned int pc;          /* offset of the next instruction in the bytecode */
    unsigned int zf;          /* zero flag, set by the compare */
    unsigned int running;
    const unsigned char *code;
    const unsigned char *name;
    unsigned int in[3];       /* inputs: length of the name, first half of the serial, second half */
} vm;

typedef void (*handler)(vm *);

#define H(n) __attribute__((noinline)) static void n(vm *m)
#define REGS unsigned char b = m->code[m->pc++]; unsigned int *d = &m->r[(b >> 4) & 7], *s = &m->r[b & 7]
#define REG  unsigned int *d = &m->r[m->code[m->pc++] & 7]

static unsigned int imm32(vm *m)
{
    unsigned int v;
    memcpy(&v, m->code + m->pc, 4);
    m->pc += 4;
    return v;
}
static void jump(vm *m, int take)
{
    short rel;
    memcpy(&rel, m->code + m->pc, 2);
    m->pc += 2;
    if (take) m->pc += rel;
}

H(h_xor)  { REGS; *d ^= *s; }
H(h_jnz)  { jump(m, !m->zf); }
H(h_ldb)  { REGS; *d = m->name[*s]; }
H(h_movi) { REG; *d = imm32(m); }
H(h_halt) { m->running = 0; }
H(h_rol)  { REG; unsigned n = m->code[m->pc++] & 31; *d = (*d << n) | (*d >> ((32 - n) & 31)); }
H(h_cmp)  { REGS; m->zf = *d == *s; }
H(h_add)  { REGS; *d += *s; }
H(h_jmp)  { jump(m, 1); }
H(h_mul)  { REGS; *d *= *s; }
H(h_ldi)  { REG; *d = m->in[m->code[m->pc++] % 3]; }
H(h_inc)  { REG; *d += 1; }
H(h_mov)  { REGS; *d = *s; }
H(h_sub)  { REGS; *d -= *s; }
H(h_jz)   { jump(m, m->zf); }
H(h_addi) { REG; *d += imm32(m); }

static const handler handlers[16] = {
    h_xor, h_jnz, h_ldb, h_movi, h_halt, h_rol, h_cmp, h_add,
    h_jmp, h_mul, h_ldi, h_inc, h_mov, h_sub, h_jz, h_addi,
};

/* fetch an opcode, look up its handler, call it, repeat */
__attribute__((noinline)) static unsigned int vm_run(vm *m)
{
    m->pc = 0;
    m->running = 1;
    while (m->running) {
        unsigned char op = m->code[m->pc++];
        handlers[op & 15](m);
    }
    return m->r[0];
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
    puts("BlinkVault 2.0 - Blinksoft");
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
