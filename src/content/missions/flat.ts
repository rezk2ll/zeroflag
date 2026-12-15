// Act 4, mission "Flattened", on flat64.exe.
// Every address, state, count and serial in this text is proven by targets/solutions/test_flat64.py against
// three traces that x64dbg logged on the shipped binary; tests/missions.test.ts pins the ones the app checks.
import traceScript from '../../../targets/solutions/flat64_trace.txt?raw'
import starter from '../../../targets/solutions/flat64_graph_starter.py?raw'
import { flatSerial } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

/** the eleven blocks of the flattened function: address, state, what the block does */
export const FLAT_BLOCKS: [string, string, string][] = [
  ['1400012FA', 'A47C21E6', 'even position: h ^= h >> 13'],
  ['14000130F', 'E60B7A91', 'compare the first half of the serial'],
  ['14000132F', '6B1F0C3A', 'start: h = 2F6B8A91, i = 0'],
  ['140001343', 'C3A05F17', 'mix one character into h'],
  ['140001368', '38D16E0F', 'result = 1'],
  ['140001378', '09F3D45B', 'i = i + 1'],
  ['140001387', '1D94E7B2', 'loop test: is i below the length?'],
  ['140001399', '7F25C8D4', 'compare the second half of the serial'],
  ['1400013B6', '52E8B90D', 'odd position: h = rol(h, 5) + i'],
  ['1400013D0', '94B2A3C8', 'result = 0'],
  ['1400013DB', 'D17E4F63', 'return'],
]

