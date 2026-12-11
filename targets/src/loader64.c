/* loader64: a generic runtime patcher (lessons 24-25), in the spirit of the loaders that
   dUP and ABEL generated. It reads loader.ini from its own folder:

     [Loader]
     Target=regclean64.exe
     Address1=1400012F6        ; hex, a virtual address in the target
     Expect1=74 0E             ; the bytes that must be there first (= the code is unpacked)
     Patch1=EB 0E              ; what to write
     Address2=...              ; up to 9 patches

   It starts the target, waits until every Expect is in memory, writes the Patch,
   and exits. If the bytes never show up (wrong version?), it says so and patches nothing.

   Instead of AddressN/ExpectN (lesson 26), for code whose address isn't fixed:
     Search1=84 C0 74 ?? B0 01   ; a byte pattern, ?? = any byte
     Offset1=2                   ; where the patch goes, counted from the pattern's start
     Patch1=90 90
   The loader then looks for the pattern in all executable memory of the target, wherever
   it is. It must be found exactly once.

   Optional (lesson 25), for code that runs right after unpacking:
     Hold=140019622           ; an address in the (unencrypted) stub, e.g. its jump to OEP
     HoldBytes=48 FF E1       ; the original bytes there
   The target starts suspended, the loader writes EB FE (jmp $, an endless loop) at Hold,
   lets it run until the stub reaches that loop, patches, puts HoldBytes back, and lets go.

   Optional (lesson 34), like dUP's "MemCheck": wait until the program itself has written something,
   so that the protector is done with its own checks before anything gets patched:
     Wait=140015028            ; an address in the program's data (not in allocated memory!)
     WaitBytes=00 00 00 40 01 00 00 00
   Only then does the loader look for the patches. Not together with Hold. */
#include <windows.h>

typedef struct { ULONG_PTR addr; BYTE expect[32], patch[32], pat[32], mask[32]; int n, npat, off, done; } patch_t;

static int hexbytes_m(const char *s, BYTE *out, BYTE *mask)
{
    int n = 0;
    while (*s && n < 32) {
        while (*s == ' ') s++;
        if (!*s) break;
        if (mask) mask[n] = !(s[0] == '?');
        int v = 0;
        for (int i = 0; i < 2 && *s && *s != ' '; i++, s++)
            v = v * 16 + (*s <= '9' ? *s - '0' : (*s | 32) - 'a' + 10);
        out[n++] = s[-1] == '?' ? 0 : (BYTE)v;
    }
    return n;
}
static int hexbytes(const char *s, BYTE *out) { return hexbytes_m(s, out, NULL); }

/* look for a pattern in all committed executable memory; returns its address if found exactly once */
static ULONG_PTR find_pattern(HANDLE hp, const patch_t *p, int *count)
{
    static BYTE buf[1 << 20];
    ULONG_PTR at = 0, found = 0;
    MEMORY_BASIC_INFORMATION mi;
    *count = 0;
    while (VirtualQueryEx(hp, (void *)at, &mi, sizeof mi) == sizeof mi) {
        at = (ULONG_PTR)mi.BaseAddress + mi.RegionSize;
        if (mi.State != MEM_COMMIT || !(mi.Protect & 0xF0) || (mi.Protect & PAGE_GUARD)) continue;  /* 0xF0 = PAGE_EXECUTE_* */
        for (SIZE_T o = 0; o < mi.RegionSize; o += sizeof buf - 32) {
            SIZE_T want = mi.RegionSize - o < sizeof buf ? mi.RegionSize - o : sizeof buf, got = 0;
            if (!ReadProcessMemory(hp, (BYTE *)mi.BaseAddress + o, buf, want, &got)) break;
            for (SIZE_T i = 0; i + p->npat <= got; i++) {
                int j = 0;
                while (j < p->npat && (!p->mask[j] || buf[i + j] == p->pat[j])) j++;
                if (j == p->npat && (o == 0 || i >= 32 || want < sizeof buf)) {   /* don't count overlaps twice */
                    ULONG_PTR a = (ULONG_PTR)mi.BaseAddress + o + i;
                    if (a != found) { found = a; (*count)++; }
                }
            }
            if (want < sizeof buf) break;
        }
    }
    return *count == 1 ? found : 0;
}

