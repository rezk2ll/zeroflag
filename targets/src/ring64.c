/* Ring64 - "BlinkArena 1.0", the user-mode half of the mission "Ring 0 is watching".
   It registers itself with the BlinkShield driver and hands name and serial to it. The check is in the driver.
   Usage: ring64.exe NAME SERIAL [wait]      SERIAL = XXXXXXXX-XXXXXXXX
          "wait" keeps the program open until a line arrives on its input, so that other tools can be pointed at it. */
#include <windows.h>
#include <stdio.h>
#include <string.h>

typedef struct { char name[32]; unsigned a, b; } CHECK_IN;
typedef struct { unsigned stripped, debugged; } STATUS_OUT;

int main(int argc, char **argv)
{
    CHECK_IN in;
    STATUS_OUT status;
    unsigned verdict = 0;
    DWORD got;
    char tail;
    HANDLE dev;
    puts("BlinkArena 1.0 (c) Blinksoft");
    memset(&in, 0, sizeof in);
    if (argc < 3 || !argv[1][0] || strlen(argv[1]) > 31 || strlen(argv[2]) != 17 || sscanf(argv[2], "%8X-%8X%c", &in.a, &in.b, &tail) != 2) {
        puts("usage: ring64.exe NAME XXXXXXXX-XXXXXXXX");
        return 2;
    }
    strcpy(in.name, argv[1]);
    dev = CreateFileA("\\\\.\\BlinkShield", GENERIC_READ | GENERIC_WRITE, 0, NULL, OPEN_EXISTING, 0, NULL);
    if (dev == INVALID_HANDLE_VALUE) {
        puts("BlinkShield is not running. BlinkArena cannot start without it.");
        return 3;
    }
    if (!DeviceIoControl(dev, 0x222000, NULL, 0, NULL, 0, &got, NULL)) {
        puts("BlinkShield refused this process.");
        return 3;
    }
    printf("Protected by BlinkShield, process %lu.\n", GetCurrentProcessId());
    fflush(stdout);
    if (argc > 3) getchar();
    if (!DeviceIoControl(dev, 0x222004, &in, sizeof in, &verdict, sizeof verdict, &got, NULL) || got != 4) {
        puts("BlinkShield did not answer.");
        return 3;
    }
    if (DeviceIoControl(dev, 0x222008, NULL, 0, &status, sizeof status, &got, NULL))
        printf("Shield report: %u handles weakened, debugger %s. (IsDebuggerPresent says %s.)\n", status.stripped, status.debugged ? "seen" : "not seen", IsDebuggerPresent() ? "yes" : "no");
    if (verdict == 0x600DC0DE) {
        printf("Registered to %s. Thank you.\n", argv[1]);
        return 0;
    }
    puts("Wrong serial.");
    return 1;
}
