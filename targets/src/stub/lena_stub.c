/* lena_stub.c - the unpacking stub of lena_pack.py's "protector" mode (lessons 21-25; stub2: 27; stub3: 34; stub5: 38).
   Compiled on its own, position independent, everything (code, strings, config) in .text, so
   lena_pack.py can copy that section into the packed program as-is and fill in CFG.
   It finds kernel32 by itself (PEB loader list + export table), so the packed file needs no imports. */
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32; typedef unsigned long long u64;
#define TEXT __attribute__((section(".text")))
enum { F_ANTIDEBUG = 1, F_IMPORTS = 2, F_REDIRECT = 4, F_STEAL = 8, F_TABLE = 16 };

typedef struct {
    char magic[8];          /* "LENACFG!" */
    u32 oep;                /* RVA of the original entry point */
    u32 flags;
    u32 enc_start, enc_size;/* RVA + size of the encrypted code */
    u8 key, step, pad[2];
    u32 steal_rva;          /* where the stolen bytes (+ jmp back) are kept */
    u32 ntls;               /* TLS callbacks the stub must call itself */
    u64 tls[4];
    u8 imports[3072];       /* dll\0 { u32 iat_rva, name\0 }* u32 0 ... \0 */
#ifdef LENA_TABLE
    u32 iat_start, iat_size;/* the whole IAT, for the API table (stub2.exe only) */
#endif
#ifdef LENA_CRC
    u32 crc;                /* CRC32 of the decrypted code (stub3.exe only, lesson 34) */
    u32 busy_ms;            /* how long the stub "works" before it checks */
#endif
#ifdef LENA_HIDE
    u32 tls_array;          /* RVA of the TLS callback array: the stub puts the callbacks back (stub5.exe only, lesson 38) */
#endif
} cfg_t;

TEXT const volatile cfg_t CFG = { {'L','E','N','A','C','F','G','!'} };
TEXT static const char s_k32[] = "KERNEL32.DLL";
TEXT static const char s_lla[] = "LoadLibraryA";
TEXT static const char s_gpa[] = "GetProcAddress";
TEXT static const char s_va[] = "VirtualAlloc";
TEXT static const char s_exit[] = "ExitProcess";
TEXT static const char s_u32[] = "user32.dll";
TEXT static const char s_mb[] = "MessageBoxA";
TEXT static const char s_dbg[] = "Debugger detected!\nThis program is protected by lena_pack.";
TEXT static const char s_title[] = "lena_pack";
#ifdef LENA_CRC
TEXT static const char s_sleep[] = "Sleep";
TEXT static const char s_crcbad[] = "Protection error: the program's code has been changed.\nPlease reinstall it.";
#endif
#ifdef LENA_HIDE
TEXT static const char s_nt[] = "ntdll.dll";
TEXT static const char s_nsit[] = "NtSetInformationThread";
typedef long (*NSIT)(void *, u32, void *, u32);
#endif

typedef void *(*LLA)(const char *);
typedef void *(*GPA)(void *, const char *);
typedef void *(*VA)(void *, u64, u32, u32);
typedef void (*EP)(u32);
typedef int (*MB)(void *, const char *, const char *, u32);
typedef void (*TLSCB)(void *, u32, void *);
typedef void (*ENTRY)(void);
typedef void (*SLEEP)(u32);

static int same_a(const char *a, const char *b) { while (*a && *a == *b) a++, b++; return *a == *b; }

static void *find_kernel32(u8 *peb)
{
    u8 *ldr = *(u8 **)(peb + 0x18);
    u8 *head = ldr + 0x20, *e = *(u8 **)head;        /* InMemoryOrderModuleList */
    for (; e != head; e = *(u8 **)e) {
        u16 len = *(u16 *)(e + 0x48);                 /* BaseDllName (from the InMemoryOrder links) */
        u16 *name = *(u16 **)(e + 0x50);
        if (len != 24) continue;
        int ok = 1;
        for (int i = 0; i < 12; i++) {
            u16 c = name[i]; if (c >= 'a' && c <= 'z') c -= 32;
            if (c != (u8)s_k32[i]) { ok = 0; break; }
        }
        if (ok) return *(void **)(e + 0x20);          /* DllBase */
    }
    return 0;
}

static void *find_export(u8 *mod, const char *want)
{
    u8 *nt = mod + *(u32 *)(mod + 0x3C);
    u8 *ex = mod + *(u32 *)(nt + 0x88);
    u32 n = *(u32 *)(ex + 0x18);
    u32 *names = (u32 *)(mod + *(u32 *)(ex + 0x20));
    u16 *ords = (u16 *)(mod + *(u32 *)(ex + 0x24));
    u32 *funcs = (u32 *)(mod + *(u32 *)(ex + 0x1C));
    for (u32 i = 0; i < n; i++)
        if (same_a((const char *)(mod + names[i]), want)) return mod + funcs[ords[i]];
    return 0;
}

/* an API redirected to this little piece of code: junk + mov rax, api / jmp rax */
static u8 *make_redirect(u8 *p, u64 api)
{
    p[0] = 0x53; p[1] = 0x5B;                         /* push rbx / pop rbx   (does nothing) */
    p[2] = 0x48; p[3] = 0x87; p[4] = 0xC0;            /* xchg rax, rax        (does nothing) */
    p[5] = 0x48; p[6] = 0xB8;                         /* mov rax, imm64 */
    for (int i = 0; i < 8; i++) p[7 + i] = (u8)(api >> (8 * i));
    p[15] = 0xFF; p[16] = 0xE0;                       /* jmp rax */
    return p + 32;
}

