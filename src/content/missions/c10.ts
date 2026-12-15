// Act 1: a .NET target. The three tasks, both IL patches and the debugger check were run on the real program:
// targets/solutions/test_crackme64net.py. dnSpyEx's own windows and menus are described from its documentation, not driven by us.
import { checkNetNag, netSerial } from '@/lib/checks'
import type { Mission } from '../types'

export const c10: Mission = {
  id: 'c10',
  title: 'Not native',
  target: 'CrackMe64.NET',
  binary: 'crackme64net.exe',
  minutes: 35,
  xp: 350,
  skills: ['.NET', 'dnSpyEx', 'decompiling', 'editing IL', 'anti-debug'],
  brief: 'A .NET program keeps its names and nearly its source. Decompile it, read three protections as C#, and edit its IL.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Wrong tool',
      lines: [
        { who: 'patchwork', text: 'i opened this one in x64dbg and got lost in something called clr.dll. and then it said “Debugger detected! Bye.”' },
        { who: 'mov_eax', text: 'because it is **.NET**. the exe does not hold machine code. x64dbg shows you the engine that runs it, not the program.' },
        { who: 'kestrel', text: 'three tasks in this one: a hardcoded code, a name and serial, and a nag to remove. plus the debugger check. all of it.' },
      ],
    },
    {
      kind: 'read',
      title: 'What .NET is',
      tldr: 'The exe holds IL and metadata. The runtime compiles IL to machine code while the program runs. All the names are still in the file.',
      body: `
A native program (everything so far) holds instructions for the CPU. A **.NET** program (C#, VB.NET) holds two other things:

- **IL**, intermediate language: instructions for a simple stack machine that does not exist as hardware
- **metadata**: every class, every method, every field, **with its name**

When the program starts, the **CLR** (the .NET runtime) loads it and compiles each method from IL to real x64 code the first time it is called. That is the JIT, “just in time”.

For you this changes everything:

- A native debugger shows the runtime and the fresh JIT output. No names, no structure. Wrong tool.
- IL is high-level and the names are kept, so a decompiler can turn the file back into **C# that reads like the source**.

.NET reversing is mostly reading. The tool is **dnSpyEx**: decompiler, debugger and editor in one. Get it from its GitHub releases page (\`dnSpyEx/dnSpy\`, file \`dnSpy-net-win64.zip\`), unzip, start \`dnSpy.exe\`.

**How to spot .NET:** Detect It Easy says so. Or look at the PE header: the data directory **CLR Runtime Header** is filled in. In a native program it is empty.
`,
    },
    {
      kind: 'read',
      title: 'Task 1: the hardcoded code',
      tldr: 'Open the exe in dnSpyEx, go to MainForm.CheckCode, and read.',
      body: `
Run \`crackme64net.exe\` first. A nag: **“Task 3: remove this nag screen!”** Then a window with two tasks.

In dnSpyEx: **File → Open**, pick the exe. In the tree on the left open \`crackme64net\` → \`CrackMe64Net\` → \`MainForm\`. Real names. Click \`CheckCode\`:

- \`string b = MainForm.Piece(0) + MainForm.Piece(1) + "-" + MainForm.Piece(3) + "-" + MainForm.Piece(4);\`
- \`MessageBox.Show((this.code.Text == b) ? "Task 1 solved!" : "Wrong code.", "CrackMe64.NET");\`

The code is glued together from pieces. Click \`Piece\`:

- \`string[] array = new string[] { "HARD", "CODED", "IS", "NOT", "SAFE" };\`
- \`return array[i];\`

Look at which pieces are used: 0, 1, 3 and 4. Piece 2 is never asked for. It is a **decoy** for people who glue together every string they see.
`,
    },
    {
      kind: 'hex',
      title: 'Task 1',
      intro: 'Build the code the way `CheckCode` does.',
      rounds: [{ ask: 'The code for Task 1:', answer: 'HARDCODED-NOT-SAFE', hint: 'Piece(0) + Piece(1), a dash, Piece(3), a dash, Piece(4).' }],
      win: '“Task 1 solved!” No calculation at all: a constant, hidden behind one function call. A decompiler walks straight through that.',
    },
    {
      kind: 'read',
      title: 'Task 2: name and serial',
      tldr: 'SerialFor: upper-case the name, add up character × 3, mod 90000, plus 10000.',
      body: `
\`CheckSerial\` wants a name of at least 4 characters and a serial of exactly 5, and then compares the serial with \`SerialFor(name)\`:

- \`int num = 0;\`
- \`foreach (char c in n.ToUpperInvariant())\`
- \`    num += (int)(c * '\\u0003');\`
- \`return (num % 90000 + 10000).ToString();\`

The \`'\\u0003'\` is the number 3. The decompiler shows it as a character because it is multiplied with one. Decompilers are not perfect: read through it.

For \`Lena\`: upper case is LENA, 76 + 69 + 78 + 65 = 288, times 3 is 864, plus 10000: **10864**.

No debugger, no fishing. You read the keygen out of the target.
`,
    },
    {
      kind: 'serial',
      title: 'Task 2',
      intro: 'A serial for each name. They go into the real program.',
      names: ['kestrel', 'mov_eax', 'patchwork'],
      serialFor: netSerial,
      hints: ['Upper-case first: `kestrel` counts as `KESTREL`.', 'Python: `sum(ord(c) * 3 for c in name.upper()) % 90000 + 10000`.', 'Check with `Lena` → `10864`.'],
      win: '“Task 2 solved!” three times.',
    },
    {
      kind: 'read',
      title: 'Task 3: edit the IL',
      tldr: 'Four IL instructions make the nag. All four become nop, the pop included. Then File → Save Module.',
      body: `
\`Main\`, decompiled:

- \`Application.EnableVisualStyles();\`
- \`if (MainForm.BeingDebugged()) { MessageBox.Show("Debugger detected! Bye.", "CrackMe64.NET"); return; }\`
- \`MessageBox.Show("Task 3: remove this nag screen!", "CrackMe64.NET - nag");\`
- \`Application.Run(new MainForm());\`

Right-click inside \`Main\`, **Edit IL Instructions**. The nag line is four instructions:

- \`ldstr "Task 3: remove this nag screen!"\`: push the text
- \`ldstr "CrackMe64.NET - nag"\`: push the title
- \`call MessageBox::Show(string, string)\`: takes both, pushes its result
- \`pop\`: throws the result away

In the file that is 16 bytes: \`72 2D 02 00 70\`, \`72 6D 02 00 70\`, \`28 16 00 00 0A\`, \`26\`.

Change **all four** to \`nop\`, click OK, then **File → Save Module** and save under a new name. Run it: no nag.

**Why the pop too?** IL runs on a stack. \`ldstr\` pushes, \`call\` takes its arguments off and pushes a result, \`pop\` removes it. Before the CLR runs a method it **checks** that the stack is balanced on every path. Take out the call and leave the \`pop\`, and that \`pop\` removes something that was never pushed. The runtime refuses the whole method and the program dies at start with “Common Language Runtime detected an invalid program”.

A CPU runs any bytes you give it. IL is checked first. Every IL patch has to keep the stack level.

One more thing: the byte for \`nop\` in IL is \`00\`, not \`90\`.

(Shortcut: right-click, **Edit Method (C#)**, delete the line, **Compile**. dnSpyEx rebuilds the method for you. Good to have, and good to know what it does underneath.)
`,
    },
    {
      kind: 'quiz',
      title: 'Balance',
      question: 'Somebody replaces the two `ldstr` and the `call` with nops and keeps the `pop`. What happens when the program starts?',
      options: [
        'The nag is gone and everything works: the pop removes some old value',
        'The runtime rejects `Main` before running it, and the program never shows a window',
        'The nag shows with empty text',
      ],
      answer: 1,
      explain: 'We ran exactly that file: no nag, no window, process gone. The CLR verifies the stack before it compiles a method, and a pop on an empty stack is invalid.',
    },
    {
      kind: 'hexedit',
      title: 'The IL, in hex',
      intro: `
No dnSpyEx? IL is bytes in the file like everything else. dnSpyEx only gives them names.

- \`72\` is \`ldstr\`, followed by a four-byte token
- \`28\` is \`call\`, followed by a four-byte token
- \`26\` is \`pop\`
- \`00\` is \`nop\`

**Find** the first \`ldstr\` of the nag, then write over all 16 bytes.
`,
      task: 'Turn the four nag instructions into `nop`, then **Hand it in**.',
      binary: 'crackme64net.exe',
      check: checkNetNag,
      hints: [
        '**Find** `72 2D 02 00 70`. It is the first of the 16 bytes.',
        'From there: `72 2D 02 00 70` `72 6D 02 00 70` `28 16 00 00 0A` `26`. Sixteen bytes.',
        'Type `00` sixteen times (spaces are fine) and **Write**. The `26` at the end must become `00` too.',
      ],
      win: 'Sixteen zeros. No dnSpyEx, and the runtime still accepts `Main`: nothing pushed, nothing popped.',
    },
    {
      kind: 'upload',
      title: 'Ship it',
      intro: 'Upload your patched `crackme64net.exe`: it must start without the nag. IL edit or recompiled method, both count.',
      accept: '.exe',
      check: checkNetNag,
      hints: [
        'In `Main`: the four instructions from `ldstr "Task 3: remove this nag screen!"` to the `pop`.',
        'All four to `nop`. Leave the `pop` in and the program will not start.',
        'The edit lives in dnSpyEx until you **File → Save Module**. Upload the saved file.',
      ],
      win: 'patchwork double-clicked it: straight to the window. Task 3 done.',
    },
    {
      kind: 'read',
      title: 'The debugger check',
      tldr: 'BeingDebugged asks two things. Make it return false: two IL instructions, `ldc.i4.0` and `ret`.',
      body: `
Start the original under dnSpyEx with **F5**, or under x64dbg: **“Debugger detected! Bye.”**

- \`private static bool BeingDebugged()\`
- \`    return Debugger.IsAttached || MainForm.IsDebuggerPresent();\`

Two checks in one line:

- \`Debugger.IsAttached\`: is a **.NET** debugger attached? dnSpyEx is one.
- \`IsDebuggerPresent()\`: a call into \`kernel32.dll\`. It reads the BeingDebugged byte in the process's PEB, which Windows sets for any **native** debugger. That is what caught x64dbg.

**The fix.** Edit IL Instructions on \`BeingDebugged\`, delete everything, and enter two instructions:

- \`ldc.i4.0\`: push the number 0, which is false
- \`ret\`

The bytes are \`16 2A\`. Save the module. Now every caller hears “no debugger”, and you can debug the program in peace.

**The tempting patch that crashes.** In \`Main\` the \`if\` is compiled as \`call BeingDebugged\` followed by \`brfalse.s\`. In native code you would turn the conditional jump into a plain one. Here: \`brfalse\` **takes the bool off the stack** to test it, and plain \`br\` takes nothing. Swap them and the bool stays on the stack, the stack is one too high at the jump target, and the runtime rejects the method. Same rule as the nag. The version that works is \`pop\` followed by \`br.s\`. Patching the routine itself is cleaner: one fix for every caller.

Anti-debugging in native code is a whole chapter of its own. It comes in Act 2.
`,
    },
    {
      kind: 'quiz',
      title: 'Which one caught x64dbg',
      question: 'You start the original under x64dbg and get “Debugger detected! Bye.” Which half of `BeingDebugged` said yes?',
      options: ['`Debugger.IsAttached`', '`IsDebuggerPresent()`', 'Neither: x64dbg cannot start .NET programs'],
      answer: 1,
      explain: '`Debugger.IsAttached` only knows about managed (.NET) debuggers. x64dbg is a native debugger: Windows sets the BeingDebugged byte in the PEB, and `IsDebuggerPresent` reads it. We ran the program as a debuggee of a plain native debugger: detected. With `16 2A` at the start of BeingDebugged: not detected.',
    },
    {
      kind: 'chat',
      title: 'Out',
      lines: [
        { who: 'patchwork', text: 'no nag, both tasks keygenned. that was fast.' },
        { who: 'mov_eax', text: 'plain .NET is always fast. that is why real .NET products run through an obfuscator: names scrambled, strings encrypted, control flow shredded. same ideas you meet in Act 4, on native code.' },
        { who: 'kestrel', text: 'back to native. next one has checks in a row and a goodboy nothing ever jumps to.' },
      ],
    },
  ],
}
