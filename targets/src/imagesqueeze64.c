/* Practice target for lesson 31: built the way a Delphi program is built.
   - The form is an RCDATA resource (TMAINFORM) that names the event handlers: "OnClick = Save1Click".
   - At startup the program reads it and looks every handler name up in the class's published
     method table (count, then entries: size, code address, Pascal-string name), as Delphi does.
   - A menu click calls the handler through a pointer: call qword ptr [reg+100h]. No direct call anywhere.
   - The class record starts with a pointer to itself, like a Delphi VMT: that's how a DeDe-like tool finds it.
   Unregistered, Save and Save As are disabled. There is no way to register (buy online only).
   Released packed with lena_protect.py imports. */
#include <windows.h>
#include <commdlg.h>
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
    int id;
    int nchildren;
    struct TControl *parent;
    char reserved[0x100 - 8 - 56 - 64 - 32 - 8 - 8];
    TNotifyEvent OnClick;                               /* +100h */
} TControl;
_Static_assert(offsetof(TControl, OnClick) == 0x100, "OnClick at +100h");

typedef struct {
    const struct ClassRec *vmt;
    HWND handle;
    HMENU menu;
    int nctl;
    TControl *ctl[16];
    char filename[MAX_PATH];
    char status[128];
    unsigned char *pixels;
    int width, height;
    TNotifyEvent OnCreate;
} TFormHead;

typedef struct TForm {
    TFormHead h;
    unsigned char pad[0xA59 - sizeof(TFormHead)];
    unsigned char registered;                           /* +A59h, as in Lena's target */
    unsigned char pad2[0xB00 - 0xA5A];
} TForm;
_Static_assert(offsetof(TForm, registered) == 0xA59, "registered at +A59h");

typedef struct ClassRec {
    const struct ClassRec *self;                        /* vmtSelfPtr */
    const unsigned char *name;                          /* Pascal string */
    const void *methods;                                /* published method table */
    const struct ClassRec *parent;
    unsigned int instance_size;
} ClassRec;

static void FormCreate(TForm *Self, TControl *Sender);
static void Open1Click(TForm *Self, TControl *Sender);
static void Save1Click(TForm *Self, TControl *Sender);
static void SaveAs1Click(TForm *Self, TControl *Sender);
static void Exit1Click(TForm *Self, TControl *Sender);
static void Purchase1Click(TForm *Self, TControl *Sender);
static void About1Click(TForm *Self, TControl *Sender);

#define PK __attribute__((packed))
#define ENTRY(n) struct PK { unsigned short size; void *code; unsigned char len; char name[n]; }
static const struct PK {
    unsigned short count;
    ENTRY(10) e0; ENTRY(10) e1; ENTRY(10) e2; ENTRY(12) e3; ENTRY(10) e4; ENTRY(14) e5; ENTRY(11) e6;
} TMainForm_methods = { 7,
    { 2 + 8 + 1 + 10, (void *)FormCreate,     10, "FormCreate" },
    { 2 + 8 + 1 + 10, (void *)Open1Click,     10, "Open1Click" },
    { 2 + 8 + 1 + 10, (void *)Save1Click,     10, "Save1Click" },
    { 2 + 8 + 1 + 12, (void *)SaveAs1Click,   12, "SaveAs1Click" },
    { 2 + 8 + 1 + 10, (void *)Exit1Click,     10, "Exit1Click" },
    { 2 + 8 + 1 + 14, (void *)Purchase1Click, 14, "Purchase1Click" },
    { 2 + 8 + 1 + 11, (void *)About1Click,    11, "About1Click" },
};
static const unsigned short TForm_methods = 0;
static const ClassRec TForm_rec = { &TForm_rec, (const unsigned char *)"\x05TForm", &TForm_methods, 0, sizeof(TForm) };
static const ClassRec TMainForm_rec = { &TMainForm_rec, (const unsigned char *)"\x09TMainForm",
                                        &TMainForm_methods, &TForm_rec, sizeof(TForm) };

/* TObject.MethodAddress: walk the class and its parents, compare the names */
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

