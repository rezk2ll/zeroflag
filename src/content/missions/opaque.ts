// Act 4, mission "Opaque", on opaque64.exe.
// Every address, value and serial in this text is proven by targets/solutions/test_opaque64.py (run with z3)
// and by a walk through x64dbg; tests/missions.test.ts pins the ones the app checks.
import starter from '../../../targets/solutions/opaque64_prove_starter.py?raw'
import { checkOpaquePatch, opaqueSerial } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

/** every decision in the check after the serial is read: address, instruction, verdict */
export const OPAQUE_BRANCHES: [string, string, string][] = [
  ['1400011FC', 'je', 'always jumps'],
  ['14000122C', 'cmovb', 'depends on the input'],
  ['140001248', 'jne', 'always jumps'],
  ['140001269', 'jne', 'always jumps'],
  ['14000127A', 'jne', 'depends on the input'],
  ['140001296', 'je', 'always jumps'],
]

export const opaque: Mission = {
  id: 'm03',
  title: 'Opaque',
  target: 'BlinkVault 1.2 (Blinksoft)',
  binary: 'opaque64.exe',
  minutes: 50,
  xp: 600,
  skills: ['opaque predicates', 'SMT solver', 'binary patching'],
  brief: 'Branches that always go one way, written so nobody can tell. Prove them with a solver, delete them, and meet the one that only looks fake.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Half of this code never runs',
      lines: [
        { who: 'kestrel', text: 'target: **BlinkVault 1.2**. name and serial again. Blinksoft bought an obfuscator.' },
        { who: 'patchwork', text: 'i wrote a keygen from the listing. every line of it. the program refuses every key i make.' },
        { who: 'mov_eax', text: 'because you copied code that never runs. look at the branches. `if (a*a + a is odd)`. when is a number times the next number odd?' },
        { who: 'patchwork', text: '…never.' },
        { who: 'mov_eax', text: 'an **opaque predicate**. a condition whose answer is fixed, written so that you can’t see it. the obfuscator hangs fake code on the side that never runs, and you waste your day reading it.' },
        { who: 'mov_eax', text: 'you got that one in your head. you won’t get all of them, and guessing is how keygens break. we let a solver prove each branch. and careful: one branch in there looks fake and is not.' },
      ],
    },
    {
      kind: 'read',
      title: 'What an opaque predicate is',
      tldr: 'A condition that is always true or always false, hidden behind arithmetic. Its dead side is filled with believable fake code.',
      body: `
An obfuscator that adds **bogus control flow** takes a straight piece of code and puts conditions into it:

${code(`
before:                 after:
   A                       A
   B                       if (something always false)  fake code that changes h
                           B
`)}

The condition is built from the program's own values, so you cannot spot it by a constant. It only has to be something the author knows and the reader does not. Favourites come from number theory:

- \`x * (x + 1)\` is always even. Of two neighbours, one is even.
- a square is 0, 1 or 4 modulo 8. So \`7*y*y - 1\`, which is 7, 6 or 3 modulo 8, is never a square.

The open-source Obfuscator-LLVM builds its fake branches on the first of these facts.

It costs you more than time. The dead side holds code that **would change the result if it ran**. Read the function top to bottom, copy every line into a keygen, and the keygen is wrong. Decompilers suffer too: they show every fake block as real code.

So for each branch you have to decide: can it go both ways, or only one? By hand that is a new puzzle every time. An **SMT solver** answers it in a second.
`,
    },
    {
      kind: 'checklist',
      title: 'Set up',
      intro: `
On your own box. You need Python with Z3, the solver from Microsoft Research. One package.
`,
      items: [
        'I downloaded **opaque64.exe** (link at the top of this page) into my work folder',
        'I ran it once in a terminal: `opaque64.exe kestrel 11111111-22222222` prints `Invalid licence.`',
        'I installed the solver: `pip install z3-solver`, and `python -c "import z3"` gives no error',
        'I opened the program in x64dbg and, at the first stop, typed in the command bar: `setcommandline "opaque64.exe kestrel 11111111-22222222"`. (No system breakpoint in my x64dbg? Then I started it with `init "C:\\ra\\opaque64.exe", "kestrel 11111111-22222222"` instead)',
      ],
    },
    {
      kind: 'read',
      title: 'The check, as it stands',
      tldr: 'Six decisions between reading the serial and the answer. Some are real. Find out which.',
      body: `
Walk in from \`Invalid licence.\`: the reference is at \`140001127\`, the call at \`14000111E\`, the check at \`140001180\`. The start is the usual: name 3 to 32 characters, serial \`%8X-%8X\`, two numbers **a** and **b**. Then it gets strange. Decisions are marked with a number.

${code(`
1400011E9  call 1400012C0          ; h = hash of the name
1400011EE  mov  edi, eax           ; EDI = h
1400011F0  mov  ebx, [rbp-4]       ; EBX = a
1400011F3  mov  eax, ebx
1400011F5  not  eax
1400011F7  imul eax, ebx
1400011FA  test al, 1
1400011FC  je   14000120C          ; (1)
1400011FE  mov  ecx, edi
140001200  mov  edx, 5A5A5A5A
140001205  call 140001310
14000120A  mov  edi, eax           ;     h = scramble(h, 5A5A5A5A)
14000120C  mov  eax, edi
14000120E  imul eax, edi
140001211  imul eax, eax, B6DB6DB7
140001217  add  eax, DB6DB6DB
14000121C  cmp  eax, 24924925
140001221  mov  eax, 7A69C0DE
140001226  mov  r15d, 1F2E3D4C
14000122C  cmovb r15d, eax         ; (2)  k = 1F2E3D4C, or 7A69C0DE
140001230  mov  r14d, [rbp]        ; R14D = b
140001234  mov  eax, r14d
140001237  imul eax, eax
14000123A  mov  ecx, eax
14000123C  not  eax
14000123E  lea  eax, [rax+rcx*8]
140001241  mov  ecx, ebx
140001243  imul ecx, ebx
140001246  cmp  eax, ecx
140001248  jne  14000125B          ; (3)
14000124A  add  edi, 1337
140001250  mov  ecx, edi
140001252  mov  edx, ebx
140001254  call 140001310
140001259  mov  edi, eax           ;     h = scramble(h + 1337, a)
14000125B  mov  ecx, edi
14000125D  mov  edx, r15d
140001260  call 140001310          ; t = scramble(h, k)
140001265  mov  cl, 1
140001267  test cl, cl
140001269  jne  140001278          ; (4)
14000126B  mov  ecx, eax
14000126D  mov  edx, r14d
140001270  call 140001310
140001275  add  eax, 1             ;     t = scramble(t, b) + 1
140001278  cmp  ebx, eax
14000127A  jne  1400012AF          ; (5)  a != t: wrong
14000127C  imul eax, ebx, 2545F491
140001282  rol  edi, 19
140001285  add  edi, eax           ; u = a * 2545F491 + rol(h, 25)
140001287  mov  eax, r14d
14000128A  imul eax, ebx
14000128D  add  ebx, r14d
140001290  imul ebx, eax
140001293  test bl, 1
140001296  je   1400012A6          ; (6)
140001298  mov  ecx, edi
14000129A  mov  edx, 0BADC0DE
14000129F  call 140001310
1400012A4  mov  edi, eax           ;     u = scramble(u, BADC0DE)
1400012A6  xor  esi, esi
1400012A8  cmp  r14d, edi
1400012AB  sete sil                ; right if b == u
`)}

The helper at \`140001310\` is three instructions: \`rol(first, 9) ^ second\`. We call it scramble.

Four times, a branch decides whether a piece of code changes h, t or u. If you get one of the four wrong, every key you compute is wrong.
`,
    },
    {
      kind: 'quiz',
      title: 'The free one',
      question: 'Look at decision (4): `mov cl, 1` · `test cl, cl` · `jne 140001278`. Which way does it go?',
      options: [
        'It depends on the serial',
        'It always jumps: CL is 1, so `test` never sets the zero flag, and the three lines after it never run',
        'It never jumps',
        'It depends on the name',
      ],
      answer: 1,
      explain: 'No input is involved at all. This was an opaque predicate about odd squares in the source. The compiler worked out that it is always true, and left this skeleton behind. Compilers prove the easy ones for you. The others are yours.',
    },
    {
      kind: 'read',
      title: 'Ask a solver',
      tldr: 'Describe the condition with 32-bit symbols. Ask: can it be true? Can it be false? “unsat” means no input exists.',
      body: `
An **SMT solver** takes a formula with unknowns and answers one question: is there any assignment that makes it true? It answers \`sat\` and gives you an example, or \`unsat\`, which is a proof that none exists. Not "none found". None exists.

Z3 has a type made for us: **BitVec**, a value with a fixed number of bits that wraps exactly like a register. \`BitVec('a', 32)\` is "some 32-bit value, I don't know which".

Decision (1). Read the condition out of the listing: EAX = \`~a * a\`, and \`test al, 1\` / \`je\` jumps when the lowest bit is 0.

${code(starter)}

It prints:

${code(`
1400011FC je
   can be true : a=00000000
   can be false: NO
`)}

The condition can be true, and it cannot be false. So the \`je\` jumps for every a, and the four lines at \`1400011FE\` never run. Proven, for all 4,294,967,296 values, in well under a second.

The example value in the first line may differ on your machine. The solver gives you some input that works, not a special one.

Two rules that save you from wrong proofs:

- **Use the right width.** These are 32-bit registers, so 32-bit BitVecs. The same formula over whole numbers can have a different answer. You will see that happen in this mission.
- **Mind signed and unsigned.** On a BitVec, \`<\` is a signed compare. The \`b\` in \`cmovb\` and \`jb\` means below, unsigned: that is \`ULT(x, y)\`.
`,
    },
    {
      kind: 'read',
      title: 'Translate the other three',
      tldr: 'Follow the register, write the formula, ask twice.',
      body: `
You translate each condition the same way: follow the compared register backwards until you reach a, b or h.

**Decision (3)**, at \`140001248\`. EAX starts as \`b*b\` and is copied to ECX. Then \`not eax\` and \`lea eax, [rax+rcx*8]\`: that is \`~(b*b) + 8*(b*b)\`. It is compared with \`a*a\`, and \`jne\` jumps when they differ.

Side note: \`~x\` is \`-x - 1\`, so \`~x + 8x\` is \`7x - 1\`. The condition is \`7*b*b - 1 != a*a\`. You do not have to see that. Type what the instructions do and the solver does the rest.

**Decision (6)**, at \`140001296\`. EAX = \`b * a\`, EBX = \`a + b\`, then EBX = \`(a + b) * (b * a)\`. \`test bl, 1\` / \`je\` jumps when the lowest bit is 0.

**Decision (2)**, at \`14000122C\`. No jump here: \`cmovb\` is a conditional move. It copies \`7A69C0DE\` into k when the compare before it says "below". The compared value is \`h * h * B6DB6DB7 + DB6DB6DB\`, and it is below when it is less than \`24924925\`, unsigned.

Add the three to your script and run it.
`,
    },
    {
      kind: 'table',
      title: 'The verdicts',
      label: 'decision',
      intro: 'Six decisions. Use your solver output for (1), (2), (3) and (6), and your own eyes for (4) and (5).',
      rows: OPAQUE_BRANCHES.map(([addr, ins, verdict], i) => ({ label: `(${i + 1}) ${addr} ${ins}`, answer: verdict })),
      options: ['always jumps', 'depends on the input', 'never jumps'],
      hints: [
        '(5) compares the first half of your serial with a computed value. If that did not depend on the input, every serial would be right or every serial would be wrong.',
        'For (3) and (6) the solver must say that the jump condition can be true and cannot be false.',
        'For (2) the solver finds an h for both sides. A `cmovb` does not jump, so the honest answer is the one about the input.',
      ],
      win: 'Four fake decisions, two real ones. And the surprise is (2).',
    },
    {
      kind: 'read',
      title: 'The one that only looks fake',
      tldr: 'In maths a square is never 3 modulo 7. In a 32-bit register the square wraps first, and then it can be.',
      body: `
Decision (2) has every mark of an opaque predicate: a square, a strange constant, an odd compare. And the solver says it can go both ways.

First, what it computes. Multiplying by \`B6DB6DB7\` is how a compiler divides by 7 without a division: \`B6DB6DB7 * 7\` is exactly 1 modulo 2^32. The three instructions at \`140001211\` are the compiler's form of

${code(`
if ((h * h) % 7 == 3)  k = 7A69C0DE
`)}

Your solver can confirm that. Ask whether the two conditions can ever differ (add \`URem\`, the unsigned remainder, to the import line):

${code(`
x = BitVec('x', 32)
print(can(ULT(x * 0xB6DB6DB7 + 0xDB6DB6DB, 0x24924925) != (URem(x, 7) == 3)))     # None: they never differ
`)}

Now the trap. Squares of whole numbers, modulo 7, are 0, 1, 4, 2, 2, 4, 1. There is no 3. Anybody with a bit of number theory looks at \`x*x % 7 == 3\`, says "never", and deletes the line. That is who the trap is for.

But the register does not hold \`h * h\`. It holds the **low 32 bits** of it. Take h = \`10005\`:

${code(`
10005 * 10005 = 1 000A 0019        ; 33 bits. Modulo 7 this is 0, as maths promises
the register keeps  000A 0019      ; and 000A0019 modulo 7 is 3
`)}

Cutting off the top bit changed the remainder, because 2^32 is not a multiple of 7. The tricks in (1), (3) and (6) survive the wrap, because they only look at the lowest bits, and wrapping never changes those. A rule about modulo 7 does not survive it.

So decision (2) is real. For about one name in seven, k is \`7A69C0DE\`. A keygen without that line works for most names, passes your tests, ships, and gets nuked a week later when somebody's name lands on the other side.

That is why you asked the solver with 32-bit values, and why you ask at all.
`,
    },
    {
      kind: 'hex',
      title: 'See it in the debugger',
      intro: 'Set breakpoints at `1400011EE` and `140001230`. Answers in hex.',
      win: 'kestrel gets one constant and patchwork the other. The branch you were told to distrust decides a crew member’s key.',
      rounds: [
        { ask: 'Run with the name `kestrel` and stop at `1400011EE`. What is in EAX? (the hash)', answer: '237E629B', hint: 'EAX holds the return value of the hash at `1400012C0`.' },
        { ask: 'Run on to `140001230`. What is in R15D? (the constant k for kestrel)', answer: '1F2E3D4C', hint: 'The `cmovb` did not move. Look at the low half of R15.' },
        { ask: 'Restart with `setcommandline "opaque64.exe patchwork 11111111-22222222"`. What is the hash at `1400011EE`?', answer: 'B64EAB26', hint: 'Set the command line at the first stop after the restart, then run to the breakpoint.' },
        { ask: 'And R15D at `140001230`, for patchwork?', answer: '7A69C0DE', hint: 'This time the compare said "below" and the `cmovb` moved.' },
      ],
    },
    {
      kind: 'read',
      title: 'Delete what is dead',
      tldr: 'Three proven branches, three one-byte patches: the conditional jump becomes a plain jump.',
      body: `
A proof lets you do more than ignore a branch. You can remove it, and then every tool you use afterwards shows the function as it really is.

A short conditional jump is two bytes: the kind, then the distance. \`je\` is \`74\`, \`jne\` is \`75\`. A short unconditional \`jmp\` is \`EB\`, with the same distance byte. So turning "jumps when…" into "jumps" is a change of one byte:

${code(`
1400011FC   74 0E   je  14000120C     ->   EB 0E   jmp 14000120C
140001248   75 11   jne 14000125B     ->   EB 11   jmp 14000125B
140001296   74 0E   je  1400012A6     ->   EB 0E   jmp 1400012A6
`)}

In x64dbg, type in the command bar, one line at a time:

${code(`
byte:[1400011FC] = EB
byte:[140001248] = EB
byte:[140001296] = EB
`)}

Then save the result: Ctrl+P → Patch File, under a new name such as \`opaque64_clean.exe\`.

Leave decision (4) as it is or patch it the same way: it already never runs its three lines. And do not touch (2).

Test before you trust it. The clean program must still say \`Invalid licence.\` to \`kestrel 11111111-22222222\`. A patch that changes behaviour was not a proof.
`,
    },
    {
      kind: 'upload',
      title: 'Hand in the clean binary',
      intro: 'Drop your patched .exe here. patchwork checks that the three dead branches are gone and that everything real is still there.',
      accept: '.exe',
      check: checkOpaquePatch,
      hints: [
        'If the check says a branch is still conditional: the byte at that address must be `EB`. Check it in the dump with Ctrl+G.',
        'Ctrl+P only lists patches made in this session. Make the three changes, then Ctrl+P → Patch File.',
        'The file must be the whole program with only those bytes changed. If you changed the `cmovb` at `14000122C`, start again from the original.',
      ],
      win: 'Three fake decisions removed, two real ones and one cmovb untouched. The function now reads top to bottom.',
    },
    {
      kind: 'read',
      title: 'What is left',
      tldr: 'With the dead code gone, the check is five lines.',
      body: `
Cross out everything that never runs, and read again:

${code(`
h = hash(name)
k = 1F2E3D4C
if ((h * h) % 7 == 3)  k = 7A69C0DE       ; the square is cut to 32 bits first
a must equal  rol(h, 9) ^ k               ; scramble(h, k)
b must equal  a * 2545F491 + rol(h, 25)
`)}

Nothing to invert this time: both halves of the serial are computed straight from the name. The whole difficulty of this program was knowing which lines count.

The hash at \`1400012C0\`:

${code(`
1400012CF  mov  eax, 1509          ; h starts here
1400012E0  mov  r8d, eax
1400012E3  shl  r8d, 5
1400012E7  add  r8d, eax           ; h * 33
1400012EA  movzx eax, dl           ; the character
1400012ED  xor  eax, r8d           ; h = (h * 33) ^ c
1400012F0  movzx edx, byte [rcx]
1400012F3  add  rcx, 1
1400012F7  test dl, dl
1400012F9  jne  1400012E0
`)}

Your test values: the hash of \`kestrel\` is \`237E629B\` and the hash of \`patchwork\` is \`B64EAB26\`. You read both in the debugger.
`,
    },
    {
      kind: 'serial',
      title: 'Keys for the crew',
      intro: 'Write the keygen and make a serial for each name: `XXXXXXXX-XXXXXXXX`.',
      names: ['kestrel', 'mov_eax', 'patchwork'],
      serialFor: opaqueSerial,
      ignoreCase: true,
      hints: [
        'Test with `abc` first: the right serial is `0DE62F5B-4121A153`. The real program accepts it.',
        'If only patchwork is refused, your keygen is missing decision (2). In Python: `if ((h * h) & 0xFFFFFFFF) % 7 == 3: k = 0x7A69C0DE`. The `& 0xFFFFFFFF` must come before the `% 7`.',
        '`a = rol(h, 9) ^ k` and `b = (a * 0x2545F491 + rol(h, 25)) & 0xFFFFFFFF`, with `rol = lambda v, n: ((v << n) | (v >> (32 - n))) & 0xFFFFFFFF`.',
      ],
      win: 'All three accepted, patchwork included. A keygen that trusted the maths would have gone out broken.',
    },
    {
      kind: 'read',
      title: 'What you can do now',
      tldr: 'Turn a branch into a formula, let a solver prove which way it goes, and patch out what is dead.',
      body: `
Same method on any target:

- **Find the decisions**: conditional jumps, and conditional moves and sets, which decide without jumping.
- **Translate each condition** to a formula over the inputs, with the register width the code uses.
- **Ask both ways.** One \`unsat\` means the decision is fixed. Two \`sat\` mean it is real, whatever it looks like.
- **Patch the fixed ones** and test that the program still behaves the same.

And where it ends:

**Width and signedness are yours to get right.** The solver proves what you typed. A formula over whole numbers, or a signed compare where the code has an unsigned one, gives you a confident wrong answer.

**Some conditions are slow.** Multiplying two unknowns is hard for a solver. Ours took a second because they are small. When a query runs for minutes, the usual trick is the one you saw in (1), (3) and (6): ask only about the bits the test looks at.

**Not every opaque predicate is arithmetic.** Some compare two pointers that the author knows are different, or read a global that is set once at start. A solver that only sees the branch cannot prove those. You need to know where the values come from, and that is a job for the tracing tools of Act 3.

You translated the conditions by hand here, because there were four. Tools that lift machine code to solver formulas on their own exist, and they are what you reach for when a function has four hundred. Now you know what they do, and how to check them when they are wrong.
`,
    },
  ],
}
