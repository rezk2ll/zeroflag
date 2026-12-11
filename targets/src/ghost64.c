/* Ghost64 - "BlinkSync 3.1", for the mission "No imports, no strings".
   No C runtime, no import table, no readable string. The program finds ntdll through the PEB, finds its
   functions by a hash of their names, and talks to the kernel with its own syscall instruction.
   Usage: ghost64.exe NAME SERIAL        SERIAL = XXXXXXXX-XXXXXXXX
   Build: zig cc -target x86_64-windows-gnu -O1 -s -nostdlib -fno-builtin -Wl,-e,start -o bin/ghost64.exe src/ghost64.c */
typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned int u32;
typedef unsigned long long u64;
#include "ghost64_data.h"

#define NOINLINE __attribute__((noinline))
#define ROR(v, n) (((v) >> (n)) | ((v) << (32 - (n))))
#define ROL(v, n) (((v) << (n)) | ((v) >> (32 - (n))))

/* sc(number, a1 .. a9): one syscall instruction for the whole program */
long sc(u64 nr, u64 a1, u64 a2, u64 a3, u64 a4, u64 a5, u64 a6, u64 a7, u64 a8, u64 a9);
__asm__(".text\n.globl sc\nsc:\n"
        "  subq $0x58, %rsp\n"
        "  movl %ecx, %eax\n"            /* the syscall number */
        "  movq %rdx, %r10\n"            /* argument 1 */
        "  movq %r8, %rdx\n"             /* argument 2 */
        "  movq %r9, %r8\n"              /* argument 3 */
        "  movq 0x80(%rsp), %r9\n"       /* argument 4 */
        "  movq 0x88(%rsp), %r11\n  movq %r11, 0x28(%rsp)\n"
        "  movq 0x90(%rsp), %r11\n  movq %r11, 0x30(%rsp)\n"
        "  movq 0x98(%rsp), %r11\n  movq %r11, 0x38(%rsp)\n"
        "  movq 0xA0(%rsp), %r11\n  movq %r11, 0x40(%rsp)\n"
        "  movq 0xA8(%rsp), %r11\n  movq %r11, 0x48(%rsp)\n"
        "  syscall\n"
        "  addq $0x58, %rsp\n"
        "  ret\n");

static u8 *peb(void)
{
    u8 *p;
    __asm__ volatile("movq %%gs:0x60, %0" : "=r"(p));
    return p;
}

/* walk the loader's module list and compare a hash of each DLL name */
NOINLINE static u8 *find_module(u32 want)
{
    u8 *ldr = *(u8 **)(peb() + 0x18);
    u8 *head = ldr + 0x20, *e;                           /* InMemoryOrderModuleList */
    for (e = *(u8 **)head; e != head; e = *(u8 **)e) {
        u16 len = *(u16 *)(e + 0x48), i;                 /* BaseDllName.Length, in bytes */
        u16 *name = *(u16 **)(e + 0x50);
        u32 h = SEED;
        for (i = 0; i < len / 2; i++) {
            u32 c = name[i];
            if (c >= 'A' && c <= 'Z') c += 32;
            h = ROR(h, 13) + c;
        }
        if (h == want) return *(u8 **)(e + 0x20);        /* DllBase */
    }
    return 0;
}

/* walk a module's export table and compare a hash of each name */
NOINLINE static u8 *find_export(u8 *base, u32 want)
{
    u8 *nt = base + *(u32 *)(base + 0x3C);
    u8 *exp = base + *(u32 *)(nt + 0x88);                /* export directory */
    u32 n = *(u32 *)(exp + 0x18), i;
    u32 *funcs = (u32 *)(base + *(u32 *)(exp + 0x1C));
    u32 *names = (u32 *)(base + *(u32 *)(exp + 0x20));
    u16 *ords = (u16 *)(base + *(u32 *)(exp + 0x24));
    for (i = 0; i < n; i++) {
        const u8 *s = base + names[i];
        u32 h = SEED;
        while (*s) h = ROR(h, 13) + *s++;
        if (h == want) return base + funcs[ords[i]];
    }
    return 0;
}

/* an Nt function in ntdll starts with: mov r10, rcx / mov eax, NUMBER. Take the number, leave the function.
   If the first bytes are not those (a hook, or a debugger's breakpoint), read a neighbour instead: the stubs
   sit 20h bytes apart and their numbers go up by one. */
NOINLINE static u32 syscall_number(u8 *base, u32 want)
{
    u8 *f = find_export(base, want);
    u32 i;
    if (!f) return 0xFFFFFFFF;
    for (i = 0; i < 8; i++, f += 0x20)
        if (*(u32 *)f == 0xB8D18B4C) return *(u32 *)(f + 4) - i;
    return 0xFFFFFFFF;
}