/* ---------------- reading the form resource ---------------- */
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
static HMENU read_items(TForm *f, TControl *parent);
static TControl *read_object(TForm *f, const char *line, TControl *parent)
{
    TControl *c = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(TControl));
    const char *colon = strchr(line, ':');
    lstrcpynA(c->name, line + 7, (int)(colon - line - 7) + 1);
    lstrcpynA(c->classname, colon + 2, sizeof c->classname);
    c->parent = parent;
    c->id = 100 + f->h.nctl;
    f->h.ctl[f->h.nctl++] = c;
    return c;
}
/* reads properties and children of an object up to its "end"; builds the menu as it goes */
static HMENU read_body(TForm *f, TControl *self, HMENU into)
{
    char line[160];
    HMENU sub = 0;
    while (next_line(line, sizeof line)) {
        if (!lstrcmpA(line, "end")) break;
        if (!strncmp(line, "object ", 7)) {
            TControl *c = read_object(f, line, self);
            HMENU s = read_body(f, c, 0);
            if (!lstrcmpA(c->classname, "TMainMenu")) { f->h.menu = s; continue; }
            if (!sub) sub = CreateMenu();
            if (s) AppendMenuA(sub, MF_POPUP, (UINT_PTR)s, c->caption);
            else AppendMenuA(sub, MF_STRING, c->id, c->caption);
            self->nchildren++;
            continue;
        }
        char *eq = strstr(line, " = ");
        if (!eq) continue;
        *eq = 0;
        if (!lstrcmpA(line, "Caption")) quoted(eq + 3, self->caption, sizeof self->caption);
        else if (!lstrcmpA(line, "OnClick"))
            self->OnClick = MethodAddress(f->h.vmt, eq + 3, lstrlenA(eq + 3));
        else if (!lstrcmpA(line, "OnCreate"))
            f->h.OnCreate = MethodAddress(f->h.vmt, eq + 3, lstrlenA(eq + 3));
    }
    return sub;
}
static void load_form(TForm *f)
{
    HRSRC r = FindResourceA(NULL, "TMAINFORM", (LPCSTR)RT_RCDATA);
    rd = LockResource(LoadResource(NULL, r));
    rd_end = rd + SizeofResource(NULL, r);
    char line[160];
    next_line(line, sizeof line);                       /* object MainForm: TMainForm */
    static TControl formctl;
    read_body(f, &formctl, 0);
    lstrcpyA(f->h.status, formctl.caption);
}

