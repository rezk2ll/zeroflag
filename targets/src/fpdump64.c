/* fpdump64 - the crew's tool for the mission "Denuvo-style: bound to the machine".
   Prints the things BlinkNote Pro 5.0 reads from a machine. Runs offline, sends nothing anywhere.
   Usage: fpdump64.exe [handle] */
#include <windows.h>
#include <stdio.h>
#include <string.h>

typedef unsigned int u32;
#define CPUID(leaf, a, b, c, d) __asm__ volatile("cpuid" : "=a"(a), "=b"(b), "=c"(c), "=d"(d) : "a"(leaf), "c"(0))

int main(int argc, char **argv)
{
    u32 a, b, c, d, v[4] = {0};
    DWORD serial = 0, n;
    char name[64] = {0};
    const unsigned char *peb = (const unsigned char *)__readgsqword(0x60);
    CPUID(0, a, b, c, d);
    v[0] = b; v[1] = d; v[2] = c;
    CPUID(1, a, b, c, d);
    GetVolumeInformationA("C:\\", NULL, 0, &serial, NULL, NULL, NULL, 0);
    n = sizeof name;
    GetComputerNameA(name, &n);
    u32 build = *(volatile u32 *)0x7FFE0260;
    printf("fpdump 1.0 / OFFBY1\n");
    printf("box of: %s\n\n", argc > 1 ? argv[1] : "you");
    printf("cpu vendor      %.12s\n", (const char *)v);
    printf("cpu signature   %08X        (cpuid leaf 1, EAX)\n", a);
    printf("volume serial   %08X        (drive C:)\n", (u32)serial);
    printf("computer name   %s\n", name);
    printf("windows build   %u           (hex %X)\n", build, build);
    printf("windows version %u.%u\n", *(volatile u32 *)0x7FFE026C, *(volatile u32 *)0x7FFE0270);
    printf("processors      %u\n", *(const u32 *)(peb + 0xB8));
    printf("peb build       %u\n", (u32) * (const unsigned short *)(peb + 0x120));
    return 0;
}
