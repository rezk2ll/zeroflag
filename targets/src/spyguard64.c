/* Practice target for lesson 33: a 14-day trial, Delphi-style (see lessons 31-32), not packed.
   - The days left are computed with the FPU: fld used, fld 14.0, fsubrp st(1),st (DE E1), then a Delphi-like
     Trunc (fstcw / fldcw / fistp / wait) that returns the result in EAX.
   - That computation exists twice, at two addresses. The About box asks both and compares them.
   - The About box also hangs when a debugger is present: the author's first trick.
   - Two integrity checks on the FILE (not on memory): a loud CRC32 at startup and a silent byte sum
     1.5 s later that greys out the buttons. crc_seal.py writes the expected values after the build.
   A loader patches memory and leaves the file alone; a patcher changes the file and meets both checks. */
#include <windows.h>
#include <stddef.h>
#include <string.h>

struct TForm;
struct TControl;
typedef void (*TNotifyEvent)(struct TForm *Self, struct TControl *Sender);

typedef struct TControl {
    const void *vmt;
    char name[56];
    char caption[64];
    char classname[32];
    int id, left, top, visible;
    HWND handle;
    char reserved[0x100 - 8 - 56 - 64 - 32 - 16 - 8];
    TNotifyEvent OnClick;                               /* +100h */
} TControl;
_Static_assert(offsetof(TControl, OnClick) == 0x100, "OnClick at +100h");

typedef struct TForm {
    const struct ClassRec *vmt;
    HWND handle;
    HMENU menu;
    int nctl;
    TControl *ctl[24];
    char caption[64];
    TNotifyEvent OnCreate, OnShow;
} TForm;

typedef struct ClassRec {
    const struct ClassRec *self;
    const unsigned char *name;
    const void *methods;
    const struct ClassRec *parent;
    unsigned int instance_size;
} ClassRec;

static void FormCreate(TForm *, TControl *);
static void Exit1Click(TForm *, TControl *);
static void About1Click(TForm *, TControl *);
static void btnScanClick(TForm *, TControl *);
static void btnUpdateClick(TForm *, TControl *);
static void btnQuarantineClick(TForm *, TControl *);
static void FormShow(TForm *, TControl *);

#define PK __attribute__((packed))
#define ENTRY(n) struct PK { unsigned short size; void *code; unsigned char len; char name[n]; }
#define E(fn, n) { 2 + 8 + 1 + n, (void *)fn, n, #fn }
static const struct PK {
    unsigned short count;
    ENTRY(10) e0; ENTRY(10) e1; ENTRY(11) e2; ENTRY(12) e3; ENTRY(14) e4; ENTRY(18) e5;
} TMainForm_methods = { 6, E(FormCreate, 10), E(Exit1Click, 10), E(About1Click, 11), E(btnScanClick, 12),
                        E(btnUpdateClick, 14), E(btnQuarantineClick, 18) };
static const struct PK { unsigned short count; ENTRY(8) e0; } TAboutForm_methods = { 1, E(FormShow, 8) };
static const unsigned short TForm_methods = 0;
static const ClassRec TForm_rec = { &TForm_rec, (const unsigned char *)"\x05TForm", &TForm_methods, 0, sizeof(TForm) };
static const ClassRec TMainForm_rec = { &TMainForm_rec, (const unsigned char *)"\x09TMainForm",
                                        &TMainForm_methods, &TForm_rec, sizeof(TForm) };
static const ClassRec TAboutForm_rec = { &TAboutForm_rec, (const unsigned char *)"\x0ATAboutForm",
                                         &TAboutForm_methods, &TForm_rec, sizeof(TForm) };

static __attribute__((noinline)) TNotifyEvent MethodAddress(const ClassRec *c, const char *name, int len)
{
    for (; c; c = c->parent) {
        const unsigned char *p = c->methods;
        int n = *(const unsigned short *)p; p += 2;
        while (n--) {
            unsigned short size = *(const unsigned short *)p;
            if (p[10] == len && CompareStringA(LOCALE_INVARIANT, NORM_IGNORECASE, (const char *)p + 11, len, name, len) == CSTR_EQUAL)
                return *(TNotifyEvent const *)(p + 2);
            p += size;
        }
    }
    return 0;
}