static u32 nr_write, nr_exit;
static u64 out_handle;

NOINLINE static void say(const u8 *enc, u32 len, u8 key)
{
    u8 buf[64];
    u64 iosb[2];
    u32 i;
    for (i = 0; i < len; i++) buf[i] = enc[i] ^ (u8)(key + 7 * i);
    sc(nr_write, out_handle, 0, 0, 0, (u64)iosb, (u64)buf, len, 0, 0);
}

NOINLINE static void say_plain(const u8 *s, u32 len)
{
    u64 iosb[2];
    sc(nr_write, out_handle, 0, 0, 0, (u64)iosb, (u64)s, len, 0, 0);
}

static int hex8(const u8 *s, u32 *out)
{
    u32 v = 0, i;
    for (i = 0; i < 8; i++) {
        u32 c = s[i], d;
        if (c >= '0' && c <= '9') d = c - '0';
        else if (c >= 'A' && c <= 'F') d = c - 'A' + 10;
        else if (c >= 'a' && c <= 'f') d = c - 'a' + 10;
        else return 0;
        v = v << 4 | d;
    }
    *out = v;
    return 1;
}

/* the command line as the loader left it: UTF-16 in the process parameters. Fills name and serial. */
NOINLINE static int arguments(u8 *params, u8 *name, u32 *nlen, u8 *serial)
{
    u16 *p = *(u16 **)(params + 0x78);
    u32 left = *(u16 *)(params + 0x70) / 2, n;
    int quoted = 0;
    for (; left && (quoted || (*p != ' ' && *p != '\t')); p++, left--)   /* the program's own path */
        if (*p == '"') quoted = !quoted;
    for (; left && (*p == ' ' || *p == '\t'); p++, left--);
    for (n = 0; left && *p != ' ' && *p != '\t'; p++, left--) {
        if (n == 32 || *p > 0x7E) return 0;
        name[n++] = (u8)*p;
    }
    *nlen = n;
    for (; left && (*p == ' ' || *p == '\t'); p++, left--);
    for (n = 0; left && *p != ' ' && *p != '\t'; p++, left--) {
        if (n == 17 || *p > 0x7E) return 0;
        serial[n++] = (u8)*p;
    }
    for (; left && (*p == ' ' || *p == '\t'); p++, left--);
    return *nlen && n == 17 && !left;
}

void start(void)
{
    u8 *params = *(u8 **)(peb() + 0x20);
    u8 *ntdll = find_module(H_NTDLL);
    u8 name[32], serial[17];
    u32 nlen = 0, a, b, h, k = K0, i, code = 1;
    u64 port = 0;
    u32 (*crc)(u32, const u8 *, u32) = (u32 (*)(u32, const u8 *, u32))find_export(ntdll, H_RtlComputeCrc32);
    u16 (*upper)(u16) = (u16 (*)(u16))find_export(ntdll, H_RtlUpcaseUnicodeChar);

    nr_write = syscall_number(ntdll, H_NtWriteFile);
    nr_exit = syscall_number(ntdll, H_NtTerminateProcess);
    out_handle = *(u64 *)(params + 0x28);                /* StandardOutput */

    /* the debug port, asked for without touching ntdll's NtQueryInformationProcess */
    sc(syscall_number(ntdll, H_NtQueryInformationProcess), (u64)-1, 7, (u64)&port, 8, 0, 0, 0, 0, 0);
    k ^= (u32)port & 0x5EC0DE5A;

    say(S_BANNER, sizeof S_BANNER, BANNER_KEY);
    if (!arguments(params, name, &nlen, serial) || serial[8] != '-' || !hex8(serial, &a) || !hex8(serial + 9, &b)) {
        say(S_USAGE, sizeof S_USAGE, USAGE_KEY);
        sc(nr_exit, (u64)-1, 2, 0, 0, 0, 0, 0, 0, 0);
    }
    for (i = 0; i < nlen; i++) name[i] = (u8)upper(name[i]);          /* the serial does not care about case */
    h = crc(0, name, nlen);
    if (a == (h ^ k) && b == ROL(h, 11) * 0x01000193u + nlen + k) {
        say(S_GOOD1, sizeof S_GOOD1, GOOD1_KEY);
        say_plain(name, nlen);
        say(S_GOOD2, sizeof S_GOOD2, GOOD2_KEY);
        code = 0;
    } else
        say(S_BAD, sizeof S_BAD, BAD_KEY);
    sc(nr_exit, (u64)-1, code, 0, 0, 0, 0, 0, 0, 0);
}