export const flat: Mission = {
  id: 'm04',
  title: 'Flattened',
  target: 'BlinkVault 1.4 (Blinksoft)',
  binary: 'flat64.exe',
  minutes: 75,
  xp: 800,
  skills: ['control-flow flattening', 'block tracing', 'CFG recovery'],
  brief: 'Every block of the function hangs off one big switch. Trace the blocks, rebuild the real control flow with a script, and read the loop that was hidden.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'A function with no shape',
      lines: [
        { who: 'kestrel', text: 'target: **BlinkVault 1.4**. same vendor, new trick.' },
        { who: 'patchwork', text: 'the check function is one loop. inside the loop: a pile of compares against huge numbers, then eleven little pieces of code that all jump back to the top. i can’t find the loop over the name. i can’t find an if. it has no shape.' },
        { who: 'mov_eax', text: 'control-flow flattening. the obfuscator cut the function into its blocks and removed every direct jump between them. a variable holds “which block is next”, and a dispatcher at the top sends you there.' },
        { who: 'patchwork', text: 'so the loop is still in there.' },
        { who: 'mov_eax', text: 'every block is still in there, untouched. only the arrows between them are gone. we get the arrows back by watching the program run.' },
      ],
    },
    {
      kind: 'read',
      title: 'What flattening does',
      tldr: 'Blocks stay, arrows go. A state variable and a dispatcher replace every jump between blocks.',
      body: `
A function is made of **basic blocks**: straight pieces of code with one entry and one exit. The jumps between them give the function its shape: a loop, an if, an early return. That shape is what you read first, in any disassembler.

Flattening destroys the shape and keeps the blocks:

${code(`
before:                     after:

   start                      state = S_start
     |                        loop:
     v                          switch (state)
   test ----> after               S_start: ...; state = S_test
     |  ^                         S_test:  state = cond ? S_body : S_after
     v  |                         S_body:  ...; state = S_test
   body-+                         S_after: ...
`)}

Every block now does its work, writes the number of the next block into the state variable, and jumps back to the dispatcher. A block that ended in a conditional jump now chooses between two numbers. In the graph view of a disassembler, every block has the same parent and the same child. That flat picture gives the technique its name.

The open-source Obfuscator-LLVM has a pass that does this (\`-fla\`), and commercial protectors do it too.

What is **not** changed matters more: the code inside the blocks. The arithmetic, the compares and the constants are all there, as plain x64. If you can put the arrows back, you can read the function again.
`,
    },
    {
      kind: 'checklist',
      title: 'Set up',
      intro: `
On your own box. Set the command line at the very first stop after loading, and again after every restart.
`,
      items: [
        'I downloaded **flat64.exe** (link at the top of this page) into my work folder',
        'I ran it once in a terminal: `flat64.exe kestrel 11111111-22222222` prints `Invalid licence.`',
        'I opened it in x64dbg and, at the first stop, typed in the command bar: `setcommandline "flat64.exe kestrel 11111111-22222222"`. (No system breakpoint in my x64dbg? Then I started it with `init "C:\\ra\\flat64.exe", "kestrel 11111111-22222222"` instead)',
      ],
    },
    {
      kind: 'read',
      title: 'The dispatcher',
      tldr: 'The state lives at [rbp+4] and in R15D. A tree of compares finds the block for it.',
      body: `
Walk in from \`Invalid licence.\`: reference at \`140001127\`, call at \`14000111E\`, check at \`140001180\`. The check reads the serial as two hex numbers a and b, and calls \`140001200\` at \`1400011E9\` with the name in RCX, its length in EDX, a in R8D and b in R9D.

\`140001200\` is the flattened function. Its top:

${code(`
14000120C  xor  r10d, r10d
14000120F  mov  r15d, 6B1F0C3A        ; the first state
140001215  mov  r11d, 0A47C21E6       ; four state numbers, kept in registers for later
14000121B  mov  esi, 7F25C8D4
140001220  mov  edi, 0C3A05F17
140001225  mov  ebx, 38D16E0F
14000122A  xor  r14d, r14d
14000122D  xor  eax, eax
140001230  mov  [rbp+4], r15d         ; store the state            <- every block jumps here
140001234  mov  r15d, [rbp+4]         ; and load it again
140001238  cmp  r15d, 9F3D45A
14000123F  jle  140001280
140001241  cmp  r15d, 52E8B90C
140001248  jg   1400012B0
14000124A  cmp  r15d, 9F3D45B
140001251  je   140001378             ; state 09F3D45B -> block 140001378
140001257  cmp  r15d, 1D94E7B2
14000125E  je   140001387             ; state 1D94E7B2 -> block 140001387
140001264  cmp  r15d, 38D16E0F
14000126B  jne  140001234
14000126D  jmp  140001368             ; state 38D16E0F -> block 140001368
   ...                                ; three more groups like this one, up to 1400012F4
`)}

This is a \`switch\` over eleven scattered numbers. The compiler turned it into a search tree: first "is the state above or below this value?", then, in the right group, a few tests for "equal". The first compares use \`jle\` and \`jg\`, which are signed, so a state like \`C3A05F17\` counts as a negative number.

You could decode the whole tree by hand. Don't. Two facts are enough:

- **the state is in R15D when a block starts**, because the last thing the dispatcher did was compare R15D with that block's number
- **every block ends with a jump back** to the dispatcher, almost always to \`140001230\`, so the blocks are easy to find: a new one starts after each of those jumps. (One block jumps to \`14000122D\`, two instructions earlier, and the last block returns.)
`,
    },
    {
      kind: 'read',
      title: 'The blocks',
      tldr: 'Eleven blocks. Each puts the next state into R15D: one constant, or a cmov between two.',
      body: `
Scroll down from \`1400012FA\` and look at how blocks end. A block with one way out:

${code(`
140001378  add  r14d, 1
14000137C  mov  r15d, 1D94E7B2        ; next state
140001382  jmp  140001230
`)}

A block with two ways out. This is what is left of an \`if\`:

${code(`
140001387  cmp  r14d, edx
14000138A  mov  r15d, 0E60B7A91       ; next state if not below
140001390  cmovb r15d, edi            ; next state if below: EDI, loaded with C3A05F17 at the top
140001394  jmp  140001230
`)}

Look at the \`cmovb r15d, edi\`. One of the two state numbers is not in the block at all. It sits in a register since the start of the function. A script that only searches each block for \`mov r15d, constant\` would miss it. This is the reason we do not rebuild this function by pattern matching.

The eleven block starts:

${code(`
1400012FA   14000130F   14000132F   140001343   140001368   140001378
140001387   140001399   1400013B6   1400013D0   1400013DB
`)}

The first one, \`1400012FA\`, is reached by falling out of the last compare of the dispatcher, not by a jump. The last one, \`1400013DB\`, restores the registers and returns.
`,
    },
    {
      kind: 'quiz',
      title: 'Where to listen',
      question: 'You want a log of which blocks run, in order, with their state numbers. Where do the logging breakpoints go?',
      options: [
        'One on every `cmp r15d, …` of the dispatcher',
        'One on the start of each of the eleven blocks, logging R15D',
        'One on the `ret` at the end',
        'One on `140001200`, the start of the function',
      ],
      answer: 1,
      explain: 'Each run of a block passes its first instruction exactly once, and R15D still holds the state that selected it. Eleven breakpoints give you the order of the blocks and the state-to-block table at the same time.',
    },
    {
      kind: 'read',
      title: 'Trace the blocks',
      tldr: 'A script sets eleven logging breakpoints. One run prints the path through the function.',
      body: `
${code(traceScript)}

A note on the variable name: with \`$b\` in place of \`$blk\` this script stops with an error at its first line. \`$blk\` works.

Save it as a text file, for example \`C:\\ra\\flat_trace.txt\`. Then:

- restart, set the command line, put a breakpoint on \`140001200\` and run until you stop there
- type in the command bar: \`scriptexec "C:\\ra\\flat_trace.txt"\`
- press F9 and open the Log tab

The log starts like this:

${code(`
state=6B1F0C3A block=000000014000132F
state=1D94E7B2 block=0000000140001387
state=C3A05F17 block=0000000140001343
state=A47C21E6 block=00000001400012FA
state=9F3D45B block=0000000140001378
state=1D94E7B2 block=0000000140001387
state=C3A05F17 block=0000000140001343
state=52E8B90D block=00000001400013B6
state=9F3D45B block=0000000140001378
…
`)}

Look at the rhythm. After the first line, four blocks repeat: \`…387\`, \`…343\`, then \`…2FA\` or \`…3B6\` in turn, then \`…378\`. That is a loop with an if inside it, and the if alternates. The shape of the function is back, and you have not read a single block yet.

Copy the lines into a text file, for example \`trace_bad.txt\`. You need them in a minute.
`,
    },
    {
      kind: 'hex',
      title: 'Read your trace',
      intro: 'From the run with `kestrel 11111111-22222222`.',
      win: 'One line for the start, four per character of the name, and four at the end.',
      rounds: [
        { ask: 'How many `state=` lines does the log have? (a decimal number)', answer: '33', hint: '`kestrel` has 7 characters: 1 + 7 × 4 + 4.' },
        { ask: 'Which block runs for state `1D94E7B2`? (its address)', answer: '140001387', hint: 'The second line of the log.' },
        { ask: 'What is the last state in the log?', answer: 'D17E4F63', hint: 'The block at `1400013DB`, the one with the `ret`.' },
        { ask: 'Which state comes right before that one, in this run?', answer: '94B2A3C8', hint: 'The block at `1400013D0`. Keep it in mind: this run was a wrong serial.' },
      ],
    },
    {
      kind: 'read',
      title: 'From a trace to a graph',
      tldr: 'Two neighbours in the trace are one arrow of the real control flow. Collect the arrows.',
      body: `
The trace is one path. The control-flow graph is all the arrows. Each pair of lines that follow each other in the log is one arrow: "after state X came state Y". Collect the different pairs, and you have the part of the graph that this run used.

A starter:

${code(starter)}

Finish the TODO and run it on your trace. It must print:

${code(`
6B1F0C3A  block 14000132F  ->  1D94E7B2
1D94E7B2  block 140001387  ->  C3A05F17, E60B7A91
C3A05F17  block 140001343  ->  A47C21E6, 52E8B90D
A47C21E6  block 1400012FA  ->  09F3D45B
09F3D45B  block 140001378  ->  1D94E7B2
52E8B90D  block 1400013B6  ->  09F3D45B
E60B7A91  block 14000130F  ->  94B2A3C8
94B2A3C8  block 1400013D0  ->  D17E4F63
D17E4F63  block 1400013DB  ->  (end)
9 blocks, 10 edges
`)}

Read it like a flowchart. \`1D94E7B2\` has two ways out, and one of them leads, through two more blocks, back to itself: that is the loop test. \`C3A05F17\` has two ways out that meet again in \`09F3D45B\`: that is the if inside the loop.
`,
    },
    {
      kind: 'quiz',
      title: 'Nine of eleven',
      question: 'The function has eleven blocks. Your graph has nine. What happened to `140001368` and `140001399`?',
      options: [
        'They are dead code, like in the mission Opaque',
        'The script has a bug',
        'This run never went there. A trace only shows the paths the input took',
        'x64dbg lost two breakpoints',
      ],
      answer: 2,
      explain: 'Every dynamic method has this hole: you see what ran. What can run stays dark. The run had a wrong serial, so it left early. The missing blocks are where a right serial goes. To see them, either read the code for the missing arrow, or bring an input that takes it.',
    },
    {
      kind: 'read',
      title: 'Find the missing arrow',
      tldr: 'The block at 14000130F chooses between two states. One is BAD. The other one is where we want to go.',
      body: `
In your graph, state \`E60B7A91\` at \`14000130F\` has one way out, to \`94B2A3C8\`, and from there the function ends. Read that block:

${code(`
14000130F  mov  r15d, r10d
140001312  rol  r15d, 7
140001316  xor  r15d, r8d             ; rol(h, 7) ^ a
140001319  cmp  r15d, 0FF5E7ED
140001320  mov  r15d, 94B2A3C8        ; next state if different
140001326  cmove r15d, esi            ; next state if equal: ESI = 7F25C8D4
14000132A  jmp  140001230
`)}

R10D is the hash h, and R8D is a, the first half of your serial. The block wants \`rol(h, 7) ^ a == 0FF5E7ED\`. If so, the next state is \`7F25C8D4\`, a block your trace has never seen.

You do not need to understand the hash yet to get there. Put a breakpoint on \`140001319\`, run, and look at R15D: it holds \`rol(h, 7) ^ a\` for the a you typed. Xor is its own inverse, so

${code(`
the right a  =  R15D ^ (the a you typed) ^ 0FF5E7ED
`)}

Then run again with the right first half and any second half, and trace again.
`,
    },
    {
      kind: 'hex',
      title: 'Get past the first compare',
      intro: 'Name `kestrel`, serial `11111111-22222222`. Answers in hex.',
      win: 'One more run, one more block. With both traces your script prints 10 blocks and 12 edges. One block is still unseen: the one a right serial ends in.',
      rounds: [
        { ask: 'Set a breakpoint on `140001319` and run. What is in R10D? (the hash of `kestrel`)', answer: '49F5EAC', hint: 'The logging breakpoints do not stop the program. This one does. R10D is the low half of R10.' },
        { ask: 'And what is in R15D, at the same stop?', answer: '5EBE4713', hint: 'That is `rol(49F5EAC, 7) ^ 11111111`.' },
        { ask: 'What first half does `kestrel` need?', answer: '405AB1EF', hint: '`5EBE4713 ^ 11111111 ^ 0FF5E7ED`.' },
        { ask: 'Trace again with `kestrel 405AB1EF-22222222`. Which state comes after `E60B7A91` now?', answer: '7F25C8D4', hint: 'The block at `140001399`. The log has 34 lines this time.' },
      ],
    },
    {
      kind: 'table',
      title: 'Name the blocks',
      label: 'block',
      intro: `
Now read each block, in the order your graph gives them. R10D is h, R14D is the counter i, RCX the name, EDX its length, R8D is a, R9D is b, and EAX is the result.

The block at \`140001399\` is the one you have just reached. The last unseen block, \`140001368\`, is where it sends a right serial: its good exit is \`cmove r15d, ebx\`, and EBX was loaded with \`38D16E0F\` at the top.
`,
      rows: FLAT_BLOCKS.map(([addr, , what]) => ({ label: addr, answer: what })),
      options: FLAT_BLOCKS.map((b) => b[2]).sort(),
      hints: [
        'Start with the easy ones. `1400013DB` has the `ret`. `140001368` is `mov eax, 1`. `1400013D0` jumps to `14000122D`, which is `xor eax, eax`. `140001378` is `add r14d, 1`.',
        '`14000132F` loads `2F6B8A91` into R10D and clears R14D. `140001387` compares R14D with EDX. `140001343` reads a byte of the name with `movzx r15d, byte [rcx+r15]`, xors it into R10D and multiplies.',
        '`1400012FA` has the `shr r15d, 0D`. `1400013B6` has the `rol r10d, 5`. The two compares: `14000130F` uses R8D (a), `140001399` uses R9D (b).',
      ],
      win: 'Eleven named blocks, fourteen arrows. A normal function again.',
    },
    {
      kind: 'read',
      title: 'The function, put back together',
      tldr: 'A loop over the name with an if inside, then two compares.',
      body: `
Blocks plus arrows give you back the code that the obfuscator started from:

${code(`
h = 2F6B8A91
for i = 0 .. length - 1:
    h = (h ^ name[i]) * 1000193
    if i is odd:   h = rol(h, 5) + i
    else:          h = h ^ (h >> 13)
if a != rol(h, 7) ^ 0FF5E7ED:      return 0
if b != (a + h) * 9E3779B1:        return 0
return 1
`)}

The two lines you have not seen in a listing yet:

${code(`
140001343  mov  r15d, r14d
140001346  movzx r15d, byte [rcx+r15]   ; name[i]
14000134B  xor  r10d, r15d
14000134E  imul r10d, r10d, 1000193     ; h = (h ^ name[i]) * 1000193
140001355  test r14b, 1                 ; is i odd?
140001359  mov  r15d, 52E8B90D          ; yes: the block with the rol
14000135F  cmove r15d, r11d             ; no: R11D = A47C21E6, the block with the shr

140001399  lea  r15d, [r10+r8]          ; a + h
14000139D  imul r15d, r15d, 9E3779B1
1400013A4  cmp  r9d, r15d               ; b must equal that
`)}

Everything is modulo 2^32. Your test value: the hash of \`kestrel\` is \`049F5EAC\`.
`,
    },
    {
      kind: 'serial',
      title: 'Keys for the crew',
      intro: 'Write the keygen and make a serial for each name: `XXXXXXXX-XXXXXXXX`.',
      names: ['kestrel', 'mov_eax', 'patchwork'],
      serialFor: flatSerial,
      ignoreCase: true,
      hints: [
        'Test with `abc` first: the right serial is `39D34D87-5938946B`. The real program accepts it. You already know the first half for kestrel: `405AB1EF`.',
        'The loop in Python: `h = ((h ^ c) * 0x1000193) & 0xFFFFFFFF`, then for odd i `h = (rol(h, 5) + i) & 0xFFFFFFFF`, for even i `h ^= h >> 13`. The first character has i = 0, which is even.',
        '`a = rol(h, 7) ^ 0x0FF5E7ED` and `b = ((a + h) * 0x9E3779B1) & 0xFFFFFFFF`.',
      ],
      win: 'All three accepted. The dispatcher has fourteen compares in it and you decoded none of them.',
    },
    {
      kind: 'read',
      title: 'What you can do now',
      tldr: 'Recognise flattening, trace the blocks, rebuild the graph, and know what a trace cannot show.',
      body: `
The recipe, for any flattened function:

- **Find the state variable and the dispatcher.** One place that every block jumps back to, and a number that is compared again and again.
- **Find the blocks.** They start where the dispatcher sends you and end at the jump back.
- **Log state and block at every block start.** One run gives you the path and the state-to-block table.
- **Turn neighbours into arrows.** Several runs with different inputs fill in the graph.
- **Read the blocks in graph order.** They were never obfuscated.

Know the limit. You hit it today. **A trace shows only what ran.** Two of eleven blocks were missing after the first run, and they were the two that mattered. Here you found the way in by reading one block. On a big function with hundreds of blocks you cannot be sure you have seen every arrow, and the unseen ones are where a protection hides its checks.

The other way is static: read each block's exits out of the code, without running anything. It finds every arrow. It also has to cope with what you saw at \`140001390\`: next states that come from registers set far away, from arithmetic on the old state, or from a table. Real tools for this run each block **symbolically**, with the state as an unknown, and ask a solver which states can come out. That is the solver from the mission **Opaque**, pointed at a dispatcher.

Protectors stack these. A flattened function whose blocks sit behind opaque predicates, with the arithmetic written as MBA, is normal. You have a tool for the first two layers. MBA is the next mission.
`,
    },
  ],
}