static ULONG_PTR hexnum(const char *s)
{
    ULONG_PTR v = 0;
    if (s[0] == '0' && (s[1] | 32) == 'x') s += 2;
    for (; *s && *s != ' '; s++) v = v * 16 + (*s <= '9' ? *s - '0' : (*s | 32) - 'a' + 10);
    return v;
}

static void fail(const char *msg) { MessageBoxA(NULL, msg, "loader64", MB_ICONERROR); ExitProcess(1); }

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    char ini[MAX_PATH], dir[MAX_PATH], target[MAX_PATH], key[16], val[128];
    GetModuleFileNameA(NULL, ini, MAX_PATH);
    lstrcpyA(dir, ini);
    for (int i = lstrlenA(dir); i > 0 && dir[i - 1] != '\\'; i--) dir[i - 1] = 0;   /* keep only the folder */
    lstrcpyA(ini, dir);
    lstrcatA(ini, "loader.ini");

    GetPrivateProfileStringA("Loader", "Target", "", val, sizeof val, ini);
    if (!val[0]) fail("loader.ini not found, or it has no Target=.");
    lstrcpyA(target, dir);
    lstrcatA(target, val);

    patch_t pt[9];
    int np = 0;
    for (int i = 1; i <= 9; i++) {
        pt[np].npat = 0;
        wsprintfA(key, "Search%d", i);
        if (GetPrivateProfileStringA("Loader", key, "", val, sizeof val, ini)) {
            pt[np].npat = hexbytes_m(val, pt[np].pat, pt[np].mask);
            wsprintfA(key, "Offset%d", i);
            pt[np].off = GetPrivateProfileIntA("Loader", key, 0, ini);
            wsprintfA(key, "Patch%d", i);
            GetPrivateProfileStringA("Loader", key, "", val, sizeof val, ini);
            pt[np].n = hexbytes(val, pt[np].patch);
            if (!pt[np].n || pt[np].off < 0 || pt[np].off + pt[np].n > pt[np].npat)
                fail("The patch must lie inside the Search pattern.");
            pt[np].done = 0;
            np++;
            continue;
        }
        wsprintfA(key, "Address%d", i);
        if (!GetPrivateProfileStringA("Loader", key, "", val, sizeof val, ini)) break;
        pt[np].addr = hexnum(val);
        wsprintfA(key, "Expect%d", i);
        GetPrivateProfileStringA("Loader", key, "", val, sizeof val, ini);
        int ne = hexbytes(val, pt[np].expect);
        wsprintfA(key, "Patch%d", i);
        GetPrivateProfileStringA("Loader", key, "", val, sizeof val, ini);
        pt[np].n = hexbytes(val, pt[np].patch);
        if (!pt[np].n || ne != pt[np].n) fail("Expect and Patch must have the same number of bytes.");
        pt[np].done = 0;
        np++;
    }
    if (!np) fail("No patches in loader.ini.");

    ULONG_PTR hold = 0;
    BYTE holdbytes[32];
    int nhold = 0;
    if (GetPrivateProfileStringA("Loader", "Hold", "", val, sizeof val, ini)) {
        hold = hexnum(val);
        GetPrivateProfileStringA("Loader", "HoldBytes", "", val, sizeof val, ini);
        nhold = hexbytes(val, holdbytes);
        if (nhold < 2) fail("HoldBytes needs at least 2 bytes (room for EB FE).");
    }
    ULONG_PTR wait = 0;
    BYTE waitbytes[32];
    int nwait = 0;
    if (GetPrivateProfileStringA("Loader", "Wait", "", val, sizeof val, ini)) {
        wait = hexnum(val);
        GetPrivateProfileStringA("Loader", "WaitBytes", "", val, sizeof val, ini);
        nwait = hexbytes(val, waitbytes);
        if (!nwait) fail("Wait needs WaitBytes.");
        if (hold) fail("Use Wait or Hold, not both.");
    }

    STARTUPINFOA si = { sizeof si };
    PROCESS_INFORMATION pi;
    if (!CreateProcessA(target, NULL, NULL, NULL, FALSE, hold ? CREATE_SUSPENDED : 0, NULL, dir, &si, &pi))
        fail("Could not start the target.");
    if (hold) {
        static const BYTE loop[2] = { 0xEB, 0xFE };
        BYTE now[32];
        SIZE_T got;
        DWORD old;
        if (!ReadProcessMemory(pi.hProcess, (void *)hold, now, nhold, &got) || memcmp(now, holdbytes, nhold)) {
            TerminateProcess(pi.hProcess, 1);
            fail("HoldBytes are not at the Hold address: wrong version of the target?");
        }
        VirtualProtectEx(pi.hProcess, (void *)hold, 2, PAGE_EXECUTE_READWRITE, &old);
        WriteProcessMemory(pi.hProcess, (void *)hold, loop, 2, &got);
        FlushInstructionCache(pi.hProcess, (void *)hold, 2);
        ResumeThread(pi.hThread);
    }

    /* lesson 34: first wait until the program has written WaitBytes at Wait */
    if (wait) {
        int ok = 0;
        for (DWORD t0 = GetTickCount(); GetTickCount() - t0 < 10000; Sleep(1)) {
            BYTE now[32];
            SIZE_T got;
            if (ReadProcessMemory(pi.hProcess, (void *)wait, now, nwait, &got) && !memcmp(now, waitbytes, nwait)) { ok = 1; break; }
            if (WaitForSingleObject(pi.hProcess, 0) == WAIT_OBJECT_0) break;
        }
        if (!ok) fail("The Wait bytes never appeared (or the program quit first). Nothing was patched.");
    }

    /* the packer needs a moment to unpack: wait until the original bytes appear */
    int left = np, many = 0;
    for (DWORD t0 = GetTickCount(); left && GetTickCount() - t0 < 5000; ) {   /* give up after 5 s */
        for (int i = 0; i < np; i++) {
            if (pt[i].done) continue;
            BYTE now[32];
            SIZE_T got;
            if (pt[i].npat) {                       /* search mode: where is it this time? */
                int count;
                pt[i].addr = find_pattern(pi.hProcess, &pt[i], &count);
                if (count > 1) many = 1;
                if (!pt[i].addr) continue;
                pt[i].addr += pt[i].off;
                for (int j = 0; j < pt[i].n; j++) pt[i].expect[j] = pt[i].pat[pt[i].off + j];   /* (masked bytes: read below) */
                if (!ReadProcessMemory(pi.hProcess, (void *)pt[i].addr, pt[i].expect, pt[i].n, &got)) continue;
            }
            if (!ReadProcessMemory(pi.hProcess, (void *)pt[i].addr, now, pt[i].n, &got)) continue;
            int same = 1;
            for (int j = 0; j < pt[i].n; j++) if (now[j] != pt[i].expect[j]) same = 0;
            if (!same) continue;
            DWORD old;
            VirtualProtectEx(pi.hProcess, (void *)pt[i].addr, pt[i].n, PAGE_EXECUTE_READWRITE, &old);
            WriteProcessMemory(pi.hProcess, (void *)pt[i].addr, pt[i].patch, pt[i].n, &got);
            VirtualProtectEx(pi.hProcess, (void *)pt[i].addr, pt[i].n, old, &old);
            FlushInstructionCache(pi.hProcess, (void *)pt[i].addr, pt[i].n);
            pt[i].done = 1;
            left--;
        }
        if (left) Sleep(10);
    }
    if (hold) {                                       /* let the stub go on: put its own bytes back */
        CONTEXT c;
        c.ContextFlags = CONTEXT_CONTROL;
        for (int t = 0; t < 500; t++) {                /* wait until it really sits in the loop */
            SuspendThread(pi.hThread);
            GetThreadContext(pi.hThread, &c);
            if (c.Rip == hold) break;
            ResumeThread(pi.hThread);
            Sleep(10);
        }
        SIZE_T got;
        WriteProcessMemory(pi.hProcess, (void *)hold, holdbytes, nhold, &got);
        FlushInstructionCache(pi.hProcess, (void *)hold, nhold);
        ResumeThread(pi.hThread);
    }
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    if (left && many) fail("A Search pattern was found more than once. Make it longer. Nothing was patched.");
    if (left) fail("The expected bytes never appeared: wrong version of the target? Nothing was patched.");
    return 0;
}
