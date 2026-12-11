/* poly_stub.c - the C part of lena_poly.py's stub (lesson 35).
   lena_poly.py wraps it in machine code of its own: a polymorphic decryption loop at the entry point
   that decrypts everything else, a second loop that decrypts the "jump to the OEP", two loops that
   wipe the stub, and an exception handler that takes the program to its OEP.
   This part: decrypts the program's code, fills the IAT, checks the CRC32 of the file on disk,
   calls the TLS callbacks and looks up AddVectoredExceptionHandler for the code that jumps to the OEP.
   Then it returns.
   Like lena_stub.c: position independent, everything (code, strings, config) in .text. */
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32; typedef unsigned long long u64;
#define TEXT __attribute__((section(".text")))

typedef struct {
    char magic[8];          /* "LENAPLY!" */
    u32 oep;                /* RVA of the original entry point */
    u32 enc_start, enc_size;/* RVA + size of the program's encrypted code */
    u8 key, step, pad[2];
    u32 ntls;               /* TLS callbacks the stub must call itself */
    u32 reserved;
    u64 aveh;               /* filled in here: AddVectoredExceptionHandler, for the jump to the OEP */
    u64 tls[4];
    u8 imports[3072];       /* dll\0 { u32 iat_rva, name\0 }* u32 0 ... \0 */
} cfg_t;

TEXT const volatile cfg_t CFG = { {'L','E','N','A','P','L','Y','!'} };
TEXT static const char s_k32[] = "KERNEL32.DLL";
TEXT static const char s_lla[] = "LoadLibraryA";
TEXT static const char s_gpa[] = "GetProcAddress";
TEXT static const char s_va[] = "VirtualAlloc";
TEXT static const char s_exit[] = "ExitProcess";
TEXT static const char s_gmfn[] = "GetModuleFileNameA";
TEXT static const char s_cfa[] = "CreateFileA";
TEXT static const char s_gfs[] = "GetFileSize";
TEXT static const char s_rf[] = "ReadFile";
TEXT static const char s_ch[] = "CloseHandle";
TEXT static const char s_aveh[] = "AddVectoredExceptionHandler";
TEXT static const char s_u32[] = "user32.dll";
TEXT static const char s_mb[] = "MessageBoxA";
TEXT static const char s_title[] = "lena_poly";
TEXT static const char s_crcbad[] = "Protection error: this file has been changed or damaged.\nPlease reinstall the program.";

typedef void *(*LLA)(const char *);
typedef void *(*GPA)(void *, const char *);
typedef void *(*VA)(void *, u64, u32, u32);
typedef void (*EP)(u32);
typedef int (*MB)(void *, const char *, const char *, u32);
typedef void (*TLSCB)(void *, u32, void *);
typedef u32 (*GMFN)(void *, char *, u32);
typedef void *(*CFA)(const char *, u32, u32, void *, u32, u32, void *);
typedef u32 (*GFS)(void *, u32 *);
typedef int (*RF)(void *, void *, u32, u32 *, void *);
typedef int (*CH)(void *);

static int same_a(const char *a, const char *b) { while (*a && *a == *b) a++, b++; return *a == *b; }

static void *find_kernel32(u8 *peb)
{
    u8 *ldr = *(u8 **)(peb + 0x18);
    u8 *head = ldr + 0x20, *e = *(u8 **)head;        /* InMemoryOrderModuleList */
    for (; e != head; e = *(u8 **)e) {
        u16 len = *(u16 *)(e + 0x48);
        u16 *name = *(u16 **)(e + 0x50);
        if (len != 24) continue;
        int ok = 1;
        for (int i = 0; i < 12; i++) {
            u16 c = name[i]; if (c >= 'a' && c <= 'z') c -= 32;
            if (c != (u8)s_k32[i]) { ok = 0; break; }
        }
        if (ok) return *(void **)(e + 0x20);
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

static u32 crc32(const u8 *p, u32 n)
{
    u32 c = 0xFFFFFFFF;
    for (u32 i = 0; i < n; i++) {
        c ^= p[i];
        for (int j = 0; j < 8; j++) c = (c >> 1) ^ (0xEDB88320 & -(c & 1));
    }
    return ~c;
}

void stub_main(void)
{
    u8 *peb;
    __asm__ volatile("movq %%gs:0x60, %0" : "=r"(peb));
    u8 *base = *(u8 **)(peb + 0x10);                  /* PEB.ImageBaseAddress */
    u8 *k32 = find_kernel32(peb);
    LLA LoadLibraryA = (LLA)find_export(k32, s_lla);
    GPA GetProcAddress = (GPA)find_export(k32, s_gpa);
    VA VirtualAlloc = (VA)find_export(k32, s_va);

    /* 1. decrypt the program's code */
    u8 k = CFG.key;
    for (u32 i = 0; i < CFG.enc_size; i++) { base[CFG.enc_start + i] ^= k; k += CFG.step; }

    /* 2. build the import address table */
    const u8 *p = (const u8 *)CFG.imports;
    __asm__("" : "+r"(p));
    while (*p) {
        void *dll = LoadLibraryA((const char *)p);
        while (*p) p++;
        p++;
        for (;;) {
            u32 iat = p[0] | p[1] << 8 | p[2] << 16 | (u32)p[3] << 24;
            p += 4;
            if (!iat) break;
            *(u64 *)(base + iat) = (u64)GetProcAddress(dll, (const char *)p);
            while (*p) p++;
            p++;
        }
    }

    /* 3. the CRC32 of the file on disk: its last four bytes hold the right value */
    char path[264];
    u32 size = 0, got = 0;
    u8 *buf = 0;
    ((GMFN)GetProcAddress(k32, s_gmfn))(0, path, 260);
    void *h = ((CFA)GetProcAddress(k32, s_cfa))(path, 0x80000000, 1, 0, 3, 0, 0);
    if (h != (void *)-1) {
        size = ((GFS)GetProcAddress(k32, s_gfs))(h, 0);
        buf = (u8 *)VirtualAlloc(0, size + 16, 0x3000, 0x04);
        ((RF)GetProcAddress(k32, s_rf))(h, buf, size, &got, 0);
        ((CH)GetProcAddress(k32, s_ch))(h);
    }
    if (!buf || got != size || size < 8 || crc32(buf, size - 4) != *(u32 *)(buf + size - 4)) {
        MB mb = (MB)GetProcAddress(LoadLibraryA(s_u32), s_mb);
        mb(0, s_crcbad, s_title, 0x10);
        ((EP)find_export(k32, s_exit))(1);
    }

    /* 4. the TLS callbacks the protector took away */
    for (u32 i = 0; i < CFG.ntls; i++) ((TLSCB)CFG.tls[i])(base, 1, 0);

    /* 5. for the code that jumps to the OEP: it installs the exception handler that takes us there */
    *(volatile u64 *)&CFG.aveh = (u64)GetProcAddress(k32, s_aveh);
}
