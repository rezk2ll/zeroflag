/* Nano64 - "BlinkLock 2.0", for the mission "Nanomites".
   The program starts itself a second time and debugs that copy. In the copy, seven conditional jumps of the
   serial check are missing: each is one breakpoint and five NOPs. The parent catches every breakpoint, looks
   the address up in a table, tests the flags the way the missing jump would have, and sets the child's RIP.
   Usage: nano64.exe NAME SERIAL        SERIAL = XXXXXXXX-XXXXXXXX
   Build: zig cc ... -o bin/nano64.exe src/nano64.c, then noaslr.py, then seal_nano64.py (encrypts the table). */
#include <windows.h>
#include <stdio.h>
#include <string.h>

typedef unsigned int u32;
typedef unsigned char u8;
#define NOINLINE __attribute__((noinline))

int nano_check(const char *name, u32 a, u32 b);
extern const u8 nano_table[];

/* the check. NANO = one int3 and five nops where a conditional jump used to be */
__asm__(".intel_syntax noprefix\n"
        ".macro NANO\n  .byte 0xCC, 0x90, 0x90, 0x90, 0x90, 0x90\n.endm\n"
        ".text\n.globl nano_check\n.p2align 4\n"
        "nano_check:\n"
        "  mov r9d, 0x4E414E30\n"
        "  xor r10d, r10d\n"
        "n_loop:\n"
        "  movzx eax, byte ptr [rcx]\n"
        "  test al, al\n"
        "s1: NANO\n"                      /* jz  n_done */
        "  cmp al, 0x61\n"
        "s2: NANO\n"                      /* jb  n_noup */
        "  cmp al, 0x7A\n"
        "s3: NANO\n"                      /* ja  n_noup */
        "  sub al, 0x20\n"
        "n_noup:\n"
        "  xor r9d, eax\n"
        "  imul r9d, r9d, 0x01000193\n"
        "  rol r9d, 7\n"
        "  test r10d, 1\n"
        "s4: NANO\n"                      /* jnz n_odd */
        "  add r9d, 0x5F3759DF\n"
        "  jmp n_next\n"
        "n_odd:\n"
        "  xor r9d, 0xDEADC0DE\n"
        "n_next:\n"
        "  inc rcx\n"
        "  inc r10d\n"
        "  jmp n_loop\n"
        "n_done:\n"
        "  cmp r10d, 3\n"
        "s5: NANO\n"                      /* jl  n_bad */
        "  mov eax, r9d\n"
        "  xor eax, 0x0FFB10C5\n"
        "  cmp eax, edx\n"
        "s6: NANO\n"                      /* jne n_bad */
        "  mov eax, r9d\n"
        "  rol eax, 13\n"
        "  add eax, r10d\n"
        "  not eax\n"
        "  cmp eax, r8d\n"
        "s7: NANO\n"                      /* jne n_bad */
        "  mov eax, 1\n"
        "  ret\n"
        "n_bad:\n"
        "  xor eax, eax\n"
        "  ret\n"
        "d1: NANO\n"                      /* never reached: three entries of the table point here */
        "  xor eax, eax\n"
        "d2: NANO\n"
        "  inc eax\n"
        "d3: NANO\n"
        "  ret\n"
        ".section .rdata,\"dr\"\n.globl nano_table\n.p2align 4\n"
        "nano_table:\n"
        "  .ascii \"NANOTBL1\"\n"
        "  .long 10\n"
        "  .long d2 - nano_check, 0xC, n_loop - nano_check\n"
        "  .long s4 - nano_check, 0x5, n_odd - nano_check\n"
        "  .long s1 - nano_check, 0x4, n_done - nano_check\n"
        "  .long s7 - nano_check, 0x5, n_bad - nano_check\n"
        "  .long d1 - nano_check, 0x4, n_next - nano_check\n"
        "  .long s3 - nano_check, 0x7, n_noup - nano_check\n"
        "  .long s5 - nano_check, 0xC, n_bad - nano_check\n"
        "  .long s2 - nano_check, 0x2, n_noup - nano_check\n"
        "  .long d3 - nano_check, 0xF, n_done - nano_check\n"
        "  .long s6 - nano_check, 0x5, n_bad - nano_check\n"
        ".text\n.att_syntax\n");

/* would a jump with this condition code be taken? The low four bits of a Jcc opcode, and EFLAGS. */
static int taken(u32 cc, u32 f)
{
    int cf = f & 1, pf = f >> 2 & 1, zf = f >> 6 & 1, sf = f >> 7 & 1, of = f >> 11 & 1, r;
    switch (cc >> 1) {
    case 0: r = of; break;
    case 1: r = cf; break;
    case 2: r = zf; break;
    case 3: r = cf | zf; break;
    case 4: r = sf; break;
    case 5: r = pf; break;
    case 6: r = sf != of; break;
    default: r = zf | (sf != of); break;
    }
    return r ^ (cc & 1);
}

