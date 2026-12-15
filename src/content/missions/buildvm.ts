// Act 4, mission "Build a VM", on vmhost64.exe.
// The host, the Python reference (targets/solutions/offvm.py) and the checker on this site are the same machine:
// targets/solutions/test_vmhost64.py ran 1346 programs through the real host and the reference, and
// tests/missions.test.ts holds the site's VM to the recorded answers.
import starter from '../../../targets/solutions/offvm_starter.py?raw'
import { checkVmProgram, checkVmSealed } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

export const buildvm: Mission = {
  id: 'm06',
  title: 'Build a VM',
  target: 'OFFVM host 1.0 (OFFBY1)',
  binary: 'vmhost64.exe',
  minutes: 120,
  xp: 800,
  skills: ['code virtualisation', 'interpreters', 'bytecode'],
  brief: 'Before you break Blinksoft’s virtual CPU, build the crew’s own: write the interpreter, write a serial check in its bytecode, then shuffle the opcodes and encrypt it.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Other side of the table',
      lines: [
        { who: 'kestrel', text: 'word is the next Blinksoft build runs its licence check inside a **virtual machine**. their own CPU, their own instruction set. our debugger shows the interpreter, never the check.' },
        { who: 'patchwork', text: 'so we trace the interpreter until it makes sense?' },
        { who: 'mov_eax', text: 'you could stare at one for a week. or you build one in an afternoon and never be scared of them again. every VM protector is the same five parts. once you have written them you recognise them in anybody’s binary.' },
        { who: 'mov_eax', text: 'i wrote the host: `vmhost64.exe`. it runs bytecode files. the spec is one page.' },
        { who: 'kestrel', text: '@handle: three things. your own interpreter for it. a serial check written in its bytecode. then harden it the way a protector would. when that works, Blinksoft’s VM is just somebody else’s homework.' },
      ],
    },
    {
      kind: 'read',
      title: 'The five parts of every VM',
      tldr: 'Bytecode, a program counter, a dispatcher, handlers, and the VM’s own state. A protector is those five plus a translator.',
      body: `
A VM protector takes a piece of the program (the licence check, usually) and removes it. In its place it leaves:

**1. Bytecode.** The removed code, rewritten in an instruction set the vendor made up. Data, as far as your disassembler can tell.

**2. A virtual program counter.** A number that says which bytecode byte is next. The VM's own RIP.

**3. A dispatcher.** The loop: read the byte at the program counter, find the code for it, go there, come back, repeat.

**4. Handlers.** One small native routine per instruction: “add”, “load”, “jump if zero”. This is the only real x86 that runs.

**5. State.** The VM's registers and stack, kept in ordinary memory.

In a debugger you see parts 3 and 4, going round and round. The **logic** of the check is in part 1, and no native instruction ever compares your serial with anything you can recognise.

That is all of it. What separates a toy from a commercial protector is how each part is made ugly:

- instruction numbers shuffled, different in every build
- bytecode encrypted, decrypted a byte at a time
- several handlers for the same instruction
- handlers obfuscated with everything from the last three missions
- no dispatcher loop: every handler jumps straight to the next

You will build the plain version, then add the first two.
`,
    },
    {
      kind: 'read',
      title: 'OFFVM, the spec',
      tldr: 'A stack machine: 16 instructions, a stack of 16 values, 4 registers, 3 inputs.',
      body: `
The crew's CPU is a **stack machine**. Instructions take their arguments from a stack and put the result back. \`add\` has no operands: it pops two values and pushes the sum. That keeps the bytecode tiny. VMProtect's machine is built the same way.

State:

- a **stack** of at most 16 values, 32 bits each
- 4 **registers**, \`r0\` to \`r3\`, all 0 at the start
- 3 **inputs**: \`in0\` = length of the name, \`in1\` = first half of the serial, \`in2\` = second half
- the **name**, readable one letter at a time

Sixteen instructions. One byte for the opcode, then the operand if there is one:

${code(`
00  halt           pop the result and stop. 1 means "serial accepted"
01  pushi imm32    push a constant (4 bytes, lowest byte first)
02  pushin n       push input n (n % 3)
03  ldb            pop i, push letter i of the name (0 if i is past the end)
04  add            pop b, pop a, push a + b
05  sub            pop b, pop a, push a - b
06  xor            pop b, pop a, push a ^ b
07  mul            pop b, pop a, push a * b
08  rol n          rotate the top value left by n & 31 bits
09  load r         push register r & 3
0A  store r        pop into register r & 3
0B  jmp rel16      jump: rel is signed, 2 bytes (lowest first), counted from the byte after the operand
0C  jz rel16       pop; jump if the value was 0
0D  jnz rel16      pop; jump if the value was not 0
0E  dup            push the top value a second time
0F  eq             pop b, pop a, push 1 if a == b, otherwise 0
`)}

All arithmetic is cut to 32 bits. Note the order for \`sub\`: the value pushed **first** is the left side.

The machine stops with an error when a program breaks a rule: popping an empty stack, pushing a 17th value, an opcode above \`0F\`, running or jumping past the end, or more than 100000 instructions.

By hand, once. This program:

${code(`
01 05 00 00 00      pushi 5
01 03 00 00 00      pushi 3
05                  sub
00                  halt
`)}

pushes 5, pushes 3, subtracts (5 - 3), halts with 2. The host calls anything but 1 “rejected”.
`,
    },
    {
      kind: 'checklist',
      title: 'Set up',
      intro: 'The host and a Python file. Everything you write in this mission goes into that one file.',
      items: [
        'I downloaded `vmhost64.exe` into `C:\\ra`',
        'I saved the starter from the next step as `C:\\ra\\offvm.py` and ran it: three lines that say an instruction is not built yet',
        'I made a 12-byte file `sub.bin` with the bytes `01 05 00 00 00 01 03 00 00 00 05 00` (hex editor, or `open("sub.bin","wb").write(bytes.fromhex("..."))`)',
        'I ran `vmhost64.exe kestrel 11111111-22222222 sub.bin` and got `halt 00000002: rejected`',
      ],
    },
    {
      kind: 'read',
      title: 'Part one: the interpreter',
      tldr: 'A loop that fetches a byte and does what the table says. Thirteen instructions are yours to write.',
      body: `
Here is your file. \`run()\` has the dispatcher and three handlers: \`halt\`, \`pushi\`, \`add\`. Write the other thirteen.

In Python the “handlers” are branches of an \`if\`. In a native VM each one is a few machine instructions at its own address, and the dispatcher is a jump through a table. Same thing.

Three places where people get it wrong:

- **Order of the pops.** For \`sub\` and \`eq\` the first pop is the right-hand value.
- **Signed jumps.** \`rel16\` values from \`8000\` up are negative: subtract \`10000\`. A loop needs to jump backwards.
- **Where a jump counts from.** From the program counter **after** the two operand bytes.

When you run the file it executes three test programs with the name \`kestrel\` and the serial \`11111111-22222222\`. The first one, to check against the real host:

${code(`
01 34 12 00 00  01 10 00 00 00  07  0E  08 08  06  01 FF 00 00 00  05  00
`)}

Save those 22 bytes as \`t1.bin\` and run \`vmhost64.exe kestrel 11111111-22222222 t1.bin\`. Your interpreter and the host must print the same value. If they differ, yours is wrong: the host is the specification.

${code(starter)}
`,
    },
    {
      kind: 'hex',
      title: 'Does your CPU work',
      intro: 'What your `run()` halts with for the three test programs (name `kestrel`, serial `11111111-22222222`).',
      rounds: [
        { ask: 'Test program 1?', answer: '01226241', hint: 'It uses pushi, mul, dup, rol, xor, sub. `1234 * 10 = 12340`; rotated left by 8 that is `1234000`; xored with `12340` it is `1226340`; minus `FF`.' },
        { ask: 'Test program 2?', answer: '666666F1', hint: 'pushin, add, store, ldb, load, xor, mul, eq. Letter 3 of `kestrel` is `t`. If you get a different last digit, check `eq`: it pushes 1 or 0.' },
        { ask: 'Test program 3?', answer: '01EAA853', hint: 'A loop with jz and jmp, counting down from the length. If it never ends, your backward jump is not signed.' },
      ],
      win: 'You have a working virtual CPU: a dispatcher and sixteen handlers. Any OFFVM bytecode in the world runs on your code now.',
    },
    {
      kind: 'read',
      title: 'Part two: the check, in bytecode',
      tldr: 'Write the serial check in the VM’s assembly. The assembler in your file turns it into bytes.',
      body: `
This is the check kestrel wants protected. In C it would be:

${code(`
h = 0x1337C0DE;
for (i = 0; i < length; i++)
    h = rol(h ^ name[i], 5) + 0x9E3779B9;
ok = (first_half == h) && (second_half == (h ^ 0x0FFB10C5) * 0x01000193);
`)}

Compiled to x86, that is a loop anybody reads in a minute. Your job is to be the compiler, with OFFVM as the target.

\`assemble()\` in your file is finished. It takes one instruction per line, \`name:\` for a label, \`;\` for a comment, and it works out the jump distances. Write the program into \`CHECK\`.

How a loop looks on a stack machine. Keep \`h\` in \`r0\` and \`i\` in \`r1\`:

${code(`
    pushi 0
    store 1             ; i = 0
loop:
    load 1
    pushin 0
    eq                  ; i == length ?
    jnz done
    ...                 ; the body: update r0, add 1 to r1
    jmp loop
done:
`)}

And one expression, \`rol(h ^ name[i], 5)\`: push \`h\`, push \`i\`, \`ldb\` turns the \`i\` into the letter, \`xor\`, \`rol 5\`. The stack does the bookkeeping that registers do in x86.

Rules for the result: halt with **1** when both halves are right, with anything else when not. Every path must end in \`halt\` with exactly the result on the stack.

Run your file: it writes \`check.bin\`. Test it on the host. The right serial for \`kestrel\` is \`B726B85B-A2F070BA\`:

${code(`
C:\\ra> vmhost64.exe kestrel B726B85B-A2F070BA check.bin
halt 00000001: accepted
`)}
`,
    },
    {
      kind: 'upload',
      title: 'Hand in the bytecode',
      intro: 'Drop your `check.bin` here. The site runs it in the same VM, with six names: the right serial must be accepted, and four kinds of wrong serial rejected.',
      accept: '.bin',
      check: checkVmProgram,
      hints: [
        'The checker tells you the name and serial it failed on. Run exactly that on `vmhost64.exe` and on your own `run()`.',
        '“Accepts a wrong first half” usually means you only compare the second half, or you combine the two results wrong. Check the first half, jump to a `bad:` label that halts with 0 if it differs, then let the second comparison be the result.',
        'A reference solution is 83 bytes. Yours can be longer or shorter: only what it answers counts.',
      ],
      win: 'Thirty runs, all correct. That file contains a licence check and not one x86 instruction.',
    },
    {
      kind: 'quiz',
      title: 'What the debugger sees',
      question: 'Somebody opens the host in x64dbg while it runs your check.bin and puts a breakpoint on every `cmp` in the interpreter. Which comparison of the serial do they find?',
      options: [
        'None that looks like one. The `eq` handler compares two values from the VM stack, and it is the same handler for the loop counter and for the serial',
        'The one in the dispatcher, where the opcode is compared',
        'The `memcmp` at the end of the check',
        'The compare against 0x1337C0DE',
      ],
      answer: 0,
      explain: 'This is why a VM works as protection. The native code is generic: one `eq`, used for everything. Which use matters is decided by the bytecode. To follow the check you have to follow the virtual program counter, which means you first have to understand the VM. You will do exactly that to Blinksoft in the next mission.',
    },
    {
      kind: 'read',
      title: 'Part three: seal it',
      tldr: 'Shuffle the opcode numbers with a seed, encrypt the bytes with a rolling key. Two cheap tricks that make every build look different.',
      body: `
Your \`check.bin\` has a weakness: anybody who has seen one OFFVM program knows that \`01\` is \`pushi\`. They write a disassembler once and read every program the crew ever ships.

Protectors answer with two cheap tricks. The host already understands both: a file that starts with the letters \`OVM1\` is a **sealed container**.

${code(`
4F 56 4D 31       "OVM1"
ss ss ss ss       seed, 32 bits, lowest byte first
nn nn             length of the bytecode
...               the bytecode, renumbered and encrypted
`)}

**Trick 1: shuffle the opcode numbers.** The seed makes a permutation of 0 to 15. \`opcode_map(seed)\` in your file returns it as a list \`perm\`, where \`perm[byte in the file]\` is the real opcode. For seed \`C0FFEE\`:

${code(`
perm = [12, 13, 3, 15, 9, 7, 14, 2, 0, 8, 10, 4, 5, 1, 6, 11]
`)}

\`perm[13]\` is 1, so in this build \`pushi\` is written as \`0D\`. Another seed, another numbering. A disassembler written for one build prints garbage for the next.

Only **opcode** bytes are renumbered. Operands stay. So you cannot just map every byte: you have to walk the program instruction by instruction, the way the interpreter does.

**Trick 2: a rolling key.** Every byte is xored with a key, and the key changes with every byte:

${code(`
key = (seed ^ 0xA5) & 0xFF
for each plain byte p:
    write p ^ key
    key = (key + p + 0x3D) & 0xFF
`)}

The key for a byte depends on all plain bytes before it. Nobody can decrypt from the middle, and changing one byte ruins everything after it.

Check your work with seed \`C0FFEE\` on the reference check: the first bytecode byte is \`pushi\`, written as \`0D\`. The first key is \`EE ^ A5 = 4B\`. So the first encrypted byte is \`0D ^ 4B = 46\`, and the file starts \`4F 56 4D 31 EE FF C0 00\`, then the length, then \`46\`. (Your own check may start with a different instruction.)

Write \`seal()\`. Your file has \`unseal()\`, finished: \`unseal(seal(code, seed)) == code\` must hold for any seed. Then run the file with a seed of your choice, \`python offvm.py 0x1234\`, and test \`check_sealed.bin\` on the host like before.
`,
    },
    {
      kind: 'upload',
      title: 'Hand in the sealed build',
      intro: 'Drop your `check_sealed.bin` here: an OVM1 container, any seed. Same thirty runs.',
      accept: '.bin',
      check: checkVmSealed,
      hints: [
        '“bad opcode” after unsealing means the decryption is right but the renumbering is not: you may have renumbered operand bytes too, or used `perm` in the wrong direction. The file byte E stands for the real opcode `perm[E]`.',
        '“container length is wrong”: the two length bytes must be the number of bytecode bytes, without the 10 header bytes.',
        'The rolling key is updated with the **plain** byte (after renumbering, before the xor), not with the encrypted one.',
      ],
      win: 'Same check, and past the header not one byte of the file looks like the plain one. Pick another seed and you have a third build.',
    },
    {
      kind: 'read',
      title: 'What you built, and what comes next',
      tldr: 'You wrote all five parts and two hardening layers. The next two missions are the same thing with you on the other side.',
      body: `
What you have now:

- an **interpreter**: dispatcher, sixteen handlers, state
- a **compiler by hand**: a check that exists only as bytecode
- a **per-build instruction set** and **encrypted bytecode**

And you know the cost of each from the inside. The shuffle took you ten lines and costs an attacker nothing once he reads the table set-up in the host. The rolling key took five lines and costs him five lines. That is the honest truth about these two tricks: they stop tools, not people.

So how would **you** break your own VM, if you only had the host and a sealed file?

- find the dispatcher: the place every handler comes back to
- log the virtual program counter and the opcode at that place, for one run
- match handlers to meanings, one at a time: this one pops two and pushes the sum
- write a disassembler from that table, and read the check

That list is the next mission, “Break a VM”, on a VM written by Blinksoft instead of by you. The one after it adds the uglier parts: no dispatcher loop, duplicate handlers, noise in the opcodes.

What commercial virtualisers add on top of what you built:

- **A translator.** Nobody writes bytecode by hand. The protector reads x86 machine code and emits bytecode for it, so any function can be virtualised with a mouse click. Its VM therefore has to model the x86 registers and flags, which is why those VMs have a hundred handlers and not sixteen.
- **A new VM per build, or per function.** Not just new opcode numbers: different handlers, different operand encodings, different stack layout.
- **Obfuscated handlers.** Each handler buried in junk, opaque branches and arithmetic that lies.
- **VMs inside VMs.** The interpreter of the first VM is itself bytecode for a second.

None of it changes the five parts. It changes how long it takes to find them.
`,
    },
  ],
}
