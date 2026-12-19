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
      tldr: 'Open the exe in dnSpyEx, find the method that checks the code, and read it. It is plain C#.',
      body: `
Run \`crackme64net.exe\` first. A nag: **“Task 3: remove this nag screen!”** Then a window with two tasks.

In dnSpyEx: **File → Open**, pick the exe. In the tree on the left open \`crackme64net\` → \`CrackMe64Net\` → \`MainForm\`. What you get is not a listing. It is the source code, with the real names of every class and method.

So nobody has to tell you where the check is. Read the names of \`MainForm\`'s methods and open the one that sounds like it checks the code of Task 1.

It is two lines. One builds a string, one compares it with what you typed. The string is not written out in there: it comes from somewhere else. Click a method name to jump into it, and follow it until you can write the whole string down.

One warning before you type it in {?Not everything a program carries is used. Look at exactly what the check asks for, and in which order, and take only that.?}
`,
    },
    {
      kind: 'hex',
      title: 'Task 1',
      intro: 'Build the code the way the check does.',
      rounds: [
        {
          ask: 'The code for Task 1:',
          answer: 'HARDCODED-NOT-SAFE',
          hint: 'The method is `CheckCode`. It glues the code together from calls to `Piece`, with dashes in between. Look at the numbers it passes, and at what `Piece` gives back for each.',
        },
      ],
      win: '“Task 1 solved!” No calculation at all: a constant, hidden behind one function call. A decompiler walks straight through that. And the piece that was never asked for, `IS`, was a decoy for people who glue together every string they see.',
    },
    {
      kind: 'read',
      title: 'Task 2: name and serial',
      tldr: 'The serial check is plain C# too. One short method works the serial out from the name: read it and you hold the keygen.',
      body: `
\`CheckSerial\` is the method behind Task 2. Read it. It wants two things from what you typed before it looks any further, and then it compares your serial with what another method makes out of the name.

Open that other method. It is four lines, and it is the whole keygen. Write it again in Python.

Two things in there look stranger than they are:

- \`'\\u0003'\` {?The decompiler shows a small number as a character here, because it is being multiplied with a character. \`'\\u0003'\` is the character with code 3, so it is just the number 3. Decompilers are not perfect: read through it.?}
- \`ToUpperInvariant()\` {?It makes the text upper case before the loop runs. So \`Lena\` and \`LENA\` get the same serial, and your keygen has to do the same.?}

Test your keygen: \`Lena\` → \`10864\`.

No debugger, no fishing. You read the keygen out of the target.
`,
    },
    {
      kind: 'serial',
      title: 'Task 2',
      intro: 'A serial for each name. They go into the real program.',
      names: ['kestrel', 'mov_eax', 'patchwork'],
      serialFor: netSerial,
      hints: [
        'The method is `SerialFor`. Run it by hand for `Lena` first: you must land on `10864`.',
        'Upper-case the name, add up every character code times 3, take that mod 90000, add 10000.',
        'Python: `sum(ord(c) * 3 for c in name.upper()) % 90000 + 10000`.',
      ],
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

In the file that is 16 bytes: five for each \`ldstr\`, five for the \`call\`, one for the \`pop\`. You will go and find them in hex two steps from here.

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

A **token** is a number that says *which* string or *which* method, stored little-endian like every number in the file. So \`72\` alone finds nothing useful: every string the program loads starts with it, and so do plenty of bytes that are no instruction at all. You need a pattern that only a message box has.

A message box with a text and a title is always the same four instructions: \`ldstr\`, \`ldstr\`, \`call\`, \`pop\`. In this file the call to \`MessageBox.Show\` is \`28 16 00 00 0A\`, and the \`pop\` comes right behind it.

**Find** \`28 16 00 00 0A 26\`. Press **Find** again for the next one: the program has six message boxes. The ten bytes in front of each hit are its two \`ldstr\`: the text first, the title second. Five boxes share one title. The nag has a title of its own.

Go to the first \`ldstr\` of the nag, then write over all 16 bytes.
`,
      task: 'Turn the four nag instructions into `nop`, then **Hand it in**.',
      binary: 'crackme64net.exe',
      check: checkNetNag,
      hints: [
        'At each hit, read the five bytes just before the `28`: that is the title, `72` and its token. Five times it is `72 5F 01 00 70`. Once it is something else.',
        'The odd one has the title `72 6D 02 00 70`. Its text `ldstr` is the five bytes before that, so the nag starts ten bytes before its `28`.',
        'The nag starts at `68C`. Go there, type `00` sixteen times (spaces are fine) and **Write**. The `26` at the end must become `00` too.',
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
Start the original under x64dbg: **“Debugger detected! Bye.”** Start it under dnSpyEx with **F5** and nothing happens: the window opens as if nobody was watching. The check is real. dnSpyEx is cheating, and you will see how in a moment.

- \`private static bool BeingDebugged()\`
- \`    return Debugger.IsAttached || MainForm.IsDebuggerPresent();\`

Two checks in one line:

- \`Debugger.IsAttached\`: is a **.NET** debugger attached? dnSpyEx is one.
- \`IsDebuggerPresent()\`: a call into \`kernel32.dll\`. It reads the BeingDebugged byte in the process's PEB, which Windows sets for any **native** debugger. That is what caught x64dbg.

**Why dnSpyEx gets through.** It was built for this kind of target, so it hides itself from the program it starts. Two settings, both on by default: **Prevent code from detecting the debugger** takes care of the managed check, and a second one patches \`IsDebuggerPresent\` inside the debuggee. Both halves of \`BeingDebugged\` hear “no”. That is anti-anti-debugging, and it is the tool's doing, not the target's. x64dbg does not hide itself unless you add a plugin for it, which is why it got caught.

So under dnSpyEx you do not need the patch. You still want it: a fixed file runs under any debugger, on any machine, with any settings.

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
