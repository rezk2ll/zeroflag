/* Courier 64 - practice target for the mission "Go back in time" (WinDbg Time Travel Debugging).
   A console program without arguments. Every run:
     make_key()   16 fresh bytes on the heap, from the clock, the tick count and the process id
     unpack()     the note, unscrambled onto the heap
     seal()       the note XORed in place with a stream that comes out of the key
     then the sealed note is printed as hex, the key is wiped and freed
   No two runs print the same thing, and when the output is on the screen the key is already gone.
   The mission records one run and walks back from the printed line to the key. */
#include <windows.h>
#include <stdio.h>
#include <string.h>

#define NOTE_LEN 46
/* "drop: locker 44, north station. burn this note" scrambled with 0xA7 + 11*i */
static const volatile unsigned char NOTE_X[NOTE_LEN] = {
#include "courier64_note.h"
};

static unsigned long long rol64(unsigned long long v, int n) { return (v << n) | (v >> (64 - n)); }

__attribute__((noinline)) unsigned char *make_key(void)
{
    LARGE_INTEGER t; QueryPerformanceCounter(&t);
    unsigned long long s = (unsigned long long)t.QuadPart ^ ((unsigned long long)GetCurrentProcessId() << 32) ^ GetTickCount64() * 0x9E3779B97F4A7C15ull;
    unsigned char *key = HeapAlloc(GetProcessHeap(), 0, 16);
    for (int i = 0; i < 16; i++) {
        s ^= s << 13; s ^= s >> 7; s ^= s << 17;
        key[i] = (unsigned char)(s >> 32);
    }
    return key;
}

__attribute__((noinline)) unsigned char *unpack(void)
{
    unsigned char *note = HeapAlloc(GetProcessHeap(), 0, NOTE_LEN + 1);
    for (int i = 0; i < NOTE_LEN; i++) note[i] = (unsigned char)(NOTE_X[i] ^ (0xA7 + 11 * i));
    note[NOTE_LEN] = 0;
    return note;
}

/* note[i] ^= stream byte i; the stream: two 64-bit halves of the key, stirred once per byte */
__attribute__((noinline)) void seal(unsigned char *note, int len, const unsigned char *key)
{
    unsigned long long a, b;
    memcpy(&a, key, 8); memcpy(&b, key + 8, 8);
    for (int i = 0; i < len; i++) {
        a = rol64(a, 9) + b;
        b = rol64(b, 23) ^ a;
        note[i] ^= (unsigned char)(a >> 24);
    }
}

__attribute__((noinline)) void wipe(volatile unsigned char *p, int n) { while (n--) *p++ = 0; }

int main(void)
{
    char hex[NOTE_LEN * 2 + 1];
    puts("Courier 64 - Blinksoft");
    unsigned char *key = make_key();
    unsigned char *note = unpack();
    seal(note, NOTE_LEN, key);
    for (int i = 0; i < NOTE_LEN; i++) sprintf(hex + 2 * i, "%02x", note[i]);
    puts(hex);
    wipe(key, 16); HeapFree(GetProcessHeap(), 0, key);
    wipe(note, NOTE_LEN); HeapFree(GetProcessHeap(), 0, note);
    puts("Sealed. Key destroyed.");
    return 0;
}
