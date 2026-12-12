/* Blinksoft Notes 64 - practice target for the mission "What did they fix?" (patch diffing).
   Built twice: v1.0 (the bug) and v1.1 (-DNOTES_FIXED, the quiet fix). A console program: notes64.exe FILE.bnote
   File: "BN01", then records  [type][length][data...]
     1 title   copied into doc.title (32 bytes). v1.0 trusts the length byte. v1.1 clamps it to 31.
     2 text    printed
     3 seal    a licence seal; the right one sets doc.unlocked. It is checked against a SHA-256: no seal, no way.
     4 page    the locked page: printed only when doc.unlocked is not 0
   doc.unlocked sits right behind doc.title. In v1.0 a title longer than 32 bytes runs into it. */
#include <windows.h>
#include <bcrypt.h>
#include <stdio.h>
#include <string.h>

#ifdef NOTES_FIXED
#define VERSION "1.1"
#else
#define VERSION "1.0"
#endif

struct doc { char title[32]; int unlocked; int records; unsigned sum; };
static struct doc g_doc;

/* "staff door code: 7731-OFFBY1" scrambled with 0x3C + 7*i */
static const volatile unsigned char PAGE_X[] = {
#include "notes64_page.h"
};

__attribute__((noinline)) static unsigned checksum(const unsigned char *p, int n)
{
    unsigned h = 0x811C9DC5;
    for (int i = 0; i < n; i++) h = (h ^ p[i]) * 0x01000193;
    return h;
}

__attribute__((noinline)) static void read_title(struct doc *d, const unsigned char *data, int len)
{
#ifdef NOTES_FIXED
    if (len > 31) len = 31;
#endif
    for (int i = 0; i < len; i++) d->title[i] = (char)data[i];
    d->title[len] = 0;
}

__attribute__((noinline)) static void print_text(const unsigned char *data, int len)
{
    fwrite(data, 1, (size_t)len, stdout);
    fputc('\n', stdout);
}

/* a seal is 16 bytes whose SHA-256 is the constant below. The 16 bytes are not in this program. */
static const unsigned char SEAL_SHA256[32] = { 0x03, 0xCD, 0x55, 0xDF, 0x5C, 0x00, 0xC2, 0xA8, 0xB2, 0xA6, 0x7B, 0xB2, 0x6E, 0xC8, 0x90, 0x9A, 0x9A, 0xF1, 0xFA, 0xEE, 0x57, 0xD1, 0x0C, 0x47, 0x90, 0x73, 0x06, 0xD7, 0xB7, 0xE8, 0x21, 0xE8 };
__attribute__((noinline)) static void read_seal(struct doc *d, const unsigned char *data, int len)
{
    unsigned char h[32];
    if (len != 16) return;
    if (BCryptHash(BCRYPT_SHA256_ALG_HANDLE, NULL, 0, (PUCHAR)data, 16, h, 32) != 0) return;
    if (memcmp(h, SEAL_SHA256, 32) == 0) d->unlocked = 1;
}

__attribute__((noinline)) static void print_page(const struct doc *d)
{
    char out[sizeof PAGE_X + 1];
    if (!d->unlocked) { puts("[locked page: this copy of Notes is not licensed]"); return; }
    for (unsigned i = 0; i < sizeof PAGE_X; i++) out[i] = (char)(PAGE_X[i] ^ (0x3C + 7 * i));
    out[sizeof PAGE_X] = 0;
    puts(out);
}

__attribute__((noinline)) static int parse(struct doc *d, const unsigned char *f, int size)
{
    int at = 4;
    if (size < 4 || memcmp(f, "BN01", 4) != 0) return 0;
    d->sum = checksum(f, 4);
    while (at + 2 <= size) {
        int type = f[at], len = f[at + 1];
        const unsigned char *data = f + at + 2;
        if (at + 2 + len > size) return 0;
        d->records++;
        switch (type) {
        case 1: read_title(d, data, len); printf("== %s ==\n", d->title); break;
        case 2: print_text(data, len); break;
        case 3: read_seal(d, data, len); break;
        case 4: print_page(d); break;
        default: return 0;
        }
        at += 2 + len;
    }
    return 1;
}

int main(int argc, char **argv)
{
    static unsigned char file[4096];
    puts("Blinksoft Notes 64 v" VERSION);
    if (argc < 2) { puts("usage: notes64.exe FILE.bnote"); return 2; }
    FILE *fp = fopen(argv[1], "rb");
    if (!fp) { puts("Cannot open that file."); return 2; }
    int size = (int)fread(file, 1, sizeof file, fp);
    fclose(fp);
    if (!parse(&g_doc, file, size)) { puts("Not a Notes file."); return 1; }
    printf("(%d records)\n", g_doc.records);
    return 0;
}