#ifdef LENA_TABLE
/* stc / xchg rax,rax (junk) / mov rax, [table slot] / jmp rax */
static u8 *make_divert(u8 *p, u64 tslot)
{
    p[0] = 0xF9; p[1] = 0x48; p[2] = 0x87; p[3] = 0xC0;
    p[4] = 0x48; p[5] = 0xA1;
    for (int i = 0; i < 8; i++) p[6 + i] = (u8)(tslot >> (8 * i));
    p[14] = 0xFF; p[15] = 0xE0;
    return p + 16;
}
#endif

#ifdef LENA_CRC
u32 check_code(const u8 *p, u32 n, u32 expected);      /* below stub_entry: stub_entry must come first */
#endif

void stub_entry(void)
{
    u8 *peb;
    __asm__ volatile("movq %%gs:0x60, %0" : "=r"(peb));
    u8 *base = *(u8 **)(peb + 0x10);                  /* PEB.ImageBaseAddress */
    u8 *k32 = find_kernel32(peb);
    LLA LoadLibraryA = (LLA)find_export(k32, s_lla);
    GPA GetProcAddress = (GPA)find_export(k32, s_gpa);
    VA VirtualAlloc = (VA)find_export(k32, s_va);
#ifdef LENA_HIDE
    /* (lesson 38) hide this thread from the debugger: ThreadHideFromDebugger = 0x11 */
    ((NSIT)GetProcAddress(LoadLibraryA(s_nt), s_nsit))((void *)-2, 0x11, 0, 0);
#endif

    if ((CFG.flags & F_ANTIDEBUG) && peb[2]) {        /* PEB.BeingDebugged */
        MB mb = (MB)GetProcAddress(LoadLibraryA(s_u32), s_mb);
        mb(0, s_dbg, s_title, 0x10);
        ((EP)find_export(k32, s_exit))(1);
    }

    /* 1. decrypt the program's code */
    u8 k = CFG.key;
    for (u32 i = 0; i < CFG.enc_size; i++) { base[CFG.enc_start + i] ^= k; k += CFG.step; }

    /* 2. build the import address table ourselves */
    if (CFG.flags & F_IMPORTS) {
        u8 *red = 0;
        if (CFG.flags & F_REDIRECT) red = (u8 *)VirtualAlloc(0, 0x2000, 0x3000, 0x40);
#ifdef LENA_TABLE
        u64 *tbl = 0;
        if (CFG.flags & F_TABLE) {                    /* lesson 27: a copy of the IAT, elsewhere */
            tbl = (u64 *)VirtualAlloc(0, CFG.iat_size, 0x3000, 0x04);
            red = (u8 *)VirtualAlloc(0, 0x4000, 0x3000, 0x40);
        }
#endif
        const u8 *p = (const u8 *)CFG.imports;
        __asm__("" : "+r"(p));                       /* the packer fills CFG in later: don't let the compiler assume it's zero */
        u32 n = 0;
        while (*p) {
            void *dll = LoadLibraryA((const char *)p);
            while (*p) p++;
            p++;
            for (;;) {
                u32 iat = p[0] | p[1] << 8 | p[2] << 16 | (u32)p[3] << 24;
                p += 4;
                if (!iat) break;
                u64 api = (u64)GetProcAddress(dll, (const char *)p);
                while (*p) p++;
                p++;
                u64 *slot = (u64 *)(base + iat);
#ifdef LENA_TABLE
                if (CFG.flags & F_TABLE) {            /* the API goes in the table, the IAT gets diversion code */
                    u64 *t = &tbl[(iat - CFG.iat_start) / 8];
                    *t = api;
                    *slot = (u64)red;
                    red = make_divert(red, (u64)t);
                    continue;
                }
#endif
                *slot = api;                          /* the right address first... */
                if ((CFG.flags & F_REDIRECT) && (n++ & 1)) {   /* ...then every other API is redirected */
                    *slot = (u64)red;
                    red = make_redirect(red, api);
                }
            }
        }
    }

#ifdef LENA_CRC
    /* 2b. (lesson 34) the protector has other work to do (here it only waits), then checks the code */
    ((SLEEP)find_export(k32, s_sleep))(CFG.busy_ms);
    if (check_code(base + CFG.enc_start, CFG.enc_size, CFG.crc) != CFG.crc) {
        MB mb = (MB)GetProcAddress(LoadLibraryA(s_u32), s_mb);
        mb(0, s_crcbad, s_title, 0x10);
        ((EP)find_export(k32, s_exit))(1);
    }
#endif

    /* 3. the TLS callbacks the packer took away */
    for (u32 i = 0; i < CFG.ntls; i++) ((TLSCB)CFG.tls[i])(base, 1, 0);
#ifdef LENA_HIDE
    /* (lesson 38) ...and back in the TLS directory, for the threads that come later */
    for (u32 i = 0; i < CFG.ntls; i++) ((u64 *)(base + CFG.tls_array))[i] = CFG.tls[i];
#endif

    /* 4. off to the program: to the stolen bytes, or straight to the OEP */
    ENTRY go = (ENTRY)(base + ((CFG.flags & F_STEAL) ? CFG.steal_rva : CFG.oep));
    __attribute__((musttail)) return go();
}

#ifdef LENA_CRC
/* lesson 34: the protector's own integrity check. Returns the CRC32 of the code; the right value
   comes in as the third argument (R8), only so the caller can compare: a well-known weak spot. */
__attribute__((noinline)) u32 check_code(const u8 *p, u32 n, u32 expected)
{
    u32 c = 0xFFFFFFFF;
    __asm__ volatile("" : : "r"(expected));            /* (it really arrives in R8) */
    for (u32 i = 0; i < n; i++) {
        c ^= p[i];
        for (int j = 0; j < 8; j++) c = (c >> 1) ^ (0xEDB88320 & -(c & 1));
    }
    return ~c;
}
#endif
