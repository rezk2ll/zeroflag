/* Practice target for lesson 32: Delphi-style again (see imagesqueeze64.c, lesson 31), plus:
   - the About form says whether the copy is registered; its OnShow handler runs the registration check,
     and every way the check can fail calls the same routine, which shows the About box right away;
   - the check sets a local "ok" byte to 1 on the good path, and two doublechecks after it can set it back to 0;
   - an author's trick: TamperCheck sums the code in memory and compares it with a seal that seal.py writes
     after the build. It's called from 14 places. Lena's program restarted her PC; ours only quits.
   Unregistered, the Fastest mode is refused. Released packed with lena_compact.py. */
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
    int id, top, visible, pad;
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
    const struct ClassRec *self;                        /* vmtSelfPtr */
    const unsigned char *name;                          /* Pascal string */
    const void *methods;                                /* published method table */
    const struct ClassRec *parent;
    unsigned int instance_size;
} ClassRec;

static void FormCreate(TForm *, TControl *);
static void Exit1Click(TForm *, TControl *);
static void Normal1Click(TForm *, TControl *);
static void Fast1Click(TForm *, TControl *);
static void Fastest1Click(TForm *, TControl *);
static void Register1Click(TForm *, TControl *);
static void About1Click(TForm *, TControl *);
static void FormShow(TForm *, TControl *);

#define PK __attribute__((packed))
#define ENTRY(n) struct PK { unsigned short size; void *code; unsigned char len; char name[n]; }
#define E(fn, n) { 2 + 8 + 1 + n, (void *)fn, n, #fn }
static const struct PK {
    unsigned short count;
    ENTRY(10) e0; ENTRY(10) e1; ENTRY(12) e2; ENTRY(10) e3; ENTRY(13) e4; ENTRY(14) e5; ENTRY(11) e6;
} TMainForm_methods = { 7, E(FormCreate, 10), E(Exit1Click, 10), E(Normal1Click, 12), E(Fast1Click, 10),
                        E(Fastest1Click, 13), E(Register1Click, 14), E(About1Click, 11) };
static const struct PK { unsigned short count; ENTRY(8) e0; } TAboutForm_methods = { 1, E(FormShow, 8) };
static const unsigned short TForm_methods = 0;
static const ClassRec TForm_rec = { &TForm_rec, (const unsigned char *)"\x05TForm", &TForm_methods, 0, sizeof(TForm) };
static const ClassRec TMainForm_rec = { &TMainForm_rec, (const unsigned char *)"\x09TMainForm",
                                        &TMainForm_methods, &TForm_rec, sizeof(TForm) };
static const ClassRec TAboutForm_rec = { &TAboutForm_rec, (const unsigned char *)"\x0ATAboutForm",
                                         &TAboutForm_methods, &TForm_rec, sizeof(TForm) };

/* ---------------- the author's trick ---------------- */
static volatile struct { char magic[8]; DWORD sum; } g_seal = { "LENASEAL", 0 };   /* filled in by seal.py */
static __attribute__((noinline)) void TamperCheck(void)
{
    BYTE *base = (BYTE *)GetModuleHandleA(NULL);
    IMAGE_NT_HEADERS64 *nt = (IMAGE_NT_HEADERS64 *)(base + ((IMAGE_DOS_HEADER *)base)->e_lfanew);
    IMAGE_SECTION_HEADER *s = IMAGE_FIRST_SECTION(nt);
    DWORD h = 0x811C9DC5;
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++, s++) {
        if (memcmp(s->Name, ".text", 6)) continue;
        for (DWORD j = 0; j < s->Misc.VirtualSize; j++) { h ^= base[s->VirtualAddress + j]; h *= 0x01000193; }
    }
    if (h != g_seal.sum) {
        MessageBoxA(NULL, "GameBoost 64 has detected that its code was modified.\n\n"
                    "(Lena's program restarted the whole PC at this point. This practice program only quits.)",
                    "GameBoost 64", MB_ICONSTOP);
        ExitProcess(3);
    }
}

