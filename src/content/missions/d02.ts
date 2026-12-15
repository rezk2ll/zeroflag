// Act 3: naming. Proof: targets/solutions/test_weekplanner64_ghidra.py, run in the lab VM with Ghidra 12.2 through PyGhidra:
// the decompiler's C for five functions of weekplanner64.exe as it comes out and again after the names, the two structs
// and the signatures of this mission are applied (tests/fixtures/ghidra/weekplanner64_before.c and _after.c; every C line
// quoted below is checked against them, and the tool arguments below are the ones the proof uses). Keys computed from
// the renamed C were typed into the real registration box and given as a key file. The clicks in Ghidra's own window
// (L, Ctrl+L, T, the structure editor) are the standard ones and were not replayed.
import { weekplannerSerial } from '@/lib/checks'
import type { Mission } from '../types'

export const d02: Mission = {
  id: 'd02',
  title: 'Name things',
  target: 'WeekPlanner 64',
  binary: 'weekplanner64.exe',
  extras: ['ghidra_decompile.py'],
  minutes: 35,
  xp: 350,
  skills: ['renaming', 'types', 'structs', 'x64 calling convention'],
  brief: 'The decompiler hands you correct C that reads like a phone book. Names, one struct and three signatures later it reads like the source. Then you keygen it, and the vendor’s other products with it.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Phone book',
      lines: [
        { who: 'patchwork', text: 'WeekPlanner. Blinksoft, name and serial. ghidra gives me `_DAT_140015144 = FUN_140001620();` and i am supposed to be happy.' },
        { who: 'mov_eax', text: 'that line is correct. it is also useless until you say what the things are. reversing with a decompiler is mostly this: you rename until the code confesses.' },
        { who: 'kestrel', text: 'and Blinksoft sells five products on one serial scheme. name it properly once and you have keygenned the catalogue.' },
      ],
    },
    {
      kind: 'read',
      title: 'What comes out',
      tldr: 'Find the “Wrong serial” string, go one call up. Correct C, zero meaning.',
      body: `
Load \`weekplanner64.exe\` into Ghidra as in **Ghidra, first contact**. The string “Wrong serial number” leads to the dialog procedure, and the dialog procedure calls one function and looks at its result. That function:

\`\`\`c
ulonglong FUN_140001290(void)
{
  int iVar1;
  ulonglong uVar2;
  CHAR local_58 [64];
  lstrcpynA(&DAT_1400150c4,&DAT_140015040,0x40);
  _DAT_140015144 = FUN_140001620();
  uVar2 = 0xffffffff;
  if (2 < _DAT_140015144) {
    lstrcpyA(&DAT_140015150,&DAT_1400150c4);
    lstrcpynA(&DAT_140015104,&DAT_140015080,0x40);
    FUN_140001650(&DAT_140015104);
    FUN_140001690(local_58);
    iVar1 = lstrcmpA(local_58,&DAT_140015104);
    uVar2 = (ulonglong)(iVar1 == 0);
  }
  return uVar2;
}
\`\`\`

Ghidra’s own names tell you what a thing is, never what it is for:

- \`FUN_\` a function, \`DAT_\` data, \`PTR_\` a pointer, \`LAB_\` a jump target: all followed by the address
- \`local_58\` a local variable, 58 hex bytes below where the stack pointer was when the function was entered; \`param_1\` the first argument
- \`iVar1\`, \`uVar2\`, \`pcVar3\`: temporaries. The letters are the type: int, unsigned, pointer to char

Six globals, three unknown functions. Start where it is cheap.
`,
    },
    {
      kind: 'read',
      title: 'Leaves first',
      tldr: 'Name the small functions at the bottom first. Each name you give makes the function above it readable.',
      body: `
Double-click \`FUN_140001620\` to go into it:

\`\`\`c
  iVar1 = 0;
  pcVar2 = &DAT_1400150c4;
  do {
    if (*pcVar2 != ' ') {
      if (*pcVar2 == '\\0') {
        return iVar1;
      }
      iVar1 = iVar1 + 1;
    }
    pcVar2 = pcVar2 + 1;
  } while( true );
\`\`\`

Walks a string, counts every character that is not a space. Click the function name, press \`L\`, call it \`CountLetters\`.

\`FUN_140001650\`:

\`\`\`c
  cVar1 = *param_1;
  while (cVar1 != '\\0') {
    if ((byte)(cVar1 + 0x9fU) < 0x1a) {
      *param_1 = cVar1 + -0x20;
    }
    cVar1 = param_1[1];
    param_1 = param_1 + 1;
  }
\`\`\`

\`(byte)(c + 0x9f) < 0x1a\` is a compiler idiom you will meet in every program: adding \`9F\` to a byte is subtracting \`61\`, the letter “a”. So it asks “is c − 'a' below 26”, one compare instead of two: **is it a lower-case letter**. Then minus \`20\`: make it a capital. \`ToUpper\`.

Back in the first function (\`Alt+Left\` goes back), two lines already changed by themselves. That is the whole method: bottom-up, and every name pays for the next one.

The quick keys: \`L\` rename, \`Ctrl+L\` retype a variable, \`;\` comment, \`F\` edit a function’s signature, \`Ctrl+Shift+F\` find references to what is under the cursor.
`,
    },
    {
      kind: 'hex',
      title: 'Three addresses',
      intro: 'The globals. `DAT_1400150c4` gets 40 hex bytes copied in. Answers in hex.',
      rounds: [
        { ask: 'A 40-hex-byte buffer starts at `1400150C4`. Where does it end, meaning the first address after it?', answer: '140015104', hint: 'C4 + 40.' },
        { ask: '`DAT_140015104` also gets 40 hex bytes. What comes right after that one?', answer: '140015144', hint: '104 + 40. You saw this address in the listing, with an underscore.' },
        { ask: 'How far is `_DAT_140015144` from `DAT_1400150c4`, in hex?', answer: '80', hint: '144 − C4.' },
      ],
      win: 'Three things back to back, always used together: a name, a serial, a count. The programmer wrote one struct.',
    },
    {
      kind: 'read',
      title: 'One struct',
      tldr: 'Declare the struct once, put it on the first address, and three globals become one thing with fields.',
      body: `
In the **Data Type Manager** (bottom left): right-click the program’s name → **New → Structure**. Name it \`Registration\` and give it three fields: \`char[64] name\`, \`char[64] serial\`, \`int letters\`. Then click \`DAT_1400150c4\` in the listing, press \`T\`, pick \`Registration\`, and \`L\` to call it \`g_reg\`.

The buffers the dialog fills (\`DAT_140015040\`, \`DAT_140015080\`: look at the two \`GetDlgItemTextA\` calls one function up) become \`g_in_name\` and \`g_in_serial\`, type \`char[64]\`.

Our script does the same from the command line. Arguments are applied in order, addresses to print come last:

\`\`\`
python ghidra_decompile.py weekplanner64.exe
  "c:struct Registration { char name[64]; char serial[64]; int letters; };"
  "data:1400150c4=Registration g_reg"
  "data:140015040=char[64] g_in_name"
  "data:140015080=char[64] g_in_serial"
  "data:140015150=char[64] g_about_name"
  "proto:140001620=int CountLetters(void)"
  "proto:140001650=void ToUpper(char *s)"
  "proto:140001690=void MakeSerial(char *out)"
  "proto:140001290=int CheckSerial(void)"
  140001290
\`\`\`

(one line when you type it). And the phone book now reads:

\`\`\`c
int CheckSerial(void)
{
  uint uVar1;
  int iVar2;
  char local_58 [64];
  lstrcpynA(g_reg.name,g_in_name,0x40);
  g_reg.letters = CountLetters();
  uVar1 = 0xffffffff;
  if (2 < g_reg.letters) {
    lstrcpyA(g_about_name,g_reg.name);
    lstrcpynA(g_reg.serial,g_in_serial,0x40);
    ToUpper(g_reg.serial);
    MakeSerial(local_58);
    iVar2 = lstrcmpA(local_58,g_reg.serial);
    uVar1 = (uint)(iVar2 == 0);
  }
  return uVar1;
}
\`\`\`

Copy the name, count its letters, need three. Capitalise what the user typed as serial. Make the real serial into \`local_58\`, compare. Returns −1, 0 or 1.

A type can also make a spot worse. Inside \`CountLetters\` the walking pointer now shows as \`pRVar2 = (Registration *)(pRVar2->name + 1);\`. Ghidra typed the pointer as “pointer to the struct” because it starts there. Wrong, harmless, and one \`Ctrl+L\` to \`char *\` fixes it. Types are claims; you can overdo them.
`,
    },
    {
      kind: 'read',
      title: 'Who gets what: the x64 calling convention',
      tldr: 'First four arguments in rcx, rdx, r8, r9, result in rax. Ghidra guesses signatures from which of those a function reads. You correct the guesses.',
      body: `
On 64-bit Windows every function is called the same way:

- arguments 1 to 4 go in \`rcx\`, \`rdx\`, \`r8\`, \`r9\` (floating point: \`xmm0\` to \`xmm3\`), the rest on the stack
- the caller leaves 20 hex bytes of free stack above the return address, the **shadow space**, for the callee to park those four
- the result comes back in \`rax\`
- \`rbx\`, \`rbp\`, \`rsi\`, \`rdi\`, \`r12\` to \`r15\` survive a call; \`rax\`, \`rcx\`, \`rdx\`, \`r8\` to \`r11\` do not

A binary has no signatures. Ghidra looks at which argument registers a function reads before writing them and guesses from that. \`FUN_140001650\` reads \`rcx\` as a pointer: one parameter, \`char *\`. Good guess.

Two things the guess cannot see:

**Variable arguments.** \`MakeSerial\` ends in \`wsprintfA(local_38,"%lu");\`. A format with a placeholder and nothing for it: the same trap as in **Ghidra, first contact**. The value is in \`r8d\`, Ghidra thinks nobody reads it, and deletes the whole calculation. Right-click the call → **Override Signature**, or in the script \`"sig:int wsprintfA(char *out, char *fmt, uint a)"\` (the script sets it for every call of the function, the right-click only for that one).

**What the compiler changed.** The source of this function took two arguments, the name and the output buffer. The name was always the same global, so the compiler dropped the parameter and reads \`g_reg.name\` directly. \`CountLetters\` lost its only parameter the same way. The decompiler shows the program as built, and that is not always the program as written.
`,
    },
    {
      kind: 'read',
      title: 'The serial, and the catalogue',
      tldr: 'Sum of (capital letter × K − 1) over the name, spaces skipped, printed after WPK-. K comes out of a table with five products in it.',
      body: `
With the \`wsprintfA\` signature set, \`DAT_140015190\` named \`g_work\` and \`FUN_140001750\` named \`ProductConstant\` (it returns \`uint\`; why that name, just below):

\`\`\`c
  uVar2 = ProductConstant();
  pcVar3 = g_work;
  lstrcpyA(g_work,g_reg.name);
  ToUpper(g_work);
  if (g_work[0] == '\\0') {
    a = 0;
  }
  else {
    a = 0;
    do {
      if (*pcVar3 != 0x20) {
        a = (a + (byte)*pcVar3 * uVar2) - 1;
      }
      pbVar1 = (byte *)(pcVar3 + 1);
      pcVar3 = pcVar3 + 1;
    } while (*pbVar1 != 0);
  }
  lstrcpyA(out,"WPK-");
  wsprintfA(local_38,"%lu",a);
  lstrcatA(out,local_38);
\`\`\`

The name in capitals; for every character that is not a space, character × constant − 1, added up; the sum in decimal behind \`WPK-\`.

The constant comes from \`ProductConstant\`, which before any naming starts like this:

\`\`\`c
  if ((*PTR_DAT_140015000 != DAT_140015030) ||
     (puVar1 = PTR_DAT_140015000, PTR_DAT_140015000[1] != DAT_140015031)) {
    if ((PTR_DAT_140015000[8] == DAT_140015030) && (PTR_DAT_140015000[9] == DAT_140015031)) {
      puVar1 = PTR_DAT_140015000 + 8;
    }
\`\`\`

Steps of 8, compares two bytes, five times. A table of 8-byte records searched by a 2-letter key. Second struct, \`"c:struct Product { char abbr[4]; uint k; };"\`, then \`"data:140015000=Product * g_table"\` and \`"data:140015030=char[4] g_product"\`:

\`\`\`c
    else if ((g_table[3].abbr[0] == g_product[0]) && (g_table[3].abbr[1] == g_product[1])) {
      pPVar1 = g_table + 3;
    }
\`\`\`

and at the end \`return pPVar1->k;\`.

Follow \`g_table\` (double-click) to the table itself, at file offset \`D890\`:

- \`MC\` → \`7A2\`
- \`PB\` → \`5F1\`
- \`TC\` → \`3E9\`
- \`WP\` → \`9C4\`
- \`AX\` → \`2B7\`

\`g_product\` is written once, at startup, with the text “WP”. So WeekPlanner’s K is \`9C4\`, 2500. And you are looking at the constants of four more Blinksoft products.
`,
    },
    {
      kind: 'hex',
      title: 'One by hand',
      intro: 'Name `abc`. Capitals: `A` 65, `B` 66, `C` 67. K is 2500. Decimal answers.',
      rounds: [
        { ask: 'The three character codes added?', answer: '198', hint: '65 + 66 + 67.' },
        { ask: 'Times K?', answer: '495000', hint: '198 × 2500.' },
        { ask: 'One is subtracted per letter. The number in the serial?', answer: '494997', hint: 'Three letters, minus 3.' },
      ],
      win: '`WPK-494997`. The program took it.',
    },
    {
      kind: 'serial',
      title: 'Keygen it',
      intro: 'Serials for the crew. Capitals, skip spaces, `c * 2500 - 1` each, sum, `WPK-` in front.',
      names: ['kestrel', 'Off By One', '@handle'],
      serialFor: (n: string) => weekplannerSerial(n),
      ignoreCase: true,
      hints: [
        '`a = sum(c * 0x9C4 - 1 for c in name.upper().encode() if c != 0x20)`, kept to 32 bits.',
        '`"WPK-%u" % a`. `Lena` gives `WPK-719996`.',
        'Spaces do not count, so `Off By One` and `OFFBYONE` get the same serial. The name needs three letters.',
      ],
      win: 'Typed into the registration box of the real program: “Thank you for registering”. Written into `weekplanner.key` it starts registered. And with `3E9` instead of `9C4` the same four lines are a TimeClock keygen, if TimeClock keeps to the table. Next mission we find out.',
    },
    {
      kind: 'chat',
      title: 'It confessed',
      lines: [
        { who: 'patchwork', text: 'i did not single-step once.' },
        { who: 'mov_eax', text: 'you did not need to. static first, debugger when the static picture has a hole in it. and save the project: the names stay. next week’s build of the same program, you start from here.' },
        { who: 'kestrel', text: 'TimeClock next. bigger check, same vendor. bring the table.' },
      ],
    },
  ],
}
