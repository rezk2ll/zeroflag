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
        kind: 'chat',
        title: 'You got an invite',
        lines: [
          { who: 'kestrel', text: 'so you are @handle. mov_eax says you want in.' },
          { who: 'you', text: 'I do. I have never cracked anything though.' },
          { who: 'kestrel', text: 'nobody had, once. we train on our own programs, so nobody gets hurt and nobody gets sued.' },
          { who: 'mov_eax', text: 'first thing: a program is just a long row of numbers. learn to read the numbers and nothing can hide from you.' },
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
        explain: 'Right. The file keeps its size. One byte now says “do nothing”. This is the most used patch in cracking, and you will do it yourself in a few minutes.',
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
        kind: 'debug',
        title: 'Step through it',
        intro: `
Below is a debugger. The code is in the middle, the registers are on the right. The line with **►** runs next.

It works like **x64dbg**, the debugger you will use on real programs, with the same keys.
`,
        task: 'Click the debugger, then press **F8** (or the Step button) until the program is finished. Watch the registers turn red when they change.',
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
        explain: 'Yes. And if you can change where `eip` goes, you decide what the program does. That is the whole trick behind patching.',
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
          { who: 'mov_eax', text: 'every protection ends in a decision. serial right or wrong. registered or not.' },
          { who: 'mov_eax', text: 'we call the message you want the **goodboy** and the one you don’t want the **badboy**.' },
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

If the condition is false, the CPU doesn't jump and simply goes on with the next line.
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

This is how crackers test an idea before they patch anything: stop on the jump, flip the flag, see what happens.
`,
        task: 'Get **Access granted!** without knowing the password. Step to the `je` line, **double-click ZF** to make it 1, and go on.',
        program: decision,
        goal: (s) => shown(s, 'Access granted') && !shown(s, 'Wrong'),
        hints: ['Press F8 three times: the ► must be on the `je` line.', 'Now double-click the ZF row on the right. The line under the code changes to “Jump is taken”.', 'Press F8 until the program is finished.'],
        win: 'The program thinks the passwords matched. You never touched the password: you changed the *decision*. That works on this run only, though. Next mission: make it stick.',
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
          { who: 'kestrel', text: 'first real job, @handle. **BlinkNote 1.0** by Blinksoft. it nags on every start.' },
          { who: 'kestrel', text: 'I want a patched copy that says it is registered. every time, not only in your debugger.' },
          { who: 'patchwork', text: 'and I will test it on a clean run. flipping a flag by hand does not count.' },
        ],
      },
      {
        kind: 'read',
        title: 'Three ways to win',
        tldr: 'To patch a decision: remove the jump, turn it around, or make it unconditional.',
        body: `
A patch **changes the bytes of the program**, so the change is there on every run.

For a decision like \`cmp\` + \`jne\`, crackers have three classic moves:

- **NOP it.** Replace the jump with \`nop\`. The program can never jump to the badboy.
- **Flip it.** Change \`jne\` into \`je\`. Now it jumps in the opposite case.
- **Force it.** Change a conditional jump into \`jmp\`, which always jumps. Useful when the jump leads *to* the goodboy.

Which one is right depends on where the jump goes. Read first, then patch.

In the debugger: select a line and press **Space** to type a new instruction. Changed bytes turn **red**.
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
        win: 'Cracked. Two bytes changed and BlinkNote is registered on every run. There were other ways too: `je` instead of `jne`, or `mov eax, 1` on the first line. Try them with **Undo patches** if you like.',
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'A program has `je GOODBOY` and the jump is normally not taken. Which patch fits best?',
        options: ['Replace it with `nop`', 'Change it to `jmp GOODBOY`', 'Leave it and hope'],
        answer: 1,
        explain: 'Here the jump leads *to* the goodboy, so you want it always taken: `jmp`. A `nop` would make sure you never get there.',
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
          { who: 'kestrel', text: 'Blinksoft shipped 1.1. the check is a function now: IsRegistered.' },
          { who: 'mov_eax', text: 'good for us. a function that answers yes or no is the best place to patch.' },
          { who: 'mov_eax', text: 'programs ask that function from many places. fix the answer once and every place is happy.' },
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

\`call IsRegistered\` is 5 bytes. \`mov eax, 1\` is also 5 bytes. That is not a coincidence you can always count on, but when it fits, it is the cleanest patch there is.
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
        win: 'The program never asks any more: the answer is always yes. In a real program you would put `mov eax, 1` + `ret` at the start of IsRegistered itself, and fix all callers at once.',
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'Why is patching the check function often better than patching the jump after it?',
        options: ['Functions are easier to find', 'The function is called from many places, and one patch fixes them all', 'Jumps can’t be patched'],
        answer: 1,
        explain: 'Exactly. One patch at the source beats ten patches at the symptoms. Lena151 taught this in 2006 and it still holds.',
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
        task: 'Remove the nag so that only **BlinkNote is running.** appears.',
        program: nag,
        canPatch: true,
        goal: (s) => shown(s, 'BlinkNote is running') && !shown(s, 'Please register'),
        pseudo: `void main(void)
{
    ShowNag();
    StartProgram();
}`,
        hints: ['Same as before, but leave “Fill with NOPs” ticked.', 'You should get five `nop` lines where the call was.'],
        win: 'Five `nop`s, no nag, program starts. That is a complete nag removal, and it is byte for byte what you will do to a real program in Act 1.',
      },
      {
        kind: 'chat',
        title: 'Trial over',
        lines: [
          { who: 'patchwork', text: 'tested all three BlinkNote releases on a clean run. they work.' },
          { who: 'kestrel', text: 'boot camp done, @handle. next you get real programs: real .exe files, a real debugger.' },
          { who: 'mov_eax', text: 'same moves. compare, jump, patch. the code around it just gets bigger.' },
        ],
      },
    ],
  },
]