/* ---------------- reading a form resource ---------------- */
static const char *rd, *rd_end;
static int next_line(char *out, int max)
{
    int n = 0;
    while (rd < rd_end && (*rd == ' ' || *rd == '\r' || *rd == '\n')) rd++;
    if (rd >= rd_end) return 0;
    while (rd < rd_end && *rd != '\r' && *rd != '\n') { if (n < max - 1) out[n++] = *rd; rd++; }
    out[n] = 0; return 1;
}
static void quoted(const char *s, char *out, int max)
{
    int n = 0; s = strchr(s, '\'');
    if (!s) { out[0] = 0; return; }
    for (s++; *s && *s != '\'' && n < max - 1; s++) out[n++] = *s;
    out[n] = 0;
}
static HMENU read_body(TForm *f, TControl *self)
{
    char line[160];
    HMENU sub = 0;
    while (next_line(line, sizeof line)) {
        if (!lstrcmpA(line, "end")) break;
        if (!strncmp(line, "object ", 7)) {
            TControl *c = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(TControl));
            const char *colon = strchr(line, ':');
            lstrcpynA(c->name, line + 7, (int)(colon - line - 7) + 1);
            lstrcpynA(c->classname, colon + 2, sizeof c->classname);
            c->id = 100 + f->nctl; c->visible = 1;
            f->ctl[f->nctl++] = c;
            HMENU s = read_body(f, c);
            if (!lstrcmpA(c->classname, "TMainMenu")) { f->menu = s; continue; }
            if (!lstrcmpA(c->classname, "TMenuItem")) {
                if (!sub) sub = CreateMenu();
                if (s) AppendMenuA(sub, MF_POPUP, (UINT_PTR)s, c->caption);
                else AppendMenuA(sub, MF_STRING, c->id, c->caption);
            }
            continue;
        }
        char *eq = strstr(line, " = ");
        if (!eq) continue;
        *eq = 0;
        if (!lstrcmpA(line, "Caption")) quoted(eq + 3, self ? self->caption : f->caption, 64);
        else if (!lstrcmpA(line, "Left")) self->left = atoi(eq + 3);
        else if (!lstrcmpA(line, "Top")) self->top = atoi(eq + 3);
        else if (!lstrcmpA(line, "OnClick")) self->OnClick = MethodAddress(f->vmt, eq + 3, lstrlenA(eq + 3));
        else if (!lstrcmpA(line, "OnCreate")) f->OnCreate = MethodAddress(f->vmt, eq + 3, lstrlenA(eq + 3));
        else if (!lstrcmpA(line, "OnShow")) f->OnShow = MethodAddress(f->vmt, eq + 3, lstrlenA(eq + 3));
    }
    return sub;
}
static TForm *load_form(const ClassRec *cls, const char *res)
{
    TForm *f = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(TForm));
    HRSRC r = FindResourceA(NULL, res, (LPCSTR)RT_RCDATA);
    char line[160];
    f->vmt = cls;
    rd = LockResource(LoadResource(NULL, r));
    rd_end = rd + SizeofResource(NULL, r);
    next_line(line, sizeof line);
    read_body(f, NULL);
    return f;
}
static TControl *find_ctl(TForm *f, const char *name)
{
    for (int i = 0; i < f->nctl; i++) if (!lstrcmpA(f->ctl[i]->name, name)) return f->ctl[i];
    return 0;
}
static void create_controls(TForm *f, HINSTANCE hi)
{
    for (int i = 0; i < f->nctl; i++) {
        TControl *c = f->ctl[i];
        if (!lstrcmpA(c->classname, "TLabel"))
            c->handle = CreateWindowA("STATIC", c->caption, WS_CHILD | WS_VISIBLE, c->left, c->top, 300, 18, f->handle, NULL, hi, NULL);
        else if (!lstrcmpA(c->classname, "TButton"))
            c->handle = CreateWindowA("BUTTON", c->caption, WS_CHILD | WS_VISIBLE | BS_PUSHBUTTON, c->left, c->top, 100, 28,
                                      f->handle, (HMENU)(INT_PTR)c->id, hi, NULL);
    }
}

/* ---------------- the trial, with the FPU ---------------- */
static const char *INI = ".\\spyguard.ini";
static volatile double g_trial_days __attribute__((used)) = 14.0;

static int days_since_1601(void)
{
    FILETIME ft;
    GetSystemTimeAsFileTime(&ft);
    return (int)((((ULONGLONG)ft.dwHighDateTime << 32) | ft.dwLowDateTime) / 864000000000ULL);
}
/* used days, as a floating point number (Delphi's TDateTime is a double too) */
double days_used(void)
{
    int today = days_since_1601();
    int first = GetPrivateProfileIntA("Trial", "FirstDay", 0, INI);
    if (!first) {
        char v[16];
        wsprintfA(v, "%d", today);
        WritePrivateProfileStringA("Trial", "FirstDay", v, INI);
        first = today;
    }
    return (double)(today - first);
}
int DaysLeft(void);
int DaysLeft2(void);
/* Trunc: ST0 -> EAX, rounding toward zero; pops the FPU stack. Like Delphi's System.@Trunc.
   DaysLeft and DaysLeft2: the same code twice, at two addresses (the second one is the doublecheck). */