/* where does the child go on from the breakpoint at this offset? 0xFFFFFFFF: not one of ours */
NOINLINE static u32 decide(u32 off, u32 eflags)
{
    const u32 *e = (const u32 *)(nano_table + 12);
    u32 n = *(const u32 *)(nano_table + 8), i;
    for (i = 0; i < n; i++, e += 3) {
        u32 key = 0x9E3779B9u * (i + 1) ^ 0x4E414E4F;
        if ((e[0] ^ key) != off) continue;
        return taken(e[1] ^ key, eflags) ? e[2] ^ key : off + 6;
    }
    return 0xFFFFFFFF;
}

static int debug_child(char *cmdline, DWORD *code)
{
    STARTUPINFOA si;
    PROCESS_INFORMATION pi;
    DEBUG_EVENT ev;
    memset(&si, 0, sizeof si);
    si.cb = sizeof si;
    if (!CreateProcessA(NULL, cmdline, NULL, NULL, FALSE, DEBUG_ONLY_THIS_PROCESS, NULL, NULL, &si, &pi)) return 0;
    for (;;) {
        DWORD cont = DBG_CONTINUE;
        if (!WaitForDebugEvent(&ev, INFINITE)) return 0;
        if (ev.dwDebugEventCode == CREATE_PROCESS_DEBUG_EVENT) CloseHandle(ev.u.CreateProcessInfo.hFile);
        else if (ev.dwDebugEventCode == LOAD_DLL_DEBUG_EVENT) CloseHandle(ev.u.LoadDll.hFile);
        else if (ev.dwDebugEventCode == EXIT_PROCESS_DEBUG_EVENT) {
            *code = ev.u.ExitProcess.dwExitCode;
            ContinueDebugEvent(ev.dwProcessId, ev.dwThreadId, DBG_CONTINUE);
            return 1;
        } else if (ev.dwDebugEventCode == EXCEPTION_DEBUG_EVENT) {
            EXCEPTION_RECORD *r = &ev.u.Exception.ExceptionRecord;
            unsigned long long off = (unsigned long long)r->ExceptionAddress - (unsigned long long)nano_check;
            cont = DBG_EXCEPTION_NOT_HANDLED;
            if (r->ExceptionCode == EXCEPTION_BREAKPOINT) {
                cont = DBG_CONTINUE;                              /* also the loader's own first breakpoint */
                if (off < 0x1000) {
                    CONTEXT ctx;
                    u32 to;
                    memset(&ctx, 0, sizeof ctx);
                    ctx.ContextFlags = CONTEXT_CONTROL;
                    GetThreadContext(pi.hThread, &ctx);
                    to = decide((u32)off, ctx.EFlags);
                    if (to == 0xFFFFFFFF) cont = DBG_EXCEPTION_NOT_HANDLED;
                    else {
                        ctx.Rip = (unsigned long long)nano_check + to;
                        SetThreadContext(pi.hThread, &ctx);
                    }
                }
            }
        }
        ContinueDebugEvent(ev.dwProcessId, ev.dwThreadId, cont);
    }
}

int main(int argc, char **argv)
{
    u32 a, b;
    char tail, cmd[1024], self[520];
    DWORD code = 1;
    if ((argc != 3 && argc != 4) || !argv[1][0] || strlen(argv[1]) > 32 || strchr(argv[1], '"') || strlen(argv[2]) != 17 || sscanf(argv[2], "%8X-%8X%c", &a, &b, &tail) != 2) {
        puts("BlinkLock 2.0 (c) Blinksoft\nusage: nano64.exe NAME XXXXXXXX-XXXXXXXX");
        return 2;
    }
    if (argc == 4)                                       /* the second copy: only the check, no output */
        return argv[3][0] == '#' && nano_check(argv[1], a, b) ? 0 : 1;
    puts("BlinkLock 2.0 (c) Blinksoft");
    GetModuleFileNameA(NULL, self, sizeof self);
    snprintf(cmd, sizeof cmd, "\"%s\" \"%s\" %s #", self, argv[1], argv[2]);
    if (!debug_child(cmd, &code)) {
        puts("Cannot start.");
        return 3;
    }
    if (code == 0) printf("Registered to %s. Thank you.\n", argv[1]);
    else puts("Wrong serial.");
    return code == 0 ? 0 : 1;
}
