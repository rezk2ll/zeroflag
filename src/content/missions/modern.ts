// Act 4: modern protections, on our own protectors.
// Every address, count and serial in these texts is proven by targets/solutions/test_vmcrack64.py
// and by a walk through x64dbg; tests/missions.test.ts pins the ones the app checks.
import starter from '../../../targets/solutions/vmcrack64_starter.py?raw'
import { vmcrackSerial } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

/** the handler table at 14000F110: opcode, address, and our name for what the handler does */
export const VM_HANDLERS: [number, string, string][] = [
  [0x0, '1400012A0', 'XOR'],
  [0x1, '1400012D0', 'JNZ'],
  [0x2, '140001300', 'LDB'],
  [0x3, '140001340', 'MOVI'],
  [0x4, '140001370', 'HALT'],
  [0x5, '140001380', 'ROL'],
  [0x6, '1400013B0', 'CMP'],
  [0x7, '1400013F0', 'ADD'],
  [0x8, '140001420', 'JMP'],
  [0x9, '140001440', 'MUL'],
  [0xa, '140001480', 'LDI'],
  [0xb, '1400014D0', 'INC'],
  [0xc, '1400014F0', 'MOV'],
  [0xd, '140001520', 'SUB'],
  [0xe, '140001550', 'JZ'],
  [0xf, '140001580', 'ADDI'],
]

