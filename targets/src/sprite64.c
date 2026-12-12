/* Sprite 64 - the target of the mission "Find the bug". A viewer for Blinksoft's .bspr sprites, with two bugs:
   one that only crashes it, and one that hands the caller of the file the next function to run.
   Usage: sprite64.exe FILE.bspr
   File: "BSPR", width (2 bytes), height (2 bytes), mode (1), colours (1), that many palette characters, the pixels. */
#include <stdio.h>
#include <string.h>

struct Sprite {
    unsigned short w, h;
    unsigned char colours;
    char palette[16];
    unsigned char pixels[1024];
    void (*draw)(const struct Sprite *);
};
struct Sprite g;

static void draw_ascii(const struct Sprite *s)
{
    for (unsigned y = 0; y < s->h; y++) {
        for (unsigned x = 0; x < s->w; x++) putchar(s->palette[s->pixels[y * s->w + x] % s->colours]);
        putchar('\n');
    }
}

static void draw_blocks(const struct Sprite *s)
{
    for (unsigned y = 0; y < s->h; y++) {
        for (unsigned x = 0; x < s->w; x++) putchar(s->pixels[y * s->w + x] ? '#' : '.');
        putchar('\n');
    }
}

/* the artists' overlay. Release builds cannot select it: mode 2 is turned into mode 0 in load() */
static void draw_debug(const struct Sprite *s)
{
    static const unsigned char enc[] = {0x18,0x09,0x0a,0x08,0x77,0x0e,0x11,0x14,0x77,0x6e,0x6e,0x6d,0x6b,0x77,0x15,0x1c,0x1c,0x18,0x03,0x6b};
    char token[sizeof enc + 1];
    for (unsigned i = 0; i < sizeof enc; i++) token[i] = (char)(enc[i] ^ 0x5A);
    token[sizeof enc] = 0;
    printf("[dev overlay] %ux%u, asset server token: %s\n", s->w, s->h, token);
}

static void (*const modes[3])(const struct Sprite *) = {draw_ascii, draw_blocks, draw_debug};

__attribute__((noinline)) static int load(FILE *f)
{
    unsigned char hdr[10];
    unsigned short size;
    if (fread(hdr, 1, sizeof hdr, f) != sizeof hdr || memcmp(hdr, "BSPR", 4)) return 1;
    g.w = (unsigned short)(hdr[4] | hdr[5] << 8);
    g.h = (unsigned short)(hdr[6] | hdr[7] << 8);
    g.colours = hdr[9];
    if (g.colours > sizeof g.palette) return 2;
    if (fread(g.palette, 1, g.colours, f) != g.colours) return 3;
    size = (unsigned short)(g.w * g.h);
    if (size > sizeof g.pixels) return 4;
    g.draw = modes[hdr[8] > 1 ? 0 : hdr[8]];
    fread(g.pixels, 1, (size_t)g.w * g.h, f);
    return 0;
}

int main(int argc, char **argv)
{
    static const char *const errors[] = {"", "Not a sprite file.", "Too many colours.", "The file ends too early.", "Sprite too large."};
    FILE *f;
    int r;
    puts("Sprite 64 - Blinksoft asset viewer");
    if (argc != 2) { puts("usage: sprite64.exe FILE.bspr"); return 2; }
    if (!(f = fopen(argv[1], "rb"))) { puts("Cannot open the file."); return 2; }
    r = load(f);
    fclose(f);
    if (r) { puts(errors[r]); return 1; }
    printf("%ux%u, %u colours\n", g.w, g.h, g.colours);
    g.draw(&g);
    return 0;
}
