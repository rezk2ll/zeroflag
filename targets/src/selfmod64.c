/* Selfmod64 - "BlinkSafe 1.0", the target of the mission "Code that changes itself".
   Usage: selfmod64.exe NAME XXXXXXXX-XXXXXXXX

   Three things, all prepared by seal_selfmod64.py after the build:
   - the serial check (section .blink) is encrypted in the file. It is decrypted right before the call
     and encrypted again right after.
   - the key for that is a checksum of the code that does the decrypting (section .stub). A software
     breakpoint anywhere in .stub changes a byte, the key, and with it every decrypted byte.
   - inside the check, one instruction is a decoy: "mov eax, 11111111". The check overwrites its operand with
     the real constant, runs it, and writes the decoy back. */
#include <stdio.h>
#include <string.h>

extern unsigned char __ImageBase[];

/* filled in by seal_selfmod64.py: where the two sections are */
static volatile struct { char tag[8]; unsigned stub_rva, stub_len, blink_rva, blink_len; } lay = { "SMCLAY01", 0, 0, 0, 0 };

#define BLINK __attribute__((section(".blink"), noinline))
#define STUB __attribute__((section(".stub"), noinline))
#define ROL(x, s) (((x) << ((s) & 31)) | ((x) >> ((32 - ((s) & 31)) & 31)))

/* B8 11 11 11 11 C3. The four bytes after B8 are rewritten at run time. */
__attribute__((naked, section(".blink"))) unsigned key_stub(void)
{
    __asm__("movl $0x11111111, %eax\n ret");
}

BLINK int check_serial(const char *name, unsigned a, unsigned b)
{
    volatile unsigned *operand = (volatile unsigned *)((unsigned char *)key_stub + 1);
    unsigned h = 0x5AFEC0DE, n = 0, k;
    for (; name[n]; n++) {
        h ^= (unsigned char)name[n];
        h = ROL(h, 5);
        h *= 0x9E3779B1;
    }
    if (n < 3) return 0;
    *operand = ROL(0xC0DEF00Du, n);      /* the real constant goes into the instruction */
    k = key_stub();
    *operand = 0x11111111;               /* and the decoy comes back */
    return a == (h ^ k) && b == ROL(h, 13) + k;
}

STUB static unsigned selfsum(const unsigned char *p, unsigned n)
{
    unsigned s = 0x5E1F0D00, i;
    for (i = 0; i < n; i++) s = ROL(s, 3) + p[i];
    return s;
}

STUB static void crypt(unsigned char *p, unsigned n, unsigned key)
{
    unsigned i;
    for (i = 0; i < n; i++) p[i] ^= (unsigned char)((key >> (8 * (i & 3))) + i * 0x3D);
}

STUB int run_locked(const char *name, unsigned a, unsigned b)
{
    unsigned char *code = __ImageBase + lay.blink_rva;
    unsigned key = selfsum(__ImageBase + lay.stub_rva, lay.stub_len);
    int r;
    crypt(code, lay.blink_len, key);
    r = check_serial(name, a, b);
    crypt(code, lay.blink_len, key);
    return r;
}

int main(int argc, char **argv)
{
    unsigned a, b;
    char tail;
    puts("BlinkSafe 1.0 (c) Blinksoft");
    if (argc != 3 || !argv[1][0] || strlen(argv[1]) > 31 || strlen(argv[2]) != 17 || sscanf(argv[2], "%8X-%8X%c", &a, &b, &tail) != 2) {
        puts("usage: selfmod64.exe NAME XXXXXXXX-XXXXXXXX");
        return 2;
    }
    if (run_locked(argv[1], a, b)) {
        printf("Registered to %s. Thank you.\n", argv[1]);
        return 0;
    }
    puts("Wrong serial.");
    return 1;
}