export const modern: Mission[] = [
  {
    id: 'm07',
    title: 'Break a VM',
    target: 'BlinkVault 2.0 (Blinksoft)',
    binary: 'vmcrack64.exe',
    minutes: 90,
    xp: 1000,
    skills: ['devirtualisation', 'handler analysis', 'bytecode disassembler'],
    brief: 'A check that runs inside a custom virtual CPU. Find the handlers, write the disassembler, write the keygen.',
    status: 'playable',
    steps: [
      {
        kind: 'chat',
        title: 'The check that is not there',
        lines: [
          { who: 'kestrel', text: 'new job. **BlinkVault 2.0**. Blinksoft bought a protector this time.' },
          { who: 'patchwork', text: 'i looked for the serial compare for an hour. there is none. no `cmp` on the serial, no string compare, nothing.' },
          { who: 'mov_eax', text: 'there is one. it is just not x64 code. the check is a program for a **virtual CPU** that ships inside the exe. the x64 code you see is only the machine that runs it.' },
          { who: 'kestrel', text: 'patching the last jump would take five minutes. i do not want a patch. i want a **keygen**, so we need the algorithm.' },
          { who: 'mov_eax', text: 'then you take the machine apart, write a disassembler for its language, and read the real check. this one is small and clean: one VM, sixteen instructions. VMProtect and Themida are this with more armour. same method.' },
        ],
      },
      {
        kind: 'read',
        title: 'What a code VM is',
        tldr: 'The protected code is turned into bytes for an invented CPU. An interpreter in the exe runs them.',
        body: `
A protector that **virtualises** code takes the original x64 instructions away and puts two things in their place:

- **Bytecode**: the same logic, rewritten for a CPU the protector invented. No real processor and no disassembler knows this instruction set.
- **An interpreter** (the VM): x64 code that reads the bytecode and carries it out, one virtual instruction at a time.

Every interpreter has the same four parts. Find them and the VM is open:

- **The context**: a block of memory with the virtual registers, the virtual flags and the virtual program counter (**pc**).
- **Fetch**: read the next opcode byte at pc.
- **Dispatch**: use the opcode to pick a piece of x64 code.
- **Handlers**: one small piece of x64 code per virtual instruction. A handler reads its operands from the bytecode, does its one job on the context, and returns.

Your debugger still works, but it shows you the wrong level. Step through a virtualised check and you see the same few handlers run again and again. The compare that decides your serial is a handler too, and it is the same handler for every compare in the program. What differs is the data it is given.

So the work is: **find the context, find the handlers, name them, then write a tool that prints the bytecode as text.** After that it is an ordinary keygen job.
`,
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'In a normal crackme you break on the `cmp` that compares your serial and read the right value. Why does that not work here?',
        options: [
          'The VM has no compare instruction at all',
          'The compare is one shared handler: breaking on it stops for every virtual compare, and the logic that leads to it is in the bytecode',
          'x64dbg cannot set breakpoints inside an interpreter',
          'The bytecode is encrypted with the serial',
        ],
        answer: 1,
        explain: 'You can break on the handler, and you will. But it runs for every compare in the virtual program, and what it compares was computed by other handlers, driven by bytecode. The algorithm lives in the data.',
      },
      {
        kind: 'checklist',
        title: 'Set up',
        intro: `
This mission is done on your own machine, in x64dbg. The program is a console program: it takes the name and the serial on its command line, or asks for them when you give none.

In x64dbg the command bar is the input line at the bottom of the window.

Timing matters for the command line. Set it at the first stop after loading. One stop later, at the entry point, it is too late: the program has already taken its copy, finds no arguments, and waits for you to type a name in its console window. That works too, it is only slower. After every restart (\`Ctrl+F2\`) set it again.
`,
        items: [
          'I downloaded **vmcrack64.exe** (link at the top of this page) into my work folder',
          'I ran it once in a terminal: `vmcrack64.exe kestrel 11111111-22222222` prints `Invalid licence.`',
          'I opened it in x64dbg and, at the very first stop (the Log tab says `System breakpoint reached!`), typed in the command bar: `setcommandline "vmcrack64.exe kestrel 11111111-22222222"`. (No system breakpoint in my x64dbg? Then I started it with `init "C:\\ra\\vmcrack64.exe", "kestrel 11111111-22222222"` instead)',
          'I know the Log tab (`Alt+L`): the output of this mission lands there',
        ],
      },
      {
        kind: 'read',
        title: 'Walk in from the badboy',
        tldr: 'String reference → the call at 14000111E → the check at 140001180 → the VM at 140001240.',
        body: `
Start the way you always do: from the text.

- Search the strings of the module for \`Invalid licence.\`. There is one reference, at \`140001127\`.
- Just above it, at \`14000111E\`, is a \`call 140001180\`. Its result decides between the two texts. Put a breakpoint on that call and run (\`F9\`) until you stop there. x64dbg may pause a few times on the way (system breakpoint, TLS callbacks, entry point): keep pressing \`F9\`.
- At the call, **RCX** points to the name and **RDX** to the serial you typed. So \`140001180\` is the check.

Step into it (\`F7\`) and read down. First come the plain rules, in x64:

- the name must be **3 to 32** characters long
- the serial must be exactly **17** characters (\`cmp rax, 11\`)
- it is parsed with the format \`%8X-%8X%c\`, and exactly two values must come out: two hex numbers of up to 8 digits with a dash between them

Then the function clears a block on its stack, fills in a few fields, and calls \`140001240\` at \`14000121C\` with the address of that block in RCX. It returns "valid" when that call returns **1**.

That block is the VM context, and \`140001240\` is the interpreter.
`,
      },
      {
        kind: 'read',
        title: 'The dispatcher',
        tldr: 'A ten-instruction loop: fetch a byte at pc, keep the low 4 bits, call the handler from a table.',
        body:
          `
Put a breakpoint on \`140001240\`, run, and look at the loop a few lines down. RSI holds the context for the whole run.
` +
          code(`
140001270  mov   rax, [rsi+30]         ; rax = the bytecode
140001274  mov   ecx, [rsi+20]         ; ecx = pc
140001277  lea   edx, [rcx+1]
14000127A  mov   [rsi+20], edx         ; pc = pc + 1
14000127D  movzx eax, byte [rax+rcx]   ; fetch: the opcode byte
140001281  and   eax, 0F               ; only 16 opcodes
140001284  mov   rcx, rsi              ; argument for the handler: the context
140001287  call  [rdi+rax*8]           ; dispatch through a table of pointers
14000128A  cmp   dword [rsi+28], 0     ; still running?
14000128E  jne   140001270
140001290  mov   eax, [rsi]            ; the result: virtual register 0
`) +
          `
(The listing is tidied up a little. x64dbg writes \`qword ptr ds:[rsi+30]\` where this says \`[rsi+30]\`.)

Three facts fall out of these lines, and you need all three:

- \`[rsi+30]\` is a pointer to the **bytecode**
- \`[rsi+20]\` is the **pc**, an offset into the bytecode
- **RDI** is the **handler table**: 16 pointers, 8 bytes each

Stop on \`140001287\` once and read the two addresses from the registers and from memory.
`,
      },
      {
        kind: 'hex',
        title: 'Read them off',
        intro: 'Stop at `140001287` in your debugger and answer from what you see.',
        win: 'You have the two addresses every devirtualiser starts with: the bytecode and the handler table.',
        rounds: [
          { ask: 'Where is the handler table? (the value of RDI)', answer: '14000F110', hint: 'RDI is loaded with `lea rdi, …` just before the loop, at `14000125D`. Read the register while stopped in the loop.' },
          { ask: 'Where is the bytecode? (the pointer stored at `[rsi+30]`)', answer: '14000F0A0', hint: 'Follow RSI in the dump and read the 8 bytes at offset 30h. Or type `log "{p:[rsi+30]}"` in the command bar and look in the Log tab.' },
          { ask: 'The first time you stop there: which opcode is in RAX?', answer: 'A', hint: 'The first byte of the bytecode is `0A`. After `and eax, 0F` that is opcode A.' },
        ],
      },
      {
        kind: 'read',
        title: 'The context, and one handler in full',
        tldr: 'Eight 32-bit registers at +00, pc at +20, zero flag at +24. A two-register operand packs both numbers in one byte.',
        body:
          `
From the check function and the loop you can already draw the context:
` +
          code(`
+00 .. +1C   r0 .. r7     eight 32-bit virtual registers
+20          pc           offset of the next bytecode byte
+24          zf           virtual zero flag
+28          running      the loop stops when this is 0
+30          pointer to the bytecode
+38          pointer to the name you typed
+40          input 0: the length of the name
+44          input 1: the first half of the serial, as a number
+48          input 2: the second half
`) +
          `
Now open the first entry of the table, the handler for opcode 0, at \`1400012A0\`:
` +
          code(`
mov   rax, [rcx+30]          ; the bytecode
mov   edx, [rcx+20]          ; pc
lea   r8d, [rdx+1]
mov   [rcx+20], r8d          ; pc = pc + 1: this handler has ONE operand byte
movzx eax, byte [rax+rdx]    ; the operand byte
mov   edx, eax
shr   edx, 2
and   edx, 1C                ; high nibble * 4 = offset of the FIRST register
and   eax, 7                 ; low nibble = number of the SECOND register
mov   eax, [rcx+rax*4]       ; value of the second
xor   [rcx+rdx], eax         ; first ^= second
`) +
          `
Every handler has this shape: **read operands, advance pc, do one thing.** Two things to take from each one:

- **What it does**: here, the last line. One real instruction carries the meaning; the rest is plumbing.
- **How long it is**: how many operand bytes it eats. That is what your disassembler needs to find the next instruction.

The \`shr 2\` / \`and 1C\` pair is the compiler's short way to take the high nibble and multiply it by 4, the size of a register. So the byte \`24\` means "register 2, register 4".

We call this one \`XOR a, b\`. The names are ours: the VM's author never has to tell you theirs.
`,
      },
      {
        kind: 'table',
        title: 'Name all sixteen',
        label: 'opcode',
        intro: `
Go through the table at \`14000F110\` in your debugger, entry by entry, and decide what each handler does. This is the grind of the mission. mov_eax did it in twenty minutes. Take forty.

The instruction set, in our names:

- \`MOV a, b\` · \`ADD a, b\` · \`SUB a, b\` · \`XOR a, b\` · \`MUL a, b\`: two registers, packed in one byte
- \`MOVI r, n\` · \`ADDI r, n\`: a register byte, then a 32-bit number
- \`ROL r, n\`: a register byte, then a count byte. \`INC r\`: a register byte
- \`LDB a, b\`: a = the character of the name at index b
- \`LDI r, n\`: r = input slot n (a register byte, then a slot byte)
- \`CMP a, b\`: sets the virtual zero flag when a equals b
- \`JMP\` · \`JZ\` · \`JNZ\`: a signed 16-bit distance, counted from the end of the instruction
- \`HALT\`: stop; the answer is r0
`,
        rows: VM_HANDLERS.map(([op, addr, name]) => ({ label: `${op.toString(16).toUpperCase()} · ${addr}`, answer: name })),
        options: VM_HANDLERS.map((h) => h[2]).sort(),
        hints: [
          'Start with the easy ones. The handler that only writes 0 to `[rcx+28]` stops the loop: that is HALT. Three handlers read a 16-bit value with `movsx …, word` and add it to pc: those are the jumps.',
          'The jumps: one always adds the distance (JMP). The other two look at `[rcx+24]`, the zero flag. In one, `cmovne` replaces the distance with 0 when the flag is set, so it jumps only when the flag is clear: JNZ. The one with `cmove` is JZ.',
          'Two handlers read 4 bytes after the register byte and move pc past all 5 operand bytes: one stores the number (MOVI), one adds it (ADDI). `rol dword` is ROL, `imul` on two registers is MUL, `sete` is CMP, `add …, 1` is INC.',
          'LDB reads one byte through `[rcx+38]`, the name. LDI reads from `[rcx+rax*4+40]`, the inputs. The `imul …, 0AB` and `shr …, 9` in front of it are how the compiler writes "remainder of a division by 3".',
        ],
        win: 'That is the whole instruction set. You now know more about this CPU than any tool on your disk.',
      },
      {
        kind: 'read',
        title: 'Trace it',
        tldr: 'A breakpoint on the dispatch that logs and does not stop gives you every virtual instruction that ran.',
        body:
          `
Before you write any tool, let the debugger show you the virtual program running. Make the breakpoint on the dispatch line log and continue. In the command bar:
` +
          code(`
bp 140001287
SetBreakpointCondition 140001287, 0
SetBreakpointLog 140001287, "pc={x:dword:[rsi+20]-1} op={x:rax} handler={p:[rdi+rax*8]}"
`) +
          `
A break condition of \`0\` means "never stop"; the log text is still printed on every hit. (The same fields are in the dialog you get with right-click → **Edit breakpoint**.) \`dword:[…]\` reads 4 bytes, and the \`-1\` is there because pc was already moved past the opcode.

Restart (\`Ctrl+F2\`), set the command line again at the first stop, run, and open the Log tab. Each line is one virtual instruction:
` +
          code(`
pc=0 op=A handler=0000000140001480
pc=3 op=3 handler=0000000140001340
pc=9 op=3 handler=0000000140001340
pc=F op=3 handler=0000000140001340
pc=15 op=6 handler=00000001400013B0
…
`) +
          `
You can already read things from this without a disassembler:

- the pc jumps back to \`15\` again and again: a **loop**, and it runs once per character of the name
- the instruction lengths show: the one at 0 is 3 bytes, the ones at 3, 9 and F are 6 bytes
- **the number of lines tells you how far the check got**

Look at that last point. For \`kestrel\` with the serial \`11111111-22222222\` the log has **81** lines. For \`abc\` with the same serial it has **45**.
`,
      },
      {
        kind: 'quiz',
        title: 'What the count tells you',
        question: '`kestrel` with a serial that is wrong in both halves: 81 trace lines. With the fully correct serial: 89 lines. You now try a serial whose first half is right and whose second half is wrong. How many lines?',
        options: ['81', '85', '89', '45'],
        answer: 2,
        explain: '89. With the first half right, the VM goes on and runs the eight instructions of the second check. Then it ends with two instructions either way: load the answer into r0, halt. So the count is the same as for the correct serial; only r0 differs. A trace length that changes with how much of your input is right is a leak: it lets an attacker test the halves separately.',
      },
      {
        kind: 'read',
        title: 'Write the disassembler',
        tldr: 'Read 110 bytes at 14000F0A0, look each opcode up in your table, print one line per instruction.',
        body:
          `
The trace shows only the instructions that ran, for one input. A **disassembler** shows all of them, including the path you did not take. It is the tool that turns a VM back into a program you can read.

It needs two things, and you have both: where the bytecode is (\`14000F0A0\`, 110 bytes: it ends with the second \`HALT\`), and for every opcode its name and how many operand bytes follow.

The operand formats, as you saw them in the handlers:

- **two registers**: 1 byte, high nibble first register, low nibble second
- **register + 32-bit number**: 1 byte, then 4 bytes, lowest byte first
- **register + byte**: 2 bytes
- **one register**: 1 byte
- **jump**: 2 bytes, signed, lowest byte first. Target = offset of the next instruction + distance

Here is a starter in Python. The dull part, finding a virtual address inside the file, is done. The table and the decode loop are yours. Any language will do.
` +
          code(starter) +
          `
Run it as it is first. It must print the bytes, starting with \`0A 01 00 03 02 34 12 ED 5E\`, and then stop at opcode A.

When your listing is complete, compare its first lines with the trace from the debugger: the same offsets must appear in the same order.
`,
      },
      {
        kind: 'hex',
        title: 'Ask your disassembler',
        intro: 'Four questions that are quick with a finished listing and slow without one. Offsets are in hex, like in the trace.',
        win: 'Your disassembler reads the whole program. What is left is reading it.',
        rounds: [
          { ask: 'How many instructions does the virtual program have? (a decimal number)', answer: '35', hint: 'Count the lines of your listing. If you get more, an operand length is wrong somewhere and you are decoding operands as opcodes.' },
          { ask: 'There is one `JMP`, at offset `27`. Which offset does it jump to?', answer: '15', hint: 'The bytes are `08 EB FF`. The distance FFEBh is -21, counted from the end of the instruction at 2Ah.' },
          { ask: 'Which 32-bit number does the instruction at offset `55` load?', answer: '7A69F00D', hint: 'A `MOVI`: the four bytes after the register byte, lowest byte first: `0D F0 69 7A`.' },
          { ask: 'Two `JNZ` instructions lead to the same place: the failure exit. At which offset is it?', answer: '67', hint: 'The `JNZ` at 46 has the distance 001Eh: 49h + 1Eh. The one at 5D has 0007h: 60h + 7.' },
        ],
      },
      {
        kind: 'read',
        title: 'Read the program',
        tldr: 'A hash of the name, then two equations: one fixes the first half of the serial, one the second.',
        body:
          `
This is the listing your tool should have printed, with what each part does:
` +
          code(`
0000  LDI   r1, 0              r1 = length of the name
0003  MOVI  r2, 0x5EED1234     r2 = h, the hash
0009  MOVI  r3, 0              r3 = i
000F  MOVI  r7, 0x1000193
0015  CMP   r3, r1             loop: for every character
0017  JZ    002A
001A  LDB   r4, r3               c = name[i]
001C  XOR   r2, r4               h = h ^ c
001E  ROL   r2, 5                h = rol(h, 5)
0021  MUL   r2, r7               h = h * 1000193h
0023  ADD   r2, r3               h = h + i
0025  INC   r3
0027  JMP   0015
002A  LDI   r4, 1              r4 = s0, first half of the serial
002D  MOV   r5, r4
002F  XOR   r5, r2
0031  ROL   r5, 7
0034  ADDI  r5, 0x1337C0DE     r5 = rol(s0 ^ h, 7) + 1337C0DEh
003A  MOV   r6, r2
003C  MOVI  r0, 0x9E3779B1
0042  MUL   r6, r0             r6 = h * 9E3779B1h
0044  CMP   r5, r6
0046  JNZ   0067               first check
0049  LDI   r5, 2              r5 = s1, second half
004C  SUB   r5, r4
004E  MOV   r6, r2
0050  ROL   r6, 0xB
0053  XOR   r5, r6             r5 = (s1 - s0) ^ rol(h, 11)
0055  MOVI  r6, 0x7A69F00D
005B  CMP   r5, r6
005D  JNZ   0067               second check
0060  MOVI  r0, 1              valid
0066  HALT
0067  MOVI  r0, 0              not valid
006D  HALT
`) +
          `
All registers are 32 bits wide, so every result is cut to 32 bits.

The serial is valid when both of these hold:

- \`rol(s0 ^ h, 7) + 1337C0DEh  ==  h * 9E3779B1h\`
- \`(s1 - s0) ^ rol(h, 11)  ==  7A69F00Dh\`

Nothing here hides the serial from you: there is no one-way step. Each operation on \`s0\` and \`s1\` can be undone, so you can solve both lines for the serial. A check like this is called **invertible**, and it is the reason a keygen is possible at all.

To test your hash before you go on: stop at \`140001290\` and read r2 at \`[rsi+8]\`. For \`kestrel\` it must be \`E99E5871\`, for \`abc\` it must be \`284C55CE\`.
`,
      },
      {
        kind: 'quiz',
        title: 'Turn it around',
        question: 'Let `K = h * 9E3779B1h`. The first check wants `rol(s0 ^ h, 7) + 1337C0DEh == K`. Which line gives `s0`?',
        options: [
          '`s0 = rol(K - 1337C0DEh, 7) ^ h`',
          '`s0 = ror(K - 1337C0DEh, 7) ^ h`',
          '`s0 = ror(K, 7) - 1337C0DEh ^ h`',
          '`s0 = (K ^ h) - 1337C0DEh`',
        ],
        answer: 1,
        explain: 'Undo the steps in reverse order: the add was last, so subtract first. Then undo the rotate left with a rotate right by the same count. Then xor with h again, because xor undoes itself. Keep every step inside 32 bits.',
      },
      {
        kind: 'serial',
        title: 'Keys for the crew',
        intro: 'Write the keygen and make a serial for each name. The format is two hex numbers of 8 digits with a dash: `XXXXXXXX-XXXXXXXX`.',
        names: ['kestrel', 'mov_eax', 'patchwork'],
        serialFor: vmcrackSerial,
        ignoreCase: true,
        hints: [
          'Test your keygen with `abc` first: the right serial is `08AEEA2F-21766B7E`. The real program accepts it.',
          'In Python, 32-bit rotate left: `rol = lambda v, n: ((v << n) | (v >> (32 - n))) & 0xFFFFFFFF`. Rotate right by n is rotate left by 32 - n. Put `& 0xFFFFFFFF` after every multiply, add and subtract.',
          'Second half: `s1 = ((0x7A69F00D ^ rol(h, 11)) + s0) & 0xFFFFFFFF`. Print both with `%08X`.',
        ],
        win: 'The real exe takes all three. You went through the VM instead of around it, and not one byte of the file was patched.',
      },
      {
        kind: 'read',
        title: 'What the big ones add',
        tldr: 'Commercial VMs hide the table, the dispatcher and the bytecode. The four parts you found today are still there.',
        body: `
This VM was built to be read. Commercial protectors use the same four parts and then work hard to hide each of them. From published analyses:

- **No tidy register machine.** The analysis of VMProtect 2 by back.engineering describes it as turning x86 code into a RISC, stack-machine instruction set, with a different encrypted set of virtual instructions in every protected file. Your opcode table from one target is worth nothing on the next.
- **No central dispatcher.** Research on virtualisation obfuscators (the survey by Kochberger and others, "SoK: Automatic Deobfuscation of Virtualization-Protected Applications") describes the **threaded** design: every handler works out the address of the next handler itself. There is no single \`call [table]\` line to put your logging breakpoint on.
- **Encrypted operands** and handlers buried in junk code, so that reading a handler by eye takes hours where it took you a minute today.

The answers are the ones you used, scaled up. When handlers are too many to read, you **trace** and let tools simplify the trace: taint the input, run the handlers symbolically, and throw away everything that does not depend on your serial. That is the approach of "Symbolic Deobfuscation: From Virtualized Code Back to the Original" by Salwan, Bardin and Potet, built on the Triton framework.

That is the next mission: a VM with no dispatcher, disguised handlers and encrypted bytecode, and a listing lifted to readable formulas. What you did by hand here is what those tools automate.
`,
      },
    ],
  },
]