/* TObject.MethodAddress */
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
        else if (!lstrcmpA(line, "Top")) self->top = atoi(eq + 3);
        else if (!lstrcmpA(line, "Visible")) self->visible = lstrcmpA(eq + 3, "False") != 0;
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
    next_line(line, sizeof line);                       /* object XxxForm: TXxxForm */
    read_body(f, NULL);
    return f;
}
static TControl *find_ctl(TForm *f, const char *name)
{
    for (int i = 0; i < f->nctl; i++) if (!lstrcmpA(f->ctl[i]->name, name)) return f->ctl[i];
    return 0;
}

/* ---------------- the program ---------------- */
static HINSTANCE hInst;
static TForm *MainForm, *AboutForm;
static HWND hMode;
static int g_mode, g_registered;
static const char *INI = ".\\gameboost.ini";

static int hex4(const char *s)
{
    int v = 0;
    for (int i = 0; i < 4; i++) {
        char c = s[i];
        v <<= 4;
        if (c >= '0' && c <= '9') v |= c - '0';
        else if (c >= 'A' && c <= 'F') v |= c - 'A' + 10;
        else return -1;
    }
    return v;
}
static int name_hash(const char *n)
{
    unsigned h = 0x1F2E;
    for (; *n; n++) { unsigned c = (unsigned char)*n; if (c >= 'a' && c <= 'z') c -= 32; h = (h * 33 + c) & 0xFFFF; }
    return h;
}

/* every way to fail ends here: the About box, with the bad news, right now */
static __attribute__((noinline)) void Reject(int why)
{
    if (!AboutForm || !AboutForm->handle) return;
    char s[64];
    wsprintfA(s, "Unregistered version (key rejected, code %d)", why);
    SetWindowTextA(find_ctl(AboutForm, "lblStatus")->handle, s);
    ShowWindow(AboutForm->handle, SW_SHOW);
    UpdateWindow(AboutForm->handle);
}

static __attribute__((noinline)) char CheckRegistration(void)
{
    volatile char ok = 0;
    char name[64], key[64];
    int p1, p2, p3;
    GetPrivateProfileStringA("Register", "Name", "", name, sizeof name, INI);
    GetPrivateProfileStringA("Register", "Key", "", key, sizeof key, INI);
    if (!name[0] || !key[0]) return 0;                  /* nothing entered: not even a try */
    if (lstrlenA(key) != 19) { Reject(1); goto done; }
    if (strncmp(key, "GB64-", 5) || key[9] != '-' || key[14] != '-') { Reject(2); goto done; }
    if (!lstrcmpA(key, "GB64-1111-2222-3333")) { Reject(3); goto done; }      /* a leaked key */
    p1 = hex4(key + 5); p2 = hex4(key + 10); p3 = hex4(key + 15);
    if (p1 != name_hash(name)) { Reject(4); goto done; }
    ok = 1;
    if (p2 != ((p1 * 7 + 0x1234) & 0xFFFF)) ok = 0;    /* doublecheck */
    if (p3 != (p1 ^ p2 ^ 0x5151)) ok = 0;               /* and another one */
    else WritePrivateProfileStringA("Register", "Checked", "1", INI);
done:
    return ok;
}

static void set_title(void)
{
    TamperCheck();
    SetWindowTextA(MainForm->handle, g_registered ? "GameBoost 64" : "GameBoost 64 - UNREGISTERED");
}
static void apply_mode(int m)
{
    static const char *names[] = { "Mode: Normal", "Mode: Fast", "Mode: Fastest" };
    TamperCheck();
    g_mode = m;
    SetWindowTextA(hMode, names[m]);
    for (int i = 0; i < 3; i++) CheckMenuItem(MainForm->menu, 104 + i, i == m ? MF_CHECKED : MF_UNCHECKED);
    TamperCheck();
}
static void load_settings(void)
{
    TamperCheck();
    g_mode = GetPrivateProfileIntA("Settings", "Mode", 0, INI);
    if (g_mode == 2 && !g_registered) g_mode = 1;
}