/* ---------------- the program itself ---------------- */
static void set_status(TForm *f, const char *s)
{
    lstrcpynA(f->h.status, s, sizeof f->h.status);
    InvalidateRect(f->h.handle, NULL, TRUE);
}
static void nag(TForm *f)
{
    MessageBoxA(f->h.handle, "The Save functions are disabled in this unregistered version.\n"
                "Please purchase a licence: Help > Purchase a licence.", "ImageSqueeze 64", MB_ICONINFORMATION);
}
static int write_bmp(TForm *f, const char *path)
{
    int stride = (f->h.width * 3 + 3) & ~3, size = stride * f->h.height;
    BITMAPFILEHEADER fh = { 0x4D42, sizeof fh + sizeof(BITMAPINFOHEADER) + size, 0, 0, sizeof fh + sizeof(BITMAPINFOHEADER) };
    BITMAPINFOHEADER ih = { sizeof ih, f->h.width, f->h.height, 1, 24, BI_RGB, size };
    HANDLE h = CreateFileA(path, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
    DWORD w;
    if (h == INVALID_HANDLE_VALUE) return 0;
    WriteFile(h, &fh, sizeof fh, &w, NULL);
    WriteFile(h, &ih, sizeof ih, &w, NULL);
    WriteFile(h, f->h.pixels, size, &w, NULL);
    CloseHandle(h);
    return 1;
}
static void saved(TForm *f, const char *path)
{
    char s[128];
    if (write_bmp(f, path)) { wsprintfA(s, "Saved %s (squeezed).", path); set_status(f, s); }
    else MessageBoxA(f->h.handle, "Could not write the file.", "ImageSqueeze 64", MB_ICONSTOP);
}

static void FormCreate(TForm *Self, TControl *Sender)
{
    /* licences are sold online only: the file holds a signature from the shop */
    char buf[64] = {0};
    DWORD n = 0;
    unsigned long long h = 0xCBF29CE484222325ULL;
    HANDLE fh = CreateFileA(".\\imagesqueeze.lic", GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    if (fh != INVALID_HANDLE_VALUE) { ReadFile(fh, buf, sizeof buf - 1, &n, NULL); CloseHandle(fh); }
    for (DWORD i = 0; i < n; i++) { h ^= (unsigned char)buf[i]; h *= 0x100000001B3ULL; }
    Self->registered = n && h == 0x5EC0DE15C0FFEE00ULL;
    SetWindowTextA(Self->h.handle, Self->registered ? "ImageSqueeze 64" : "ImageSqueeze 64 - UNREGISTERED");
}
static void Open1Click(TForm *Self, TControl *Sender)
{
    int stride;
    Self->h.width = 160; Self->h.height = 100;
    stride = (Self->h.width * 3 + 3) & ~3;
    if (!Self->h.pixels) Self->h.pixels = HeapAlloc(GetProcessHeap(), 0, stride * Self->h.height);
    FillMemory(Self->h.pixels, stride * Self->h.height, 0xA0);   /* a grey rectangle */
    lstrcpyA(Self->h.filename, "sample_squeezed.bmp");
    set_status(Self, "sample.bmp loaded: 160 x 100, 47 KB -> 6 KB squeezed.");
}
static void Save1Click(TForm *Self, TControl *Sender)
{
    if (!Self->h.pixels) return;
    if (!Self->registered) { nag(Self); return; }
    saved(Self, Self->h.filename);
}
static void SaveAs1Click(TForm *Self, TControl *Sender)
{
    if (!Self->h.pixels) return;
    if (Self->registered) {
        char path[MAX_PATH + 64], dir[MAX_PATH];
        OPENFILENAMEA o = {0};
        GetCurrentDirectoryA(MAX_PATH, dir);
        wsprintfA(path, "%s\\%s", dir, Self->h.filename);   /* start in the program's folder */
        o.lStructSize = sizeof o;
        o.hwndOwner = Self->h.handle;
        o.lpstrFilter = "Bitmap (*.bmp)\0*.bmp\0All files\0*.*\0";
        o.lpstrFile = path;
        o.nMaxFile = MAX_PATH;
        o.lpstrDefExt = "bmp";
        o.Flags = OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
        if (GetSaveFileNameA(&o)) {
            lstrcpyA(Self->h.filename, path);
            saved(Self, path);
        }
        return;
    }
    nag(Self);
}
static void Exit1Click(TForm *Self, TControl *Sender) { DestroyWindow(Self->h.handle); }
static void Purchase1Click(TForm *Self, TControl *Sender)
{
    MessageBoxA(Self->h.handle, "Licences are sold online only, at the ImageSqueeze web shop.\n"
                "(This is a practice program: there is no shop.)", "Purchase a licence", MB_ICONINFORMATION);
}
static void About1Click(TForm *Self, TControl *Sender)
{
    MessageBoxA(Self->h.handle, "ImageSqueeze 64 v4.6\nA practice target for lena151's lesson 31.", "About", MB_ICONINFORMATION);
}

static TForm *MainForm;
static LRESULT CALLBACK wndproc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    TForm *f = MainForm;
    switch (m) {
    case WM_COMMAND: {
        int i = LOWORD(wp) - 100;
        if (i >= 0 && i < f->h.nctl) {
            TControl *c = f->h.ctl[i];
            if (c->OnClick) c->OnClick(f, c);            /* call qword ptr [reg+100h] */
        }
        return 0;
    }
    case WM_PAINT: {
        PAINTSTRUCT ps;
        HDC dc = BeginPaint(w, &ps);
        if (f->h.pixels) {
            RECT r = { 20, 20, 20 + f->h.width, 20 + f->h.height };
            HBRUSH b = CreateSolidBrush(RGB(0xA0, 0xA0, 0xA0));
            FillRect(dc, &r, b); DeleteObject(b);
        }
        SetBkMode(dc, TRANSPARENT);
        TextOutA(dc, 20, 140, f->h.status, lstrlenA(f->h.status));
        EndPaint(w, &ps);
        return 0;
    }
    case WM_DESTROY: PostQuitMessage(0); return 0;
    }
    return DefWindowProcA(w, m, wp, lp);
}

int WINAPI WinMain(HINSTANCE hi, HINSTANCE hp, LPSTR cmd, int show)
{
    WNDCLASSA wc = {0};
    MainForm = HeapAlloc(GetProcessHeap(), HEAP_ZERO_MEMORY, sizeof(TForm));
    MainForm->h.vmt = &TMainForm_rec;
    load_form(MainForm);
    wc.lpfnWndProc = wndproc;
    wc.hInstance = hi;
    wc.hCursor = LoadCursor(NULL, IDC_ARROW);
    wc.hbrBackground = (HBRUSH)(COLOR_BTNFACE + 1);
    wc.lpszClassName = "TMainForm";                     /* Delphi windows carry their class's name */
    RegisterClassA(&wc);
    MainForm->h.handle = CreateWindowA("TMainForm", "ImageSqueeze 64", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
                                       200, 120, 420, 300, NULL, MainForm->h.menu, hi, NULL);
    if (MainForm->h.OnCreate) MainForm->h.OnCreate(MainForm, NULL);
    Open1Click(MainForm, NULL);
    MSG msg;
    while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
    return 0;
}
