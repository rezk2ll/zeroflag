// Act 0: everything happens in the browser debugger. No downloads, no setup.
import { asm } from '@/lib/sim'
import type { Mission } from '../types'

const BASE = 0x401000
const shown = (s: { output: string[] }, text: string) => s.output.some((o) => o.includes(text))

const add = asm(
  BASE,
  {},
  `
mov eax, 5        ; put 5 in eax
mov ecx, 3        ; put 3 in ecx
add eax, ecx      ; eax = eax + ecx
add eax, eax      ; eax = eax + eax
ret
`,
)

const decision = asm(
  BASE,
  { 0x402000: { name: 'ShowWrong', print: 'Wrong password.' }, 0x402010: { name: 'ShowRight', print: 'Access granted!' } },
  `
mov eax, 7        ; the password you typed
mov ebx, 2A       ; the right password
cmp eax, ebx      ; are they the same?
je 401015         ; yes -> jump to the good message
call ShowWrong    ; no -> the "badboy"
jmp 40101A
call ShowRight    ; the "goodboy"
ret
`,
)

const firstCrack = asm(
  BASE,
  { 0x402000: { name: 'ShowRegistered', print: 'Thank you for registering!' }, 0x402010: { name: 'ShowNag', print: 'UNREGISTERED. Please buy BlinkNote.' } },
  `
mov eax, 0           ; 0 = not registered
cmp eax, 1           ; registered?
jne 401011           ; no -> go nag
call ShowRegistered
jmp 401016
call ShowNag
ret
`,
)

const taste = asm(
  BASE,
  { 0x402000: { name: 'ShowGranted', print: 'ACCESS GRANTED. Welcome in.' }, 0x402010: { name: 'ShowDenied', print: 'ACCESS DENIED. This copy is locked.' } },
  `
mov eax, 0           ; 0 = locked
cmp eax, 1           ; unlocked?
jne 401011           ; no -> deny
call ShowGranted
jmp 401016
call ShowDenied
ret
`,
)

const askFunction = asm(
  BASE,
  {
    0x402000: { name: 'IsRegistered', ret: 0 },
    0x402010: { name: 'ShowThanks', print: 'Licensed copy. Thanks!' },
    0x402020: { name: 'ShowBuyNow', print: 'Trial version. Buy now!' },
  },
  `
call IsRegistered    ; the answer comes back in eax
test eax, eax        ; is it zero?
je 401010            ; zero = no licence
call ShowThanks
jmp 401015
call ShowBuyNow
ret
`,
)

const nag = asm(
  BASE,
  { 0x402000: { name: 'ShowNag', print: 'Please register! (wait 10 seconds...)' }, 0x402010: { name: 'StartProgram', print: 'BlinkNote is running.' } },
  `
call ShowNag         ; the annoying box
mov eax, 1
call StartProgram
ret
`,
)

