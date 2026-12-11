/* VMHost64 - the crew's own virtual CPU, for the mission "Build a VM".
   Runs a bytecode file on a name and a serial. The student writes the bytecode.
   The machine is documented in solutions/offvm.py, which is the same machine in Python.
   Usage: vmhost64.exe NAME SERIAL PROGRAM.bin        SERIAL = XXXXXXXX-XXXXXXXX
   A file that starts with "OVM1" is a sealed container: opcode numbers shuffled by a seed, bytes encrypted. */
#include <stdio.h>
#include <string.h>

typedef unsigned int u32;
typedef unsigned char u8;
#define MAX_CODE 1024
#define MAX_STEPS 100000

static const u8 OPERAND[16] = {0, 4, 1, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 0, 0};
static char err[64];

static int unseal(const u8 *data, size_t size, u8 *body, u32 *len)
{
    u32 seed, x, i, n, pc;
    u8 perm[16], key;
    memcpy(&seed, data + 4, 4);
    n = data[8] | (u32)data[9] << 8;
    if (size != 10 + n) { strcpy(err, "container length is wrong"); return 0; }
    for (i = 0; i < 16; i++) perm[i] = (u8)i;
    x = seed;
    for (i = 15; i > 0; i--) {
        x = x * 1103515245u + 12345u;
        u32 j = (x >> 16) % (i + 1);
        u8 t = perm[i]; perm[i] = perm[j]; perm[j] = t;
    }
    key = (u8)(seed ^ 0xA5);
    for (i = 0; i < n; i++) {
        u8 p = data[10 + i] ^ key;
        body[i] = p;
        key = (u8)(key + p + 0x3D);
    }
    for (pc = 0; pc < n;) {
        if (body[pc] > 15) { sprintf(err, "bad opcode %02X at %X", body[pc], pc); return 0; }
        body[pc] = perm[body[pc]];
        pc += 1 + OPERAND[body[pc]];
    }
    *len = n;
    return 1;
}

#define FAIL(...) do { sprintf(err, __VA_ARGS__); return 0; } while (0)
#define POP(v) do { if (!sp) FAIL("stack underflow at %X", at); (v) = stk[--sp]; } while (0)
#define PUSH(v) do { if (sp == 16) FAIL("stack overflow at %X", at); stk[sp++] = (v); } while (0)
#define NEED(n) do { if (pc + (n) > len) FAIL("ran off the end at %X", at); } while (0)

/* returns 1 and the halt value in *result, or 0 with a message in err */
static int run(const u8 *code, u32 len, const u8 *name, u32 nlen, u32 a, u32 b, u32 *result)
{
    u32 stk[16], reg[4] = {0}, in[3], sp = 0, pc = 0, steps = 0, x, y, at, n;
    in[0] = nlen; in[1] = a; in[2] = b;
    for (;;) {
        if (++steps > MAX_STEPS) FAIL("step limit");
        at = pc;
        NEED(1);
        u8 op = code[pc++];
        if (op > 15) FAIL("bad opcode %02X at %X", op, at);
        switch (op) {
        case 0: POP(x); *result = x; return 1;
        case 1: NEED(4); x = code[pc] | (u32)code[pc + 1] << 8 | (u32)code[pc + 2] << 16 | (u32)code[pc + 3] << 24; pc += 4; PUSH(x); break;
        case 2: NEED(1); x = in[code[pc++] % 3]; PUSH(x); break;
        case 3: POP(x); PUSH(x < nlen ? name[x] : 0); break;
        case 4: POP(y); POP(x); PUSH(x + y); break;
        case 5: POP(y); POP(x); PUSH(x - y); break;
        case 6: POP(y); POP(x); PUSH(x ^ y); break;
        case 7: POP(y); POP(x); PUSH(x * y); break;
        case 8: NEED(1); n = code[pc++] & 31; POP(x); PUSH(n ? (x << n) | (x >> (32 - n)) : x); break;
        case 9: NEED(1); x = reg[code[pc++] & 3]; PUSH(x); break;
        case 10: NEED(1); n = code[pc++] & 3; POP(x); reg[n] = x; break;
        case 14: POP(x); PUSH(x); PUSH(x); break;
        case 15: POP(y); POP(x); PUSH(x == y); break;
        default: {
            NEED(2);
            int rel = (short)(code[pc] | code[pc + 1] << 8);
            pc += 2;
            int take = 1;
            if (op != 11) { POP(x); take = (x == 0) == (op == 12); }
            if (take) {
                long long t = (long long)pc + rel;
                if (t < 0 || t > (long long)len) FAIL("jump out of the program at %X", at);
                pc = (u32)t;
            }
        } }
    }
}

int main(int argc, char **argv)
{
    static u8 data[MAX_CODE + 16], body[MAX_CODE + 16];
    const u8 *code = data;
    u32 a, b, len, result;
    char tail;
    size_t size;
    FILE *f;
    if (argc != 4) { puts("OFFVM host 1.0 / OFFBY1\nusage: vmhost64.exe NAME SERIAL PROGRAM.bin"); return 2; }
    if (strlen(argv[1]) > 32 || strlen(argv[2]) != 17 || sscanf(argv[2], "%8X-%8X%c", &a, &b, &tail) != 2) { puts("name up to 32 letters, serial XXXXXXXX-XXXXXXXX"); return 2; }
    if (!(f = fopen(argv[3], "rb"))) { puts("cannot open the program file"); return 2; }
    size = fread(data, 1, sizeof data, f);
    fclose(f);
    if (size > MAX_CODE + 10) { puts("vm error: program too long"); return 3; }
    len = (u32)size;
    if (size >= 4 && !memcmp(data, "OVM1", 4)) {
        if (size < 10 || !unseal(data, size, body, &len)) { printf("vm error: %s\n", size < 10 ? "container length is wrong" : err); return 3; }
        code = body;
    }
    if (!run(code, len, (const u8 *)argv[1], (u32)strlen(argv[1]), a, b, &result)) { printf("vm error: %s\n", err); return 3; }
    printf("halt %08X: %s\n", result, result == 1 ? "accepted" : "rejected");
    return result == 1 ? 0 : 1;
}
