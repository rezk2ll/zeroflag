// Act 3: the decompiler. Proof: targets/solutions/test_keygenme64_ghidra.py, run in the lab VM with Ghidra 12.2 through
// PyGhidra (no window): the decompiler's C for the check before and after wsprintfA gets its real signature
// (tests/fixtures/ghidra/keygenme64_before.c and _after.c are that output, and every C line quoted below is checked
// against them), and serials computed from the C typed into the real program. The clicks in Ghidra's own window
// (Import, Search for Strings, Override Signature) are the standard ones and were not replayed.
import { keygenmeSerial } from '@/lib/checks'
import type { Mission } from '../types'

export const d01: Mission = {
  id: 'd01',
  title: 'Ghidra, first contact',
  target: 'KeygenMe 64',
  binary: 'keygenme64.exe',
  extras: ['ghidra_decompile.py'],
  minutes: 30,
  xp: 300,
  skills: ['Ghidra', 'decompiler', 'function signatures', 'vectorised loops'],
  brief: 'The serial routine you once read instruction by instruction, as C, in minutes. And the first lesson a decompiler teaches: it shows you what it understood, which is not always what is there.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'It writes C',
      lines: [
        { who: 'kestrel', text: 'for twenty years a decompiler that worked cost more than a car, or you ran a leaked one. then the NSA put **Ghidra** on the net for free. everything in this act exists because of that.' },
        { who: 'patchwork', text: 'i loaded KeygenMe. the old one. it gave me C in ten seconds. two loops that count to the length of the name and do nothing. where is the serial?' },
        { who: 'mov_eax', text: 'it threw the serial away, because it thinks nobody uses it. good first lesson. a decompiler is a reader with opinions. today you learn to argue with it.' },
      ],
    },
    {
      kind: 'read',
      title: 'Load it',
      tldr: 'New project, import the exe, say yes to analysis, find the string, follow the reference. Or use our script and never open the window.',
      body: `
Ghidra needs a JDK and nothing else. Start it, then:

- **File → New Project**, non-shared, anywhere
- **File → Import File**, pick \`keygenme64.exe\`, accept what it detected (Portable Executable, x86 64-bit)
- double-click the file: the **CodeBrowser** opens and asks to analyze. Yes, defaults, **Analyze**

Analysis finds the functions, follows the calls, names the imports, marks the strings. Wait for the progress bar at the bottom right.

Now the same way in as with a debugger: **Search → For Strings**, find “Sorry, wrong serial”, double-click it. In the listing, the string has an \`XREF\` on its right: the address of the code that uses it. Double-click that. The **Decompile** window on the right now shows the function as C.

Two windows matter: the **Listing** (assembly) and the **Decompile** window (C), and they move together. Click a line of C and the listing jumps to the instructions it came from.

**Without the window.** Ghidra can run headless and be driven from Python (\`pip install pyghidra\`). Our script \`ghidra_decompile.py\` is in the downloads of this mission:

\`\`\`
set GHIDRA_INSTALL_DIR=C:\\Tools\\ghidra_12.2_PUBLIC
python ghidra_decompile.py keygenme64.exe "str:%u-%X"
\`\`\`

It imports, analyzes, finds every function that uses a string containing that text, and prints the decompiler’s C. Everything quoted in this mission is the output of that script.
`,
    },
    {
      kind: 'read',
      title: 'What it gave us',
      tldr: 'The whole check on one page, with the names and the API calls. And two loops with nothing in them.',
      body: `
The function is \`FUN_140001350\` (Ghidra names what it cannot name by address). This is its real output, the middle part:

\`\`\`c
  UVar1 = GetDlgItemTextA(param_1,0x6a,local_48,0x1a);
  if ((UVar1 == 0) || (UVar1 = GetDlgItemTextA(param_1,0x6b,local_68,0x20), UVar1 == 0)) {
    lpText = "Please enter a name and a serial.";
    UVar1 = 0;
    goto LAB_140001506;
  }
  uVar2 = lstrlenA(local_48);
  if (0 < (int)uVar2) {
    if (uVar2 < 8) {
      uVar4 = 0;
    }
    else {
      uVar4 = (ulonglong)(uVar2 & 0x7ffffff8);
      uVar5 = 0;
      do {
        uVar5 = uVar5 + 8;
      } while (uVar4 != uVar5);
      if ((uVar2 & 0x7ffffff8) == uVar2) goto LAB_1400014ad;
    }
    do {
      uVar4 = uVar4 + 1;
    } while (uVar2 != uVar4);
  }
LAB_1400014ad:
  wsprintfA(local_88,"%u-%X");
  iVar3 = lstrcmpA(local_88,local_68);
  if (iVar3 == 0) {
    lpText = "Well done! Now write a keygen :)";
    UVar1 = 0x40;
  }
\`\`\`

Look how much is free. \`local_48\` is the name (control \`6a\`), \`local_68\` the serial you typed (control \`6b\`). Something is printed into \`local_88\` with the format \`%u-%X\`, and that is compared with your serial. The shape of the whole scheme, without stepping one instruction.

And then the holes. A loop that adds 8 until it reaches a number. A loop that adds 1 until it reaches the length. Neither computes anything. And \`wsprintfA\` gets a format with two placeholders and **no values**.
`,
    },
    {
      kind: 'quiz',
      title: 'Where did the algorithm go',
      question: '`wsprintfA(local_88,"%u-%X")` has two placeholders and nothing to fill them. What happened?',
      options: [
        'The program is protected and Ghidra could not decrypt the loop bodies.',
        'Ghidra believes `wsprintfA` takes two arguments. The values in the other argument registers look unused to it, so it deleted every instruction that computes them.',
        'The serial is computed in another function that Ghidra did not find.',
      ],
      answer: 1,
      explain: '`wsprintfA` takes a variable number of arguments, and nothing in the binary says how many this call passes. Ghidra assumes only the fixed two. A decompiler removes “dead” code: results nobody reads. The sums were computed into `r8d` and `r9d` for the call, so with the call not reading them, they were dead, and so was everything that fed them. The listing still has every instruction. When the C looks too simple, look left.',
    },
    {
      kind: 'read',
      title: 'Argue with it',
      tldr: 'Tell Ghidra what the call really passes and decompile again. 51 lines become 206, and the serial is there.',
      body: `
The format has a \`%u\` and a \`%X\`: two more arguments, both integers. In the Decompile window, right-click the \`wsprintfA\` call → **Override Signature**, and give it

\`\`\`
int wsprintfA(char *out, char *fmt, uint a, uint b)
\`\`\`

With the script, the same thing is one more argument:

\`\`\`
python ghidra_decompile.py keygenme64.exe "sig:int wsprintfA(char *out, char *fmt, uint a, uint b)" 140001350
\`\`\`

The end of the function now reads:

\`\`\`c
    uVar36 = iVar35 * uVar33 ^ 0x151;
  }
  wsprintfA(local_88,"%u-%X",uVar36,uVar33 * 100);
  iVar35 = lstrcmpA(local_88,local_68);
\`\`\`

\`uVar33\` is the length of the name (it came from \`lstrlenA\`). So the serial is two numbers: something times the length, XOR \`151\`, printed in decimal, a dash, and the length times 100 printed in hex.

And \`iVar35\`, the something? The loop that was empty a minute ago:

\`\`\`c
      do {
        bVar48 = local_68[uVar34 + 0x20];
        iVar35 = (uint)(bVar48 >> 1) + iVar35 + (uint)bVar48 * (uint)bVar48;
        uVar34 = uVar34 + 1;
      } while (uVar33 != uVar34);
\`\`\`

For every character: half of it, plus its square, added up.

One more opinion to correct in that loop: \`local_68[uVar34 + 0x20]\`. \`local_68\` is the serial buffer, 32 bytes, and 32 bytes behind it on the stack lies the name. Ghidra took the name for part of the serial’s array. It means “name[i]”. In the window: click the variable, \`L\` renames, \`Ctrl+L\` retypes. Fix the types and the C fixes itself.
`,
    },
    {
      kind: 'read',
      title: 'The 150 lines you skip',
      tldr: 'The compiler built the loop twice: a fast version that takes 8 characters at a time with SSE, and the plain one for the rest. Read the plain one.',
      body: `
Between those two pieces the new output has about 150 lines of this:

\`\`\`c
        auVar3._8_6_ = 0;
        auVar3._0_8_ = uVar1;
        auVar3[0xe] = (char)(uVar1 >> 0x38);
\`\`\`

and it ends in

\`\`\`c
      iVar35 = iVar40 + iVar44 + iVar38 + iVar42 + iVar39 + iVar43 + iVar35 + iVar41;
      if ((uVar33 & 0x7ffffff8) != uVar33) goto LAB_140001480;
\`\`\`

Nobody wrote that. The compiler **vectorised** the loop: for names of 8 characters or more it loads 8 at once into SSE registers, squares and halves them in parallel in eight running sums, and adds the eight sums at the end. \`uVar33 & 0x7ffffff8\` is the length rounded down to a multiple of 8. What is left over goes to \`LAB_140001480\`, the plain loop you just read.

A decompiler has no good way to write SSE shuffles as C, so you get \`auVar\`, \`CONCAT\` and \`SUB\` soup. The rule for all of it:

**A vectorised loop always has a scalar twin** for the leftovers, right next to it, doing the same thing one element at a time. Find the twin, read that, skip the soup.

You saw the skeleton of it in the first output already: the “add 8” loop and the “add 1” loop, with their bodies deleted.
`,
    },
    {
      kind: 'hex',
      title: 'By hand, once',
      intro: 'Name `ab`. `a` is 97, `b` is 98. Decimal answers, except the last.',
      rounds: [
        { ask: 'For `a`: half of it (rounded down) plus its square?', answer: '9457', hint: '48 + 9409.' },
        { ask: 'Add the same for `b`. The total?', answer: '19110', hint: 'b gives 49 + 9604 = 9653.' },
        { ask: 'Times the length, then XOR `151` hex (337). The first number of the serial?', answer: '37917', hint: '19110 × 2 = 38220 = 954C hex. XOR 151 = 941D hex.' },
        { ask: 'The second part: length × 100, in hex?', answer: 'c8', hint: '200 decimal.' },
      ],
      win: '`37917-C8`. Type `ab` and that into the real thing.',
    },
    {
      kind: 'serial',
      title: 'Keygen it',
      intro: 'Port the C to whatever you like and make serials for the crew. In Python it is four lines.',
      names: ['mov_eax', 'patchwork', '@handle'],
      serialFor: keygenmeSerial,
      hints: [
        '`total = sum((c >> 1) + c * c for c in name.encode())`',
        '`first = (total * len(name)) ^ 0x151`, kept to 32 bits. Second: `len(name) * 100`.',
        '`"%u-%X" % (first, second)`. `Lena` gives `151013-190`, `kestrel` gives `584820-2BC`.',
      ],
      win: 'We typed serials from exactly this into the program, short names and long ones (the vectorised path): “Well done!”',
    },
    {
      kind: 'chat',
      title: 'Ten seconds',
      lines: [
        { who: 'patchwork', text: 'the old mission took me an evening in the debugger. this was the time it takes to drink a coffee.' },
        { who: 'mov_eax', text: 'and it was wrong for the first five minutes, with a straight face. remember both. the decompiler is the fastest reader you will ever have, and you check its work against the listing whenever the C looks too clean.' },
        { who: 'kestrel', text: 'next one is bigger. the C will be right and still unreadable until you name things.' },
      ],
    },
  ],
}