export const bootcamp: Mission[] = [
  {
    id: 'b01',
    title: 'Bytes don’t lie',
    minutes: 6,
    xp: 40,
    skills: ['hex', 'bytes'],
    brief: 'Everything in a program is bytes. Learn to read them.',
    status: 'playable',
    steps: [
      {
        kind: 'debug',
        title: 'Crack this first',
        intro: `
No theory yet. This little program says no to you. You are going to make it say yes, right now, in a debugger.

- Press **Run** (or **F9**): it shows ACCESS DENIED.
- Click the line \`jne 401011\`, then **Assemble** (or **Space**). Type \`nop\` and press **Enter**.
- Press **Restart**, then **Run** again.
`,
        task: 'Make it show **ACCESS GRANTED** instead of ACCESS DENIED.',
        program: taste,
        canPatch: true,
        goal: (s) => shown(s, 'ACCESS GRANTED') && !shown(s, 'ACCESS DENIED'),
        hints: [
          'The line `jne 401011` decides: it jumps to the deny message. `nop` means “do nothing”, so it never jumps.',
          'After the patch, press **Restart** (Ctrl+F2) so the program starts from the top, then **Run** (F9).',
        ],
        win: 'You just cracked a program: one instruction changed, and the lock is gone. That jump was the whole protection. The rest of boot camp explains every piece of what you did, and from Act 1 on you do it to real Windows programs.',
      },
      {
        kind: 'chat',
        title: 'You got an invite',
        lines: [
          { who: 'kestrel', text: 'so you are @handle. mov_eax vouched for you. that buys you a trial, not a seat.' },
          { who: 'you', text: 'never cracked anything.' },
          { who: 'kestrel', text: 'everybody starts at zero. six trainers. clear them and you get real targets.' },
          { who: 'mov_eax', text: 'rule one. a program is a row of numbers. read the numbers and nothing in it can hide from you.' },
          { who: 'patchwork', text: 'i test whatever you hand in. on a clean box. if it breaks there, it gets nuked.' },
        ],
      },
      {
        kind: 'read',
        title: 'What a byte is',
        tldr: 'A byte is a number from 0 to 255, written as two hex digits: `00` to `FF`.',
        body: `
A program file is a row of **bytes**. One byte is a number between 0 and 255.

We don't write bytes in decimal. We write them in **hexadecimal** (hex): sixteen digits instead of ten.

- \`0 1 2 3 4 5 6 7 8 9\` mean what you expect
- \`A B C D E F\` mean 10, 11, 12, 13, 14, 15

Two hex digits make one byte. The left digit counts sixteens, the right digit counts ones. So \`2A\` is 2 × 16 + 10 = **42**.

To show that a number is hex, people write \`0x2A\` or \`2Ah\`. Same thing.

Why hex and not decimal? One hex digit is exactly four bits, so two digits are exactly one byte. Every tool you will touch (debugger, hex editor, disassembler) talks hex. Give it a week and you stop translating.
`,
      },
      {
        kind: 'hex',
        title: 'Quick drill',
        intro: 'Five small ones. Type the answer and press **Enter**. Wrong answers cost nothing.',
        rounds: [
          { ask: 'What is `0x0A` in decimal?', answer: '10', hint: 'A is the digit after 9.' },
          { ask: 'What is `0xFF` in decimal?', answer: '255', hint: '15 × 16 + 15.' },
          { ask: 'Write decimal 16 in hex.', answer: '10', hint: 'One sixteen and zero ones.' },
          { ask: 'What is `0x7F + 1` in hex?', answer: '80', hint: 'F + 1 doesn’t fit in one digit, so it carries, just like 9 + 1.' },
          {
            ask: 'A file contains the four bytes `78 56 34 12`. Intel CPUs store numbers lowest byte first. Which hex number is it?',
            answer: '12345678',
            hint: 'Read the bytes from right to left.',
          },
        ],
      },
      {
        kind: 'read',
        title: 'Bytes are also text, and bigger numbers',
        tldr: 'A letter is one byte. A bigger number is 2, 4 or 8 bytes, lowest byte first.',
        body: `
The same byte means different things depending on who reads it.

**As text.** Each character has a number, its **ASCII** code. \`41\` is \`A\`, \`61\` is \`a\`, \`30\` is the digit \`0\`, \`20\` is a space. A text in a program is a row of such bytes with a \`00\` at the end. That is how a string search finds “Wrong serial” inside an exe, and it is how you will find most checks.

**As a bigger number.** One byte stops at 255, so numbers get more bytes:

- **word**: 2 bytes
- **dword**: 4 bytes (“double word”)
- **qword**: 8 bytes (“quad word”)

You will read those three words in every debugger listing: \`dword ptr\`, \`qword ptr\`.

Intel CPUs store them **lowest byte first**. That is called **little-endian**. The dword \`12345678\` sits in memory as \`78 56 34 12\`. It looks backwards the first hundred times.
`,
      },
      {
        kind: 'hex',
        title: 'Second drill',
        intro: 'Three more. Hex in, hex out.',
        rounds: [
          { ask: 'The ASCII code of `A` is `41`. What is the code of `G`? (hex)', answer: '47', hint: 'A B C D E F G: six further. 41 + 6.' },
          { ask: 'How many bytes is a qword? (decimal)', answer: '8', hint: 'word 2, dword 4, qword…' },
          { ask: 'Memory shows `DE C0 AD 0B`. Which dword is that?', answer: '0BADC0DE', hint: 'Lowest byte first: read the four bytes from right to left.' },
        ],
      },
      {
        kind: 'read',
        title: 'Bytes are also instructions',
        tldr: 'The CPU reads bytes and does what they say. `90` means “do nothing”.',
        body: `
The CPU gives some bytes a meaning: they are **instructions**, also called **opcodes**.

- \`90\` is **nop**: do nothing
- \`C3\` is **ret**: this function is finished
- \`B8 05 00 00 00\` is **mov eax, 5**: put the number 5 in a place called eax

Look at the last one. \`B8\` says “put a number in eax”, and \`05 00 00 00\` is the number 5, lowest byte first. You already knew how to read that.

Writing instructions as words like \`mov eax, 5\` is called **assembly**. A tool that turns bytes into assembly is a **disassembler**. A **debugger** does that too, and also lets you run the program one instruction at a time.
`,
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'You change one byte in a program from `74` to `90`. What did you do?',
        options: ['Deleted the byte, so the file is one byte shorter', 'Replaced an instruction byte with a “do nothing”', 'Nothing: bytes can’t be changed'],
        answer: 1,
        explain: 'The file keeps its size. One byte now says “do nothing”. `74` is a jump, by the way. You just killed your first check without knowing it.',
      },
    ],
  },
  {
    id: 'b02',
    title: 'Meet the CPU',
    minutes: 6,
    xp: 50,
    skills: ['registers', 'stepping'],
    brief: 'Run your first program one instruction at a time.',
    status: 'playable',
    steps: [
      {
        kind: 'read',
        title: 'Registers',
        tldr: 'Registers are the CPU’s own few variables. `eax` is the one you’ll see most.',
        body: `
The CPU has a handful of built-in variables called **registers**. In this trainer you get four: \`eax\`, \`ecx\`, \`edx\` and \`ebx\`. Each holds one 32-bit number.

A real 64-bit CPU has sixteen of them, and they are called \`rax\`, \`rcx\`... The lower half of \`rax\` is still called \`eax\`, so nothing you learn here is wasted.

One more register is special: \`eip\`, the **instruction pointer**. It holds the address of the instruction that runs next.
`,
      },
      {
        kind: 'read',
        title: 'The ten instructions that matter',
        tldr: 'Most code is moving, adding and comparing. Learn these and you can read most of a check.',
        body: `
x86 has hundreds of instructions. A licence check uses about ten. The first operand is the one that gets changed.

- \`mov a, b\`: a = b. Copies, does not move. The most common instruction there is.
- \`add a, b\` / \`sub a, b\`: a = a + b / a = a - b
- \`inc a\` / \`dec a\`: a plus one / a minus one
- \`xor a, b\`: bit by bit, 1 where the two differ. \`xor eax, eax\` **sets eax to 0**, and compilers love it because it is shorter than \`mov eax, 0\`. You will see it at the top of half the functions you open.
- \`cmp a, b\` / \`test a, b\`: compare, change nothing, set the flags. Next mission.
- \`jmp\`, \`je\`, \`jne\`…: go somewhere else. Next mission.
- \`call\` / \`ret\`: run a function / come back from it.
- \`nop\`: do nothing. Your favourite, soon.

Real code adds a few you will meet in Act 1 (\`lea\`, \`movzx\`, \`imul\`, \`shr\`). Same idea every time: read the name, read what changes.
`,
      },
      {
        kind: 'debug',
        title: 'Step through it',
        intro: `
Below is a debugger. The code is in the middle, the registers are on the right. The line with **►** runs next.

It works like **x64dbg**, the debugger you will use on real programs, with the same keys.
`,
        task: 'Press **F8** (or the Step button) until the program is finished. Watch the registers turn red when they change.',
        program: add,
        goal: (s) => s.status === 'done',
        ask: { question: 'What is in `eax` at the end? (as the debugger shows it)', answer: '10' },
        pseudo: `int main(void)
{
    int a = 5;
    int c = 3;
    a = a + c;
    a = a + a;
    return a;
}`,
        hints: ['Each press of F8 runs exactly one line.', 'The debugger shows numbers in hex. 5 + 3 = 8, and 8 + 8 is sixteen, which in hex is...'],
        win: '`00000010`: sixteen, in hex. Debuggers always show hex, and from now on so will we. Open the **Decompiler** tab too: it shows the same program as C code.',
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'What does `eip` hold?',
        options: ['The result of the last calculation', 'The address of the next instruction', 'The number of instructions run so far'],
        answer: 1,
        explain: 'Whoever controls where `eip` goes controls the program. Patching is nothing else.',
      },
    ],
  },
  {
    id: 'b03',
    title: 'The decision',
    minutes: 7,
    xp: 60,
    skills: ['cmp', 'flags', 'conditional jumps'],
    brief: 'Every “wrong password” is a compare and a jump. Find it and bend it.',
    status: 'playable',
    steps: [
      {
        kind: 'chat',
        title: 'Good boy, bad boy',
        lines: [
          { who: 'mov_eax', text: 'every protection ends in a decision. serial right or wrong. registered or not. ten thousand lines of scheme, and at the bottom one jump.' },
          { who: 'mov_eax', text: 'scene words: the message you want is the **goodboy**. the one you don’t want is the **badboy**.' },
          { who: 'you', text: 'and the decision is one instruction?' },
          { who: 'mov_eax', text: 'two. a compare, then a jump that depends on it. watch.' },
        ],
      },
      {
        kind: 'read',
        title: 'Compare, flag, jump',
        tldr: '`cmp` sets the Zero flag when two values are equal. `je` jumps only if that flag is set.',
        body: `
\`cmp a, b\` compares two values. It doesn't change them. It only writes the result into tiny one-bit registers called **flags**.

The one that matters most is **ZF**, the Zero flag:

- the two values are **equal** → ZF = 1
- they are **different** → ZF = 0

Right after the compare comes a **conditional jump**:

- \`je\` = jump if equal (ZF = 1)
- \`jne\` = jump if not equal (ZF = 0)

If the condition is false, the CPU doesn't jump and goes on with the next line.

**The rest of the family.** Same idea, other conditions. You don't need them by heart today, you need to know where to look:

- \`je\` and \`jz\` are one instruction with two names. Same for \`jne\` and \`jnz\`. Tools pick one.
- For **signed** numbers (can be negative): \`jl\` less, \`jle\` less or equal, \`jg\` greater, \`jge\` greater or equal.
- For **unsigned** numbers (sizes, addresses, counts): \`jb\` below, \`jbe\`, \`ja\` above, \`jae\`.
- \`jmp\` asks nothing. It always jumps.

One more instruction sets flags: \`test a, a\`. It asks “is a zero?” and sets ZF = 1 if so. After a function call you will see \`test eax, eax\` far more often than \`cmp eax, 0\`.
`,
      },
      {
        kind: 'debug',
        title: 'Watch the decision',
        intro: 'This program checks a password. You “typed” 7. The right one is 2A.',
        task: 'Step with **F8** up to the `je` line and read the text under the code: is the jump taken? Then run to the end.',
        program: decision,
        goal: (s) => s.status === 'done',
        pseudo: `void check(void)
{
    int typed = 7;
    int right = 0x2A;
    if (typed == right)
        ShowRight();
    else
        ShowWrong();
}`,
        hints: ['After the `cmp`, look at ZF on the right.', 'Keep pressing F8 until the status says Finished.'],
        win: '7 is not 2A, so ZF stayed 0, `je` did not jump, and you fell into the badboy.',
      },
      {
        kind: 'debug',
        title: 'Bend it',
        intro: `
A debugger lets you change things while the program is paused. Including the flags.

This is how you test an idea before you patch anything: stop on the jump, flip the flag, see where it goes. Costs nothing, breaks nothing.
`,
        task: 'Get **Access granted!** without knowing the password. Step to the `je` line, **click ZF** to make it 1, and go on.',
        program: decision,
        goal: (s) => shown(s, 'Access granted') && !shown(s, 'Wrong'),
        hints: ['Press F8 three times: the ► must be on the `je` line.', 'Now click the ZF row on the right (x64dbg wants a double-click there). The line under the code changes to “Jump is taken”.', 'Press F8 until the program is finished.'],
        win: 'The program thinks the passwords matched. You never touched the password. You changed the **decision**. It only holds for this run, though. Next mission: make it stick.',
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'After `cmp eax, ebx`, ZF is 1. What do you know?',
        options: ['eax is zero', 'eax and ebx hold the same value', 'eax is bigger than ebx'],
        answer: 1,
        explain: 'Equal values, so ZF = 1. (It is called the Zero flag because the CPU compares by subtracting: equal values give zero.)',
      },
    ],
  },
  {
    id: 'b04',
    title: 'Your first crack',
    target: 'BlinkNote 1.0 (Blinksoft)',
    minutes: 8,
    xp: 100,
    skills: ['patching', 'nop', 'jump flipping'],
    brief: 'BlinkNote says UNREGISTERED. Change the code so it never says that again.',
    status: 'playable',
    steps: [
      {
        kind: 'chat',
        title: 'The job',
        lines: [
          { who: 'kestrel', text: 'first job, @handle. **BlinkNote 1.0** by Blinksoft. nags on every start.' },
          { who: 'kestrel', text: 'i want it registered. every run, on any box. not only while you sit in the debugger.' },
          { who: 'patchwork', text: 'i run it clean. a flag flipped by hand is not a crack.' },
        ],
      },
      {
        kind: 'read',
        title: 'Three ways to win',
        tldr: 'To patch a decision: remove the jump, turn it around, or make it unconditional.',
        body: `
A patch **changes the bytes of the program**, so the change is there on every run.

For a decision like \`cmp\` + \`jne\` there are three classic moves:

- **NOP it.** Replace the jump with \`nop\`. The program can never jump to the badboy.
- **Flip it.** Change \`jne\` into \`je\`. Now it jumps in the opposite case.
- **Force it.** Change a conditional jump into \`jmp\`, which always jumps. Useful when the jump leads **to** the goodboy.

Which one is right depends on where the jump goes. Read first, then patch.

In the debugger: select a line and press **Space** to type a new instruction. Changed bytes turn **red**.

**The bytes behind the moves.** Old cracks were done in a hex editor, one byte at a time, and people still talk in these bytes:

- \`74\` is \`je\`, \`75\` is \`jne\` (the short forms: one opcode byte, one distance byte)
- \`EB\` is the short \`jmp\`
- \`90\` is \`nop\`

So “flip it” is **74 → 75**. “Force it” is **74 → EB**. “NOP it” is **74 xx → 90 90**. One byte changed, the distance byte stays where it is, and the check is dead.
`,
      },
      {
        kind: 'debug',
        title: 'Crack BlinkNote',
        intro: 'Here is BlinkNote’s start-up check. Run it once with **F9** to see the badboy.',
        task: 'Patch the code so a normal run shows **Thank you for registering!** and never the nag. Then **Restart** and **Run** to prove it.',
        program: firstCrack,
        canPatch: true,
        goal: (s) => shown(s, 'Thank you') && !shown(s, 'UNREGISTERED'),
        pseudo: `void startup(void)
{
    int registered = 0;
    if (registered == 1)
        ShowRegistered();
    else
        ShowNag();
}`,
        hints: [
          'The decision is the `jne 401011` line. Where does it jump to: the goodboy or the badboy?',
          'It jumps to the nag. So it must never jump. Select that line and press **Space**.',
          'Type `nop` and press Enter. Then Restart (Ctrl+F2) and Run (F9).',
        ],
        win: 'Cracked. Two bytes and BlinkNote is registered on every run. There were other ways in: `je` instead of `jne`, or `mov eax, 1` on the first line. **Undo patches** and try them.',
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'A program has `je GOODBOY` and the jump is normally not taken. Which patch fits best?',
        options: ['Replace it with `nop`', 'Change it to `jmp GOODBOY`', 'Leave it and hope'],
        answer: 1,
        explain: 'Here the jump leads **to** the goodboy, so you want it always taken: `jmp`. A `nop` would make sure you never get there.',
      },
      {
        kind: 'hex',
        title: 'In bytes',
        intro: 'Same thing, the way a hex editor sees it.',
        win: '74, 75, EB, 90. Four bytes that cracked more software than any tool.',
        rounds: [
          { ask: 'The file has `74 0C` (a `je`). Which byte do you write over the `74` to make it a `jne`?', answer: '75', hint: 'je is 74, jne is the next one.' },
          { ask: 'And which byte goes over the `74` to make that `je` jump always?', answer: 'EB', hint: 'The byte of the short `jmp`.' },
          { ask: 'You NOP out `75 0C`. How many `90` bytes do you write? (decimal)', answer: '2', hint: 'The jump is two bytes long: opcode and distance.' },
        ],
      },
    ],
  },
  {
    id: 'b05',
    title: 'Ask the function',
    target: 'BlinkNote 1.1 (Blinksoft)',
    minutes: 8,
    xp: 100,
    skills: ['call', 'return values', 'patch the source'],
    brief: 'Blinksoft moved the check into a function. Patch the answer, not the question.',
    status: 'playable',
    steps: [
      {
        kind: 'chat',
        title: 'They updated',
        lines: [
          { who: 'kestrel', text: 'Blinksoft shipped 1.1. the check moved into a function: IsRegistered.' },
          { who: 'mov_eax', text: 'they think that is tidier. it is. for us.' },
          { who: 'mov_eax', text: 'a program asks that function from ten places. patch ten jumps and you miss one. patch the answer and you are done.' },
        ],
      },
      {
        kind: 'read',
        title: 'Calls and their answers',
        tldr: 'A function returns its answer in `eax` (`rax` on 64-bit). Change that answer and every caller believes it.',
        body: `
\`call\` runs a **function**: a piece of code somewhere else that does a job and then comes back with \`ret\`.

By convention the function leaves its answer in **eax** (on 64-bit: **rax**). For a yes/no question that is usually 1 for yes and 0 for no.

So after \`call IsRegistered\` you almost always see a test of eax:

- \`test eax, eax\` sets ZF = 1 when eax is zero
- \`je\` then jumps when the answer was “no”

You could patch that jump. But a real program asks \`IsRegistered\` in ten places, each with its own jump. It is smarter to make the answer itself **1**.

\`call IsRegistered\` is 5 bytes (\`E8\` and a 4-byte distance). \`mov eax, 1\` is also 5 bytes (\`B8 01 00 00 00\`). It doesn't always fit that well. When it does, it is the cleanest patch there is.

**How a call finds its way back.** \`call\` does two things: it writes the address of the next instruction on the **stack**, then jumps to the function. \`ret\` takes that address off the stack again and jumps to it. The stack is a pile of 8-byte values (4-byte in 32-bit code) that the program uses for return addresses, saved registers and local variables. The register \`rsp\` points to the top of it. You will have the stack on screen in x64dbg from the next act on, and the return address on top of it tells you **who called** the function you are standing in.
`,
      },
      {
        kind: 'debug',
        title: 'Change the answer',
        intro: 'BlinkNote 1.1. Step over the `call` once and look at eax to see what the function answers.',
        task: 'Make it show **Licensed copy. Thanks!** without touching the `je` line. Replace the call instead.',
        program: askFunction,
        canPatch: true,
        goal: (s, p) => shown(s, 'Licensed copy') && !shown(s, 'Trial') && p.bytes[7] === 0x74,
        pseudo: `void startup(void)
{
    if (IsRegistered())
        ShowThanks();
    else
        ShowBuyNow();
}`,
        hints: ['Select the first line, `call IsRegistered`, and press **Space**.', 'Type `mov eax, 1`. It has the same length as the call, so nothing else moves.', 'If you changed the `je`, press **Undo patches** first: patchwork checks that it is untouched.'],
        win: 'The program stopped asking. The answer is always yes. On a real target you put `mov eax, 1` + `ret` (bytes `B8 01 00 00 00 C3`) at the first line of IsRegistered itself, and every caller is fixed at once.',
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'Why is patching the check function often better than patching the jump after it?',
        options: ['Functions are easier to find', 'The function is called from many places, and one patch fixes them all', 'Jumps can’t be patched'],
        answer: 1,
        explain: 'One patch at the source beats ten at the symptoms. Lena151 taught that in 2006. Still true.',
      },
    ],
  },
  {
    id: 'b06',
    title: 'Count the bytes',
    target: 'BlinkNote 1.2 (Blinksoft)',
    minutes: 8,
    xp: 120,
    skills: ['instruction length', 'nag removal'],
    brief: 'Remove a nag screen. First the wrong way, so you never do it by accident.',
    status: 'playable',
    steps: [
      {
        kind: 'read',
        title: 'Instructions have a length',
        tldr: 'Instructions are 1 to 15 bytes long. A patch must replace whole instructions.',
        body: `
Instructions don't all have the same size. \`nop\` is 1 byte, a short jump is 2, a \`call\` is 5.

The CPU has no idea where one instruction ends, other than by reading it. So if you overwrite only the **first** byte of a 5-byte call, the 4 bytes that are left get read as a new instruction. Usually that is garbage, and the program crashes.

Debuggers protect you from this with **Fill with NOPs**: the leftover bytes are turned into \`nop\`s too.

You are going to switch that protection off once, on purpose.
`,
      },
      {
        kind: 'debug',
        title: 'Break it on purpose',
        intro: 'BlinkNote 1.2 shows a nag box before it starts. The nag is the first line: a 5-byte `call`.',
        task: 'Select the `call ShowNag` line, press **Space**, type `nop`, **untick “Fill with NOPs”** and press OK. Then run it and watch.',
        program: nag,
        canPatch: true,
        goal: (s, p) => s.status === 'crashed' && p.bytes[0] === 0x90,
        hints: ['The checkbox is in the Assemble box, under the text field.', 'After the patch, look at the second line of the code: it is new, and it is red.', 'Press F9 to run.'],
        win: 'Crash. One `nop`, then four leftover bytes that the CPU tried to read as an instruction. When a patched program crashes, this is the first thing to suspect.',
      },
      {
        kind: 'debug',
        title: 'Now do it right',
        intro: 'Same program, fresh copy.',
        task: 'Remove the nag, this time without breaking anything. The only message left should be **BlinkNote is running.**',
        program: nag,
        canPatch: true,
        goal: (s) => shown(s, 'BlinkNote is running') && !shown(s, 'Please register'),
        pseudo: `void main(void)
{
    ShowNag();
    StartProgram();
}`,
        hints: ['Same as before, but leave “Fill with NOPs” ticked.', 'You should get five `nop` lines where the call was.'],
        win: 'Five `nop`s, no nag, program starts. A full nag removal. You will do the same thing, byte for byte, to a real exe in Act 1.',
      },
      {
        kind: 'chat',
        title: 'Trial over',
        lines: [
          { who: 'patchwork', text: 'ran all three BlinkNote cracks on a clean box. no nags, no crashes. passed.' },
          { who: 'kestrel', text: 'trial over, @handle. you are in. from here it is real .exe files and a real debugger.' },
          { who: 'mov_eax', text: 'same moves. compare, jump, patch. there is just more code standing around them.' },
        ],
      },
    ],
  },
]
