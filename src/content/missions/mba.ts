// Act 4, mission "Arithmetic that lies", on mbacheck64.exe.
// Every address, value and serial in this text is proven by targets/solutions/test_mbacheck64.py and by a
// run of the probe script in x64dbg; tests/missions.test.ts pins the ones the app checks.
import probeScript from '../../../targets/solutions/mbacheck64_probe.txt?raw'
import starter from '../../../targets/solutions/mba_simplify_starter.py?raw'
import { mbaSerial } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

/** the four calls in the check: address of the call, the function it calls, what the function really computes */
export const MBA_CALLS: [string, string, string][] = [
  ['1400011E7', '1400012D0', 'x + y'],
  ['1400011F3', '140001280', 'x ^ y'],
  ['140001204', '140001350', 'x - y'],
  ['14000120D', '140001310', 'x + 2*y + 1337h'],
]

export const mba: Mission = {
  id: 'm05',
  title: 'Arithmetic that lies',
  target: 'BlinkVault 1.5 (Blinksoft)',
  binary: 'mbacheck64.exe',
  minutes: 60,
  xp: 700,
  skills: ['MBA', 'black-box probing', 'x64dbg scripts'],
  brief: 'Mixed boolean-arithmetic turns x + y into twenty instructions of nonsense. Four probes per function turn it back.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Twenty instructions for a plus',
      lines: [
        { who: 'kestrel', text: 'target: **BlinkVault 1.5**. name and serial, plain x64, no packer.' },
        { who: 'patchwork', text: 'i found the check in two minutes. then i lost an hour. it calls four small functions and every one is a wall of `and`, `or`, `xor`, `not` and `lea`. no loops, no jumps. i can read every line and i still can’t say what one of them computes.' },
        { who: 'mov_eax', text: 'mixed boolean-arithmetic. MBA. you take `x + y` and rewrite it as a sum of bitwise terms that cancel out. the result is the same for every input. the code is not.' },
        { who: 'patchwork', text: 'so i simplify it by hand?' },
        { who: 'mov_eax', text: 'you could, for a day. or you stop reading the function and start asking it questions. this kind of MBA has a weakness: four answers tell you everything.' },
      ],
    },
    {
      kind: 'read',
      title: 'What MBA is',
      tldr: 'A sum of bitwise terms with number factors. It computes something simple and looks like nothing.',
      body: `
Two families of operations live in a CPU. **Arithmetic**: add, subtract, multiply. **Bitwise** (also called boolean): and, or, xor, not. Each family has its own rules for simplifying, and the rules of one do not work on the other. Mix them and nothing simplifies any more, for people or for tools. That mix is **mixed boolean-arithmetic**.

The best-known identity:

${code(`
x + y  =  (x ^ y) + 2 * (x & y)
`)}

It is how addition works in hardware. \`x ^ y\` adds each pair of bits without the carry. \`x & y\` has a 1 exactly where a carry is born, and a carry counts double, because it moves one place to the left.

Try it with 5 and 3: \`5 ^ 3 = 6\`, \`5 & 3 = 1\`, and \`6 + 2 * 1 = 8\`.

A second one: \`x + y = (x | y) + (x & y)\`. With 5 and 3: \`7 + 1 = 8\`.

An obfuscator does not stop at one identity. It adds terms that cancel each other, picks odd factors, and gives you this for a simple plus:

${code(`
6*(x & y) - x - 3*(x ^ y) + 5*(x | y) - 8*y + 7*(~x & y)
`)}

That line is in the program you are about to open. It is \`x + y\`, for every x and y.

This kind, a **sum of bitwise terms, each with a constant factor**, is called a **linear MBA**. Remember the word **linear**. The method of this mission works on linear MBA only, and at the end you will see how to notice when you are outside it.
`,
    },
    {
      kind: 'checklist',
      title: 'Set up',
      intro: `
On your own box. Set the command line at the very first stop after loading, and again after every restart.
`,
      items: [
        'I downloaded **mbacheck64.exe** (link at the top of this page) into my work folder',
        'I ran it once in a terminal: `mbacheck64.exe kestrel 11111111-22222222` prints `Invalid licence.`',
        'I opened it in x64dbg and, at the first stop, typed in the command bar: `setcommandline "mbacheck64.exe kestrel 11111111-22222222"`. (No system breakpoint in my x64dbg? Then I started it with `init "C:\\ra\\mbacheck64.exe", "kestrel 11111111-22222222"` instead)',
      ],
    },
    {
      kind: 'read',
      title: 'The check',
      tldr: 'The check at 140001180 is short and honest. It calls a hash and then four small functions, and compares twice.',
      body: `
Walk in from the string \`Invalid licence.\`. The reference is at \`140001127\`, the call to the check is at \`14000111E\`, and the check starts at \`140001180\`.

The first part is plain: the name must have 3 to 32 characters, the serial 17, and the serial is read with the format \`%8X-%8X%c\`: two hex numbers. Call them **a** and **b**. Then:

${code(`
1400011D6  mov  rcx, rdi
1400011D9  call 140001230          ; h = hash of the name
1400011DE  mov  edi, eax           ; EDI = h
1400011E0  mov  ebx, [rbp-4]       ; EBX = a
1400011E3  mov  ecx, ebx
1400011E5  mov  edx, eax
1400011E7  call 1400012D0          ; ?(a, h)
1400011EC  mov  edx, edi
1400011EE  rol  edx, 7
1400011F1  mov  ecx, eax
1400011F3  call 140001280          ; ?(result, rol(h, 7))
1400011F8  cmp  eax, 0DEFACED
1400011FD  jne  14000121D          ; wrong
1400011FF  mov  ecx, [rbp]         ; ECX = b
140001202  mov  edx, ebx           ; EDX = a
140001204  call 140001350          ; ?(b, a)
140001209  mov  ecx, eax
14000120B  mov  edx, edi
14000120D  call 140001310          ; ?(result, h)
140001212  xor  esi, esi
140001214  cmp  eax, 5EC0DE42
140001219  sete sil                ; right if equal
`)}

The structure is clear. Two unknown functions are applied to a and h, and the result must be \`0DEFACED\`. Two more are applied to b, a and h, and the result must be \`5EC0DE42\`. Each function takes two 32-bit values, in ECX and EDX, and returns one in EAX.

The hash at \`140001230\` is an ordinary loop. You will read it later. The problem is the four functions.
`,
    },
    {
      kind: 'read',
      title: 'One of the four',
      tldr: 'No loop, no jump, no memory. Only bitwise operations, small multiplications and additions on the two inputs.',
      body: `
This is the whole function at \`1400012D0\`. ECX is x, EDX is y.

${code(`
1400012D4  mov  eax, edx
1400012D6  and  eax, ecx           ; x & y
1400012D8  add  eax, eax
1400012DA  lea  eax, [rax+rax*2]   ; 6 * (x & y)
1400012DD  mov  r8d, edx
1400012E0  xor  r8d, ecx           ; x ^ y
1400012E3  lea  r8d, [r8+r8*2]     ; 3 * (x ^ y)
1400012E7  mov  r9d, edx
1400012EA  or   r9d, ecx           ; x | y
1400012ED  lea  r9d, [r9+r9*4]     ; 5 * (x | y)
1400012F1  mov  r10d, ecx          ; keep x
1400012F4  not  ecx
1400012F6  and  ecx, edx           ; ~x & y
1400012F8  lea  edx, [r10+rdx*8]   ; x + 8*y
1400012FC  sub  eax, edx
1400012FE  sub  eax, r8d
140001301  add  eax, r9d
140001304  lea  eax, [rax+rcx*8]
140001307  sub  eax, ecx           ; + 8*(~x & y) - (~x & y)
140001309  pop  rbp
14000130A  ret
`)}

Written as one line: \`6*(x & y) - x - 8*y - 3*(x ^ y) + 5*(x | y) + 7*(~x & y)\`.

Learn the look. This is how you spot MBA in any target:

- the function only uses its inputs: no memory, no calls, no loop
- bitwise instructions (\`and\`, \`or\`, \`xor\`, \`not\`) are mixed with \`lea\`, \`add\`, \`sub\`, \`shl\`
- \`lea\` is used as a small multiplication: \`[rax+rax*2]\` is times 3, \`[r9+r9*4]\` is times 5

The compiler did not remove any of it. A compiler simplifies arithmetic well and bitwise logic well, and the mix badly. That is why MBA survives optimisation.
`,
    },
    {
      kind: 'quiz',
      title: 'Why not just read it?',
      question: 'You have the one-line formula of the function at `1400012D0`. Why is that not the end of the job?',
      options: [
        'Because the formula is wrong: the disassembler cannot be trusted on `lea`',
        'Because it is correct but tells you nothing: to invert the check you need the simple operation it equals',
        'Because the function changes its code while it runs',
        'Because bitwise operations cannot be written in Python',
      ],
      answer: 1,
      explain: 'A keygen has to run the check backwards. You can undo a plus or an xor in one step. You cannot undo six mixed terms in one step, until you know they are a plus.',
    },
    {
      kind: 'read',
      title: 'The weakness',
      tldr: 'Every linear MBA of x and y equals K + cx·x + cy·y + cxy·(x & y). Four unknown numbers, so four questions.',
      body: `
Look at one bitwise term, for example \`x | y\`. It handles every bit position on its own: bit 7 of the result depends on bit 7 of x and bit 7 of y, and on nothing else. So a bitwise term is one tiny function of two bits, run 32 times side by side.

A function of two bits has only four possible inputs. And every such function, all 16 of them, can be written with plain arithmetic as

${code(`
a + b*x + c*y + d*x*y          (x and y are single bits here)
`)}

For example, for single bits: \`x | y = x + y - x*y\`, \`x ^ y = x + y - 2*x*y\`, \`~x & y = y - x*y\`. And for single bits, \`x*y\` is the same as \`x & y\`.

Now put the 32 bit positions back together. The parts \`b*x\` add up to b times the whole number x. The parts \`d*x*y\` add up to d times \`x & y\`. The parts \`a\` add up to a constant. So every bitwise term, on full 32-bit numbers, is

${code(`
(a constant) + b*x + c*y + d*(x & y)
`)}

A linear MBA is a sum of such terms with factors. So the whole function, however many terms it has, collapses to the same four-part shape:

${code(`
f(x, y) = K + cx*x + cy*y + cxy*(x & y)          (all modulo 2^32)
`)}

Four unknown numbers: K, cx, cy, cxy. You get them with four questions, and the best inputs are 0 and 1:

${code(`
f(0, 0) = K
f(1, 0) = K + cx
f(0, 1) = K + cy
f(1, 1) = K + cx + cy + cxy
`)}

That is the method. Don't read the function. Call it four times.

The observation about truth tables was published by Zhou, Main, Gu and Johnson in 2007, the people who introduced MBA obfuscation. That 0 and 1 are enough on full-size numbers was proven in 2022 by Reichenwallner and Meerwald-Stadler, in the paper for their tool **SiMBA**. The paper lists their employer as Denuvo.
`,
    },
    {
      kind: 'hex',
      title: 'By hand, once',
      intro: 'Take the formula of `1400012D0`: `6*(x & y) - x - 8*y - 3*(x ^ y) + 5*(x | y) + 7*(~x & y)`. Work out the probes on paper. Answers in hex.',
      win: 'K = 0, cx = 1, cy = 1, cxy = 2 - 0 - 1 - 1 = 0. The function is `x + y`. Six terms, and four questions were enough.',
      rounds: [
        { ask: 'f(0, 0)?', answer: '0', hint: 'Every term is 0 when x and y are 0. Note `~x & y`: `~0` is all ones, but `& 0` clears it.' },
        { ask: 'f(1, 0)?', answer: '1', hint: '`x & y = 0`, `x ^ y = 1`, `x | y = 1`, `~x & y = 0`. So `0 - 1 - 0 - 3 + 5 + 0`.' },
        { ask: 'f(0, 1)?', answer: '1', hint: '`x & y = 0`, `x ^ y = 1`, `x | y = 1`, `~x & y = 1`. So `0 - 0 - 8 - 3 + 5 + 7`.' },
        { ask: 'f(1, 1)?', answer: '2', hint: '`x & y = 1`, `x ^ y = 0`, `x | y = 1`, `~x & y = 0`. So `6 - 1 - 8 - 0 + 5 + 0`.' },
      ],
    },
    {
      kind: 'read',
      title: 'Let the debugger ask',
      tldr: 'A script puts 0 and 1 into ECX and EDX, steps over the call, logs EAX, and moves back to the call.',
      body: `
You had the formula for that one because you read twenty instructions. You do not need to. The debugger can call the function for you: put the inputs into the registers, step over the \`call\`, read EAX, and set the instruction pointer back onto the \`call\`.

By hand, stopped at \`1400011E7\`, that is: type \`rcx = 1\`, \`rdx = 0\`, press F8, read RAX, then type \`cip = 1400011E7\`. Four times per function, for four functions. So here is a script that does all of it, with one extra input pair as a check:

${code(probeScript)}

Two things to steal for your own scripts:

- \`call probe\` and \`ret\` work in x64dbg scripts like in assembly: a label you can jump into and come back from.
- The \`bc\` at the top deletes all breakpoints. It is there for a reason. If a breakpoint sits on the \`call\` and you move \`cip\` onto it, the next step over does not run the call: the debugger reports the breakpoint first and stops. The script would then log an old EAX, and every second answer would be wrong.

This only works because the four functions are **pure**: they read ECX and EDX, write EAX, and touch nothing else. You saw that in the listing. Never do this with a function that writes memory or calls the system.

Save the script as a text file, for example \`C:\\ra\\mba_probe.txt\`. Then:

- restart, set the command line, and run until you stop at \`1400011E7\` (a breakpoint there is fine)
- type in the command bar: \`scriptexec "C:\\ra\\mba_probe.txt"\`
- open the Log tab

The first block must read:

${code(`
call at 00000001400011E7
  f(0, 0) = 0
  f(0, 1) = 1
  f(1, 0) = 1
  f(1, 1) = 2
  f(12345678, 9ABCDEF0) = ACF13568
`)}

The same four values you worked out on paper. And \`12345678 + 9ABCDEF0 = ACF13568\`.
`,
    },
    {
      kind: 'hex',
      title: 'Read your log',
      intro: 'Run the script on your machine and answer from the Log tab. All answers in hex.',
      win: 'Twenty probes, no instruction read. Now turn the numbers into formulas.',
      rounds: [
        { ask: 'Before you run the script: stopped at `1400011E7`, what is in EDX? (the hash of `kestrel`)', answer: 'EFE545E2', hint: 'The check moved the return value of `140001230` into EDX at `1400011E5`. Read RDX in the register pane.' },
        { ask: 'The call at `1400011F3`: what is f(1, 1)?', answer: '0', hint: 'Second block of the log, fourth line.' },
        { ask: 'The call at `140001204`: what is f(0, 1)?', answer: 'FFFFFFFF', hint: 'Third block, second line. All ones is -1.' },
        { ask: 'The call at `14000120D`: what is f(0, 0)?', answer: '1337', hint: 'Fourth block, first line. This one has a constant.' },
      ],
    },
    {
      kind: 'read',
      title: 'From four numbers to a formula',
      tldr: 'Solve for K, cx, cy, cxy. Then test the formula on the fifth probe.',
      body: `
The arithmetic is three subtractions. A starter:

${code(starter)}

Finish the two TODO lines from the four equations. For the first function, \`python mba_simplify_starter.py 0 1 1 2\` must print

${code(`
f(x, y) = 1*x + 1*y + 0*(x & y) + 0x0
`)}

Three shapes come up all the time. Learn to see them:

${code(`
cx  cy  cxy
 1   1    0     x + y
 1   1   -2     x ^ y        because x + y = (x ^ y) + 2*(x & y)
 1   1   -1     x | y        because x + y = (x | y) + (x & y)
 1  -1    0     x - y
`)}

**Then check.** The four probes always give you some formula, also when the function is not a linear MBA at all. That is what the fifth probe is for. Put \`12345678\` and \`9ABCDEF0\` into your formula. If your result is not the value from the log, the function is not what you think, and you must not use the formula.
`,
    },
    {
      kind: 'table',
      title: 'Name the four functions',
      label: 'call · function',
      intro: 'Use your log and your simplifier. For each call in the check, pick what the function really computes.',
      rows: MBA_CALLS.map(([site, fn, what]) => ({ label: `${site} · ${fn}`, answer: what })),
      options: ['x & y', 'x + 2*y + 1337h', 'x + y', 'x - y', 'x ^ y', 'x | y', 'y - x', '2*x + y + 1337h'],
      hints: [
        'The call at `1400011F3` logs 0, 1, 1, 0. So K = 0, cx = 1, cy = 1 and cxy = 0 - 0 - 1 - 1 = -2.',
        'The call at `140001204` logs 0, FFFFFFFF, 1, 0. f(0, 1) is the one with y, so cy = -1 and cx = 1.',
        'The call at `14000120D` logs 1337, 1339, 1338, 133A. f(0, 1) - K = 2, so the factor 2 belongs to y.',
      ],
      win: 'Four walls of bit operations: a plus, an xor, a minus, and one small line with a constant.',
    },
    {
      kind: 'quiz',
      title: 'The check, in plain words',
      question: 'Put the names into the check. ECX is the first input and EDX the second. The call at `140001204` gets b and a, the call at `14000120D` gets that result and h. What is the second condition?',
      options: [
        '`(a - b) + 2*h + 1337h == 5EC0DE42h`',
        '`(b - a) + 2*h + 1337h == 5EC0DE42h`',
        '`(b ^ a) + 2*h + 1337h == 5EC0DE42h`',
        '`2*(b - a) + h + 1337h == 5EC0DE42h`',
      ],
      answer: 1,
      explain: 'At `1400011FF` ECX gets b and at `140001202` EDX gets a, so the minus function returns b - a. That goes into ECX for the last call, with h in EDX, and the last function is x + 2*y + 1337h.',
    },
    {
      kind: 'read',
      title: 'The keygen',
      tldr: 'Two plain conditions, each with one unknown. Undo them from the outside in.',
      body: `
The whole check now:

${code(`
h = hash(name)
(a + h) ^ rol(h, 7)        == 0DEFACED
(b - a) + 2*h + 1337       == 5EC0DE42
`)}

The first line has only a in it. Undo the xor, then undo the plus:

${code(`
a = (0DEFACED ^ rol(h, 7)) - h
`)}

With a known, the second line gives b:

${code(`
b = 5EC0DE42 - 1337 - 2*h + a
`)}

Everything is modulo 2^32: in Python, put \`& 0xFFFFFFFF\` after each line.

What is left is the hash at \`140001230\`. It is a normal loop:

${code(`
14000123F  mov  eax, 811C9DC5      ; h starts here
140001250  movzx edx, dl           ; the character
140001253  xor  edx, eax
140001255  rol  edx, 0B
140001258  imul eax, edx, 1000193
14000125E  add  eax, 9E37
140001263  movzx edx, byte [rcx]   ; next character
140001266  add  rcx, 1
14000126A  test dl, dl
14000126C  jne  140001250
`)}

Per character: \`h = rol(h ^ c, 11) * 1000193h + 9E37h\`. You have a test value: for \`kestrel\` it must give \`EFE545E2\`, the number you read in EDX.
`,
    },
    {
      kind: 'serial',
      title: 'Keys for the crew',
      intro: 'Write the keygen and make a serial for each name: `XXXXXXXX-XXXXXXXX`.',
      names: ['kestrel', 'mov_eax', 'patchwork'],
      serialFor: mbaSerial,
      ignoreCase: true,
      hints: [
        'Test with `abc` first: the right serial is `FD73593E-0B9373D3`. The real program accepts it.',
        'The hash in Python, per byte c of the name: `h = (rol(h ^ c, 11) * 0x1000193 + 0x9E37) & 0xFFFFFFFF`, starting from `0x811C9DC5`, with `rol = lambda v, n: ((v << n) | (v >> (32 - n))) & 0xFFFFFFFF`.',
        'First half: `a = ((0x0DEFACED ^ rol(h, 7)) - h) & 0xFFFFFFFF`. Second half: `b = (0x5EC0DE42 - 0x1337 - 2*h + a) & 0xFFFFFFFF`.',
      ],
      win: 'All three accepted. You never simplified a single term by hand.',
    },
    {
      kind: 'read',
      title: 'Where this stops working',
      tldr: 'Four probes solve linear MBA of two inputs. The fifth probe tells you when you are outside that.',
      body: `
Know where this ends. Used on the wrong thing, the method fails and does not tell you.

**It works** when the function is a sum of bitwise terms of its inputs, each with a constant factor. For three inputs the shape has eight unknowns (1, x, y, z, x&y, x&z, y&z, x&y&z) and you need eight probes. For n inputs it is 2^n.

**It does not work** in two cases, and both are easy to build:

- **A product of bitwise terms.** \`(x & y) * (x | y)\` is not linear. The four probes still give you numbers and a formula. The formula is wrong.
- **A constant inside a bitwise term.** \`(x ^ 55h) + y\` hides a constant where the bit positions are not all treated the same.

In both cases the fifth probe shows it: the formula and the program disagree on \`12345678, 9ABCDEF0\`. One check is not a proof, so use a few random pairs when it matters. That is the habit to keep: **a formula you got from probing is a guess until you have tested it on inputs you did not use to make it.**

For the cases beyond this mission there are tools, and now you know what they do inside:

- **SiMBA** simplifies linear MBA with any number of variables, by the truth-table idea you just used. It is a Python program, public on GitHub.
- **GAMBA**, by the same authors, extends it to nonlinear MBA.
- A **solver** can prove that two formulas are equal for every input, where you only tested a few. You used one in **Opaque**. Same call, other question.

What made this possible: the function was pure, and you could call it as often as you liked. An obfuscator can hide what code does. It cannot stop the code from answering.
`,
    },
  ],
}
