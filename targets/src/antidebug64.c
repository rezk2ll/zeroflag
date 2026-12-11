/* AntiDebug64 - "BlinkTimer 1.2", for the mission "Debugger detected".
   One loud debugger check and seven quiet ones. The quiet ones never complain: each one bends the key the
   serial is computed from, so under a debugger the program computes, and accepts, a different serial.
   Usage: antidebug64.exe NAME SERIAL        SERIAL = XXXXXXXX-XXXXXXXX
   Build with -DTRACE to print what every check saw. */
#include <windows.h>
#include <stdio.h>
#include <string.h>
#include <intrin.h>

typedef unsigned int u32;
typedef unsigned long long u64;
LONG NTAPI NtQueryInformationProcess(HANDLE, int, void *, ULONG, ULONG *);
LONG NTAPI NtSetInformationThread(HANDLE, int, void *, ULONG);

#define NOINLINE __attribute__((noinline))
#define ROL(v, n) (((v) << (n)) | ((v) >> (32 - (n))))
#ifdef TRACE
#define SAW(what, v) printf("  [%s] %llX\n", what, (u64)(v))
#else
#define SAW(what, v) (void)0
#endif

static volatile u32 K = 0xB11C50F7;

/* 1 + 2: two fields Windows fills in differently when a debugger creates the process */
NOINLINE static void check_peb(void)
{
    unsigned char *peb = (unsigned char *)__readgsqword(0x60);
    u32 flag = *(u32 *)(peb + 0xBC);                    /* NtGlobalFlag: 0x70 = the three heap-debugging bits */
    unsigned char *heap = *(unsigned char **)(peb + 0x30);
    u32 force = *(u32 *)(heap + 0x74);                  /* ForceFlags of the process heap: 0 when clean */
    SAW("NtGlobalFlag", flag);
    SAW("heap ForceFlags", force);
    K ^= (flag & 0x70) * 0x01010101u;
    K += force * 0x9E3779B1u;
}

/* 3 + 4 + 5: three questions to the kernel */
NOINLINE static void check_kernel(void)
{
    u64 port = 0;
    HANDLE object = 0;
    u32 flags = 0;
    LONG st;
    NtQueryInformationProcess(GetCurrentProcess(), 7, &port, 8, 0);             /* ProcessDebugPort */
    SAW("debug port", port);
    K ^= ROL((u32)port, 7);
    st = NtQueryInformationProcess(GetCurrentProcess(), 0x1E, &object, 8, 0);  /* ProcessDebugObjectHandle */
    SAW("debug object status", (u32)st);
    K += ((u32)st ^ 0xC0000353u) * 0x2545F491u;                                 /* clean: STATUS_PORT_NOT_SET */
    NtQueryInformationProcess(GetCurrentProcess(), 0x1F, &flags, 4, 0);        /* ProcessDebugFlags */
    SAW("debug flags", flags);
    K ^= (flags ^ 1) * 0x7F4A7C15u;                                             /* clean: 1 */
}

/* 6: the four hardware breakpoint registers of this thread */
NOINLINE static void check_drx(void)
{
    CONTEXT ctx;
    memset(&ctx, 0, sizeof ctx);
    ctx.ContextFlags = CONTEXT_DEBUG_REGISTERS;
    GetThreadContext(GetCurrentThread(), &ctx);
    SAW("Dr0..Dr3", ctx.Dr0 | ctx.Dr1 | ctx.Dr2 | ctx.Dr3);
    K ^= (u32)(ctx.Dr0 ^ ctx.Dr1 ^ ctx.Dr2 ^ ctx.Dr3) * 0x85EBCA6Bu;
}

/* 7: the name hash, with a stopwatch around it */
NOINLINE static u32 hash_name(const char *name)
{
    LARGE_INTEGER t0, t1, freq;
    u32 h = 0x811C9DC5, ms;
    int r;
    QueryPerformanceFrequency(&freq);
    QueryPerformanceCounter(&t0);
    for (; *name; name++)
        for (r = 0; r < 64; r++) {
            h = (h ^ (unsigned char)*name) * 0x01000193u;
            h = ROL(h, 13) + r;
        }
    QueryPerformanceCounter(&t1);
    ms = (u32)((t1.QuadPart - t0.QuadPart) * 1000 / freq.QuadPart);
    SAW("milliseconds in the hash", ms);
    K += (ms / 200) * 0xC2B2AE35u;                      /* more than a fifth of a second: somebody is stepping */
    return h;
}

/* 8: from here on a debugger gets no events from this thread */
NOINLINE static void go_dark(void)
{
    NtSetInformationThread(GetCurrentThread(), 0x11, 0, 0);                     /* ThreadHideFromDebugger */
}

NOINLINE static int check_serial(const char *name, u32 a, u32 b)
{
    u32 h, k, wa, wb;
    check_peb();
    check_kernel();
    h = hash_name(name);
    check_drx();
    go_dark();
    k = K;
    wa = h ^ ROL(k, 9);
    wb = (wa * 0x9E3779B1u) ^ (k + 0x7F4A7C15u);
#ifdef TRACE
    printf("  [key] %08X  [serial] %08X-%08X\n", k, wa, wb);
#endif
    return a == wa && b == wb;
}

int main(int argc, char **argv)
{
    u32 a, b;
    char tail;
    puts("BlinkTimer 1.2 (c) Blinksoft");
    if (IsDebuggerPresent()) {                          /* the loud one */
        puts("A debugger is running. Close it and start BlinkTimer again.");
        return 3;
    }
    if (argc != 3 || !argv[1][0] || strlen(argv[1]) > 32 || strlen(argv[2]) != 17 || sscanf(argv[2], "%8X-%8X%c", &a, &b, &tail) != 2) {
        puts("usage: antidebug64.exe NAME XXXXXXXX-XXXXXXXX");
        return 2;
    }
    if (check_serial(argv[1], a, b)) {
        printf("Registered to %s. Thank you.\n", argv[1]);
        return 0;
    }
    puts("Wrong serial.");
    return 1;
}