__asm__(
    ".intel_syntax noprefix\n"
    ".text\n"
    ".p2align 4\n"
    "Trunc:\n"
    "    sub rsp, 8\n"
    "    fstcw word ptr [rsp]\n"
    "    mov ax, word ptr [rsp]\n"
    "    or ax, 0x0C00\n"
    "    mov word ptr [rsp+2], ax\n"
    "    fldcw word ptr [rsp+2]\n"
    "    fistp dword ptr [rsp+4]\n"
    "    wait\n"
    "    fldcw word ptr [rsp]\n"
    "    mov eax, dword ptr [rsp+4]\n"
    "    add rsp, 8\n"
    "    ret\n"
    ".p2align 4\n"
    ".globl DaysLeft\n"
    "DaysLeft:\n"
    "    sub rsp, 0x38\n"
    "    call days_used\n"
    "    movsd qword ptr [rsp+0x28], xmm0\n"
    "    fld qword ptr [rsp+0x28]\n"                 /* ST0 = used days */
    "    fld qword ptr [rip+g_trial_days]\n"         /* ST0 = 14.0, ST1 = used */
    "    .byte 0xDE, 0xE1\n"                         /* fsubrp st(1), st (Intel): ST1 = ST0 - ST1 = 14 - used, pop */
    "    call Trunc\n"
    "    add rsp, 0x38\n"
    "    ret\n"
    ".p2align 4\n"
    ".globl DaysLeft2\n"
    "DaysLeft2:\n"
    "    sub rsp, 0x38\n"
    "    call days_used\n"
    "    movsd qword ptr [rsp+0x28], xmm0\n"
    "    fld qword ptr [rsp+0x28]\n"
    "    fld qword ptr [rip+g_trial_days]\n"
    "    .byte 0xDE, 0xE1\n"
    "    call Trunc\n"
    "    add rsp, 0x38\n"
    "    ret\n"
    ".att_syntax\n");