static void FormCreate(TForm *Self, TControl *Sender)
{
    TamperCheck();
    g_registered = CheckRegistration();
    TamperCheck();
    load_settings();
    hMode = CreateWindowA("STATIC", "", WS_CHILD | WS_VISIBLE, 20, 20, 300, 20, Self->handle, NULL, hInst, NULL);
    CreateWindowA("STATIC", "Games found: 3. Boosting is on. (demo)", WS_CHILD | WS_VISIBLE, 20, 44, 300, 20, Self->handle, NULL, hInst, NULL);
    apply_mode(g_mode);
    set_title();
    TamperCheck();
}
static void Exit1Click(TForm *Self, TControl *Sender) { TamperCheck(); DestroyWindow(Self->handle); }
static void Normal1Click(TForm *Self, TControl *Sender) { TamperCheck(); apply_mode(0); }
static void Fast1Click(TForm *Self, TControl *Sender) { TamperCheck(); apply_mode(1); }
static void Fastest1Click(TForm *Self, TControl *Sender)
{
    TamperCheck();
    if (!g_registered) {
        MessageBoxA(Self->handle, "The Fastest mode is for registered users only.\n"
                    "Opening the GameBoost web shop... (This is a practice program: there is no shop.)",
                    "GameBoost 64", MB_ICONINFORMATION);
        return;
    }
    apply_mode(2);
    WritePrivateProfileStringA("Settings", "Mode", "2", INI);
}
static INT_PTR CALLBACK regproc(HWND d, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_INITDIALOG) return TRUE;
    if (m == WM_COMMAND && LOWORD(wp) == IDOK) {
        char name[64], key[64];
        TamperCheck();
        GetDlgItemTextA(d, 1001, name, sizeof name);
        GetDlgItemTextA(d, 1002, key, sizeof key);
        WritePrivateProfileStringA("Register", "Name", name, INI);
        WritePrivateProfileStringA("Register", "Key", key, INI);
        MessageBoxA(d, "Thank you! Your key will be checked the next time GameBoost 64 starts.", "GameBoost 64", MB_ICONINFORMATION);
        EndDialog(d, 1); return TRUE;
    }
    if (m == WM_COMMAND && LOWORD(wp) == IDCANCEL) { EndDialog(d, 0); return TRUE; }
    return FALSE;
}
static void Register1Click(TForm *Self, TControl *Sender)
{
    TamperCheck();
    DialogBoxParamA(hInst, MAKEINTRESOURCEA(201), Self->handle, regproc, 0);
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
                                      260, 200, 340, 180, Self->handle, NULL, hInst, NULL);
    for (int i = 0; i < AboutForm->nctl; i++) {
        TControl *c = AboutForm->ctl[i];
        c->handle = CreateWindowA("STATIC", c->caption, WS_CHILD | (c->visible ? WS_VISIBLE : 0),
                                  20, c->top, 300, 18, AboutForm->handle, NULL, hInst, NULL);
    }
    if (AboutForm->OnShow) AboutForm->OnShow(AboutForm, NULL);
    ShowWindow(AboutForm->handle, SW_SHOW);
}
static void FormShow(TForm *Self, TControl *Sender)
{
    if (CheckRegistration()) {
        char name[64];
        GetPrivateProfileStringA("Register", "Name", "", name, sizeof name, INI);
        SetWindowTextA(find_ctl(Self, "lblStatus")->handle, "Registered version");
        SetWindowTextA(find_ctl(Self, "lblName")->handle, name);
        ShowWindow(find_ctl(Self, "lblRegisteredTo")->handle, SW_SHOW);
        ShowWindow(find_ctl(Self, "lblName")->handle, SW_SHOW);
    }
}

static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    TForm *f = MainForm;
    switch (m) {
    case WM_COMMAND: {
        int i = LOWORD(wp) - 100;
        if (i >= 0 && i < f->nctl) {
            TControl *c = f->ctl[i];
            if (c->OnClick) c->OnClick(f, c);            /* call qword ptr [reg+100h] */
        }
        return 0;
    }
    case WM_CLOSE: TamperCheck(); break;
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WNDCLASSA wc = {0};
    hInst = hi;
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
                                     200, 120, 420, 160, NULL, MainForm->menu, hi, NULL);
    if (MainForm->OnCreate) MainForm->OnCreate(MainForm, NULL);
    ShowWindow(MainForm->handle, SW_SHOW);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
