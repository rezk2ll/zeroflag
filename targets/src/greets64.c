/* Greets 64 - the target of the mission "Write the protector". The crew's own tool, and it ships naked:
   the member code sits in the code section as a 64-bit constant and anybody can read the greets with a hex editor.
   Usage: greets64.exe CODE */
#include <stdio.h>
#include <string.h>

__attribute__((noinline)) static int member(const char *code)
{
    unsigned long long v;
    if (strlen(code) != 8) return 0;
    memcpy(&v, code, 8);
    return v == 0x4B2D315942464630ULL;      /* the eight characters 0FFBY1-K */
}

int main(int argc, char **argv)
{
    puts("Greets 64 - OFFBY1 internal");
    if (argc != 2) { puts("usage: greets64.exe CODE"); return 2; }
    if (!member(argv[1])) { puts("members only."); return 1; }
    puts("greets fly out to: kestrel, mov_eax, patchwork, and everyone who still reads the nfo.");
    return 0;
}