/* ---------------- the author's tricks ---------------- */
static volatile struct { char magic[8]; DWORD crc; DWORD sum; } g_seals = { "LENACRC1", 0, 0 };  /* crc_seal.py */
static BYTE *read_self(DWORD *n)
{
    char path[MAX_PATH];
    GetModuleFileNameA(NULL, path, MAX_PATH);
    HANDLE h = CreateFileA(path, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    if (h == INVALID_HANDLE_VALUE) return 0;
    *n = GetFileSize(h, NULL);
    BYTE *b = HeapAlloc(GetProcessHeap(), 0, *n);
    ReadFile(h, b, *n, n, NULL);
    CloseHandle(h);
    return b;
}
static void fatal(int code)
{
    char s[160];
    wsprintfA(s, "Error 0x%02X: SpyGuard 64 is damaged. Please reinstall it.", code);
    MessageBoxA(NULL, s, "SpyGuard 64", MB_ICONSTOP);
    ExitProcess(code);
}
/* the loud one: CRC32 of the whole file, with the 4 bytes of the stored CRC counted as zeros */
static __attribute__((noinline)) void VerifyFiles(void)
{
    DWORD n, crc = 0xFFFFFFFF;
    BYTE *b = read_self(&n);
    if (!b) return;
    for (DWORD i = 0; i < n; i++) {
        BYTE c = b[i];
        if (i + 8 <= n && !memcmp(b + i, (const void *)g_seals.magic, 8)) { memset(b + i + 8, 0, 4); }
        crc ^= c;
        for (int k = 0; k < 8; k++) crc = (crc >> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    if (~crc != g_seals.crc) fatal(0x1F);
    HeapFree(GetProcessHeap(), 0, b);
}
/* the silent one: a byte sum of .text in the file. A mismatch disables the buttons, and says nothing. */
static int g_limited;
static __attribute__((noinline)) int FilesOk2(void)
{
    DWORD n, sum = 0;
    BYTE *b = read_self(&n);
    if (!b) return 1;
    IMAGE_NT_HEADERS64 *nt = (IMAGE_NT_HEADERS64 *)(b + ((IMAGE_DOS_HEADER *)b)->e_lfanew);
    IMAGE_SECTION_HEADER *s = IMAGE_FIRST_SECTION(nt);
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++, s++)
        if (!memcmp(s->Name, ".text", 6))
            for (DWORD j = 0; j < s->SizeOfRawData; j++) sum += b[s->PointerToRawData + j];
    HeapFree(GetProcessHeap(), 0, b);
    return sum == g_seals.sum;
}
/* the About box's trick: under a debugger it never comes back */
static __attribute__((noinline)) void CheckEnvironment(void)
{
    if (IsDebuggerPresent())
        for (;;) Sleep(100);
}

/* ---------------- the program ---------------- */
static HINSTANCE hInst;
static TForm *MainForm, *AboutForm;
static volatile int g_subscribed;                                /* there's no way to subscribe in this demo */

static void startup_nag(int days)
{
    char s[160];
    wsprintfA(s, "Thank you for trying SpyGuard 64!\n\nYour trial subscription ends in %d days.\n"
              "Subscribe now to stay protected.", days);
    MessageBoxA(NULL, s, "SpyGuard 64", MB_ICONINFORMATION);
}
static void FormCreate(TForm *Self, TControl *Sender)
{
    create_controls(Self, hInst);
    SetTimer(Self->handle, 1, 1500, NULL);
}
static void Exit1Click(TForm *Self, TControl *Sender) { DestroyWindow(Self->handle); }
static void btnScanClick(TForm *Self, TControl *Sender)
{
    MessageBoxA(Self->handle, "Scan complete: 0 threats found. (demo)", "SpyGuard 64", MB_ICONINFORMATION);
}
static void btnUpdateClick(TForm *Self, TControl *Sender)
{
    MessageBoxA(Self->handle, "Your definitions are up to date. (demo)", "SpyGuard 64", MB_ICONINFORMATION);
}
static void btnQuarantineClick(TForm *Self, TControl *Sender)
{
    MessageBoxA(Self->handle, "The quarantine is empty. (demo)", "SpyGuard 64", MB_ICONINFORMATION);
}
static LRESULT CALLBACK aboutproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_CLOSE) { DestroyWindow(w); AboutForm->handle = 0; return 0; }
    return DefWindowProcA(w, m, wp, lp);
}
static void About1Click(TForm *Self, TControl *Sender)
{
    if (AboutForm->handle) { SetForegroundWindow(AboutForm->handle); return; }
    AboutForm->handle = CreateWindowA("TAboutForm", AboutForm->caption, WS_POPUP | WS_CAPTION | WS_SYSMENU,
                                      260, 200, 360, 140, Self->handle, NULL, hInst, NULL);
    create_controls(AboutForm, hInst);
    if (AboutForm->OnShow) AboutForm->OnShow(AboutForm, NULL);
    ShowWindow(AboutForm->handle, SW_SHOW);
}
static void FormShow(TForm *Self, TControl *Sender)
{
    char s[96];
    CheckEnvironment();
    int left = DaysLeft();
    int left2 = DaysLeft2();
    if (left > 0) {
        if (left2 > 0) {
            if (left != left2) fatal(0x2A);             /* the two don't agree: someone patched one */
            wsprintfA(s, "Subscription service: %d days left", left);
        } else lstrcpyA(s, "Subscription service: expired");
    } else lstrcpyA(s, "Subscription service: expired");
    SetWindowTextA(find_ctl(Self, "lblSubscription")->handle, s);
}
static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    TForm *f = MainForm;
    switch (m) {
    case WM_COMMAND: {
        int i = LOWORD(wp) - 100;
        if (i >= 0 && i < f->nctl) {
            TControl *c = f->ctl[i];
            if (c->OnClick) c->OnClick(f, c);
        }
        return 0;
    }
    case WM_TIMER:
        KillTimer(w, 1);
        if (!FilesOk2()) {                              /* silently: no message at all */
            for (int i = 0; i < f->nctl; i++)
                if (!lstrcmpA(f->ctl[i]->classname, "TButton")) EnableWindow(f->ctl[i]->handle, FALSE);
        }
        return 0;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WNDCLASSA wc = {0};
    hInst = hi;
    int left = DaysLeft();
    if (left <= 0) {
        MessageBoxA(NULL, "Your SpyGuard 64 trial subscription has expired.\nPlease subscribe to stay protected.",
                    "SpyGuard 64", MB_ICONSTOP);
        return 1;
    }
    if (!g_subscribed) startup_nag(left);
    VerifyFiles();
    MainForm = load_form(&TMainForm_rec, "TMAINFORM");
    AboutForm = load_form(&TAboutForm_rec, "TABOUTFORM");
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpfnWndProc = aboutproc;
    wc.lpszClassName = "TAboutForm";
    RegisterClassA(&wc);
    wc.lpfnWndProc = wndproc;
    wc.lpszClassName = "TMainForm";
    RegisterClassA(&wc);
    MainForm->handle = CreateWindowA("TMainForm", MainForm->caption, WS_OVERLAPPEDWINDOW,
                                     200, 120, 400, 150, NULL, MainForm->menu, hi, NULL);
    if (MainForm->OnCreate) MainForm->OnCreate(MainForm, NULL);
    ShowWindow(MainForm->handle, SW_SHOW);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
