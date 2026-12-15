// Act 2, mission "No imports, no strings", on ghost64.exe.
// targets/solutions/test_ghost64.py proves the file facts, the hashes and the keygen on the real program;
// the debugger sessions in the text were run in headless x64dbg.
import namesStarter from '../../../targets/solutions/ghost64_names_starter.py?raw'
import { ghostSerial } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

export const ghost: Mission = {
  id: 's15',
  title: 'No imports, no strings',
  target: 'BlinkSync 3.1 (Blinksoft)',
  binary: 'ghost64.exe',
  minutes: 90,
  xp: 650,
  skills: ['API hashing', 'direct syscalls', 'PEB walking', 'export tables'],
  brief: 'A 5 KB program with an empty import table and no readable text. It finds Windows by walking memory, names functions by hash, and calls the kernel itself. Your API breakpoints never fire.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Nothing to hold on to',
      lines: [
        { who: 'patchwork', text: 'BlinkSync 3.1. i learned my lesson, i ran the stealth script from BlinkTimer. `bp NtQueryInformationProcess` never hits.' },
        { who: 'patchwork', text: 'so i went for the message. no strings. went for WriteFile. no hit. went for the imports to see what it does call. there are no imports. the table is empty.' },
        { who: 'kestrel', text: 'it prints text. it has to call something.' },
        { who: 'mov_eax', text: 'it does. it just never asks the loader for it. it finds ntdll in memory on its own, picks functions by a hash of their names, and for the kernel calls it does not even use ntdll’s code. it brings its own `syscall` instruction.' },
        { who: 'mov_eax', text: 'this is how loaders and implants are written. no API name in the file, nothing for a scanner or a breakpoint to match.' },
        { who: 'kestrel', text: '@handle: names for the hashes, and a keygen. show patchwork where the handles are when there are none.' },
      ],
    },
    {
      kind: 'read',
      title: 'What a program normally gives away',
      tldr: 'Imports, strings and API calls are the three free handles. This program removes all three.',
      body: `
Every target so far handed you three things for free:

- **The import table.** A list in the file of every Windows function the program wants, by name. The loader fills in the addresses. You read it and know what the program can do.
- **Strings.** “Wrong serial” sits in the file, and a reference to it sits next to the check.
- **API calls.** To print, the program calls \`WriteFile\`, which calls \`NtWriteFile\` in ntdll, which enters the kernel. A breakpoint on any of those stops it.

\`ghost64.exe\` has none of them:

- **No import table.** Not a short one. None. It was built without the C runtime, so nothing asks for anything.
- **No strings.** Messages are stored encrypted and decrypted on the stack just before use.
- **No API names.** Each function it needs is stored as a 32-bit **hash** of its name.
- **No ntdll for kernel calls.** It only reads the **number** of the system call out of ntdll, and executes \`syscall\` from its own code.

Two things it cannot remove, and they are your way in:

- **ntdll is always there.** Windows maps it into every process before the first instruction runs. So is the PEB, which points to the list of loaded modules.
- **The CPU has to execute it.** A hash must be compared somewhere. A \`syscall\` instruction is two bytes, \`0F 05\`, and it must exist in the program.
`,
    },
    {
      kind: 'checklist',
      title: 'Set up',
      intro: 'A console program again: name and serial on the command line.',
      items: [
        'I downloaded `ghost64.exe` into `C:\\ra`. It is 5632 bytes',
        'In a console: `ghost64.exe kestrel 11111111-22222222` prints the banner and `Wrong serial.`',
        'I loaded it in x64dbg: `init "C:\\ra\\ghost64.exe", "kestrel 11111111-22222222", "C:\\ra"`, F9 to the entry point `140001060`',
        'I set `bp NtWriteFile`, `bp NtQueryInformationProcess`, `bp NtTerminateProcess` and pressed F9. None of them stopped. The program printed its two lines and ended with exit code 1',
        'I looked for text in the file with a hex editor: no “Wrong”, no “serial”, no “ntdll”',
      ],
    },
    {
      kind: 'read',
      title: 'Finding ntdll without asking',
      tldr: 'PEB → loader data → list of modules. Each entry has the DLL’s name and base address. The program hashes the names until one matches.',
      body: `
You met \`gs:[60]\` in “Debugger detected”: the address of the PEB. There it was read for two flags. Here it is the start of a walk.

Search the code for it:

${code(`
findall 140001000, "65488B0425"
`)}

Two hits. One is at the top of the function at \`1400012C0\`:

${code(`
1400012C9  mov rax, qword ptr gs:[60]      ; PEB
1400012D2  mov rdx, qword ptr [rax+18]     ; PEB.Ldr: the loader's bookkeeping
1400012D6  mov rcx, qword ptr [rdx+20]     ; first entry of the list of loaded modules
1400012DA  add rdx, 20                     ; the list head, to know when we are round
   ...     each letter of the name: lower-case it, hash = ror(hash, 13) + letter
140001319  cmp  r8d, 7E3650A2              ; the hash of "ntdll.dll"
140001326  mov  rcx, qword ptr [rcx]       ; no match: next entry
   ...
140001332  movzx r10d, word ptr [rcx+48]   ; length of this entry's file name
14000133C  mov  r9, qword ptr [rcx+50]     ; the name itself, UTF-16
`)}

The loader keeps a linked list with one entry per loaded module: the program itself, ntdll, and whatever else is loaded. Each entry holds the base address (at +20 from where this list points) and the file name. The program walks the list, hashes each name, and takes the base address of the one whose hash is \`7E3650A2\`.

That is \`GetModuleHandle("ntdll.dll")\`, written by hand, with the name replaced by a number.

**The hash.** Start value \`0FF5E7ED\`. For each letter: rotate the hash right by 13 bits, add the letter. The compiler wrote the rotation as \`rol r8d, 13\`, which is hex 13: left by 19 is the same as right by 13.

Rotate-right-13-and-add is the oldest API hash there is. It comes from shellcode, and it is still everywhere. The classic starts from 0. A different start value, like here, is enough to make every published hash table useless.
`,
    },
    {
      kind: 'read',
      title: 'Finding a function without its name',
      tldr: 'A DLL carries a table of the names it exports. Hash each name, compare with the wanted number, take the address that belongs to it.',
      body: `
With the base of ntdll, the program needs functions. A DLL lists what it offers in its **export table**: an array of names, and an array of addresses. \`GetProcAddress\` searches the names. So does the function at \`1400013C0\`, with one difference:

${code(`
1400013CD  mov eax, dword ptr [rcx+3C]            ; where the PE header starts
1400013D0  mov eax, dword ptr [rcx+rax+88]        ; the export table
1400013D7  mov r8d, dword ptr [rcx+rax+18]        ; how many names
   ...
14000142A  mov r15d, 0FF5E7ED                     ; hash = start value
140001430  mov r12d, r15d
140001433  rol r12d, 13                           ; ror 13
14000143B  add r15d, r12d                         ; + letter
   ...     until the 0 at the end of the name
14000144B  cmp r15d, edx                          ; is this the hash I was asked for?
14000144E  jne 140001410                          ; no: next name
   ...     yes: look up the address that belongs to this name
`)}

It is called with the wanted hash in EDX. Five times in total, from the start of the program:

${code(`
1400010A2  mov edx, 73F5CB9F      then call 1400013C0      ; a function, kept in RSI
1400010B2  mov edx, 536E8037      then call 1400013C0      ; a function, kept in RDI
1400010C2  mov edx, 37E8391F      then call 140001470      ; a syscall number
1400010D5  mov edx, 746DB96D      then call 140001470      ; a syscall number
1400010F3  mov edx, 198F8779      then call 140001470      ; a syscall number
`)}

A hash cannot be run backwards. It does not have to be. The program picks from ntdll's export names, about 2500 of them, and so can you: hash every one and see which gives \`73F5CB9F\`.

${code(namesStarter)}

It needs \`pefile\` (\`pip install pefile\`). Fill in the hash and run it.

**The lazy way**, when you can run the program: let it do the work. Put a breakpoint right after a lookup returns, and look at RAX. x64dbg knows the names of ntdll's functions:

${code(`
bp 1400010AC
`)}

F9, and the register panel shows RAX with a name next to it. Do both. The static way works on a sample you cannot or should not run. The dynamic way takes ten seconds.
`,
    },
    {
      kind: 'hex',
      title: 'Check your hash',
      intro: 'From your finished `ghost64_names.py`. Add a `print` if you need one.',
      rounds: [
        { ask: 'Your hash of the name `NtClose`?', answer: 'DB914A01', hint: 'Start at 0FF5E7ED. Per letter: `h = ((h >> 13) | (h << 19)) + letter`, cut to 32 bits.' },
        { ask: 'Your hash of `RtlGetVersion`?', answer: 'C7498190', hint: 'Same function. Names are hashed exactly as written, upper and lower case matter here.' },
        { ask: 'The program’s hash for the module name. Which constant is compared at `140001319`?', answer: '7E3650A2', hint: 'It is in the listing two steps back. The module name is lower-cased first: `ntdll.dll`.' },
      ],
      win: 'Your hash agrees with the program’s. Every constant in this binary is a name again.',
    },
    {
      kind: 'quiz',
      title: 'Name the hashes',
      question: 'Your script’s output for `73F5CB9F` and `536E8037`, the two functions the program keeps in RSI and RDI and calls in the serial check:',
      options: [
        '`RtlComputeCrc32` and `RtlUpcaseUnicodeChar`',
        '`RtlHashUnicodeString` and `RtlDowncaseUnicodeChar`',
        '`NtWriteFile` and `NtClose`',
        '`RtlRandomEx` and `RtlComputeCrc32`',
      ],
      answer: 0,
      explain: 'A CRC-32 and an upper-casing function. That already tells you most of the serial algorithm before you read one line of it: the name is upper-cased and checksummed. The other three hashes are NtWriteFile, NtTerminateProcess and NtQueryInformationProcess.',
    },
    {
      kind: 'read',
      title: 'Its own door to the kernel',
      tldr: 'An Nt function in ntdll is four instructions around a number. The program copies the number and runs its own syscall. A breakpoint on ntdll’s copy guards a door nobody uses.',
      body: `
Look at what \`NtWriteFile\` in ntdll actually is. In x64dbg: Ctrl+G, \`NtWriteFile\`.

${code(`
4C 8B D1          mov r10, rcx
B8 08 00 00 00    mov eax, 8            ; the system call number
   ...            (a test for an old compatibility mode)
0F 05             syscall
C3                ret
`)}

That is the whole function. All the work happens in the kernel. The user-mode part puts a number in EAX and executes \`syscall\`. Every \`Nt\` function looks like this, with a different number.

So a program does not need ntdll's function. It needs the number. The function at \`140001470\` gets it:

${code(`
14000147A  call 1400013C0                       ; find the function by hash
140001486  cmp  dword ptr [rax], B8D18B4C       ; does it start with 4C 8B D1 B8 ?
   ...     yes: the number is the 4 bytes after that, at +4
`)}

And the function at the very top of the code, \`140001000\`, uses it:

${code(`
140001004  mov eax, ecx                         ; the number
140001006  mov r10, rdx                         ; first argument
   ...     shuffle the other arguments into place
140001058  syscall
14000105E  ret
`)}

Now your setup step makes sense. \`bp NtWriteFile\` puts a breakpoint on ntdll's four instructions. The program never executes them.

**And the breakpoint did not even disturb it.** A software breakpoint replaces the first byte of the function with \`CC\`. The program reads those bytes to find the number, and \`CC 8B D1 B8\` is not \`4C 8B D1 B8\`. A simple version of this trick would fail right there. This one looks at the neighbour:

${code(`
140001492  cmp dword ptr [rax+20], B8D18B4C     ; the next stub, 20h bytes further
   ...     its number, minus 1
`)}

The stubs sit in ntdll 20h bytes apart with their numbers in order, so the neighbour's number minus one is the right one. This is not about your debugger. Security products hook these same functions by overwriting their first bytes, and this is how implants walk around the hooks. The two versions of the trick are known as Hell's Gate and Halo's Gate.

**The system call numbers are not fixed.** They can change with every Windows build, which is the reason programs read them from ntdll at run time and do not hard-code them.

**So where do you break?** On the one thing the program cannot outsource:

${code(`
findall 140001000, "0F05"
`)}

One hit. One \`syscall\` instruction for the whole program. A breakpoint there shows every kernel call it makes: the number in EAX, the arguments in R10, RDX, R8, R9 and on the stack.

${code(`
bp 140001058
`)}

Restart, go to the entry point, set it, and press F9 until the program ends. Look at EAX and RDX each time.
`,
    },
    {
      kind: 'hex',
      title: 'Every kernel call it makes',
      intro: 'Breakpoint on the `syscall` instruction, name `kestrel`, serial `11111111-22222222`.',
      rounds: [
        { ask: 'The address of the only `syscall` instruction in the program?', answer: '140001058', hint: '`findall 140001000, "0F05"` and look in the References tab, or read it off the listing.' },
        { ask: 'How many times do you stop there before the program ends?', answer: '4', hint: 'One question, two lines of text, one exit.' },
        { ask: 'First stop: what is in RDX?', answer: '7', hint: 'The second argument. You know this number from “Debugger detected”: it is an information class.' },
        { ask: 'Last stop: what is in RDX?', answer: '1', hint: 'The exit code. This call is NtTerminateProcess.' },
      ],
      win: 'Class 7 is ProcessDebugPort. The first thing this program does, before it prints a word, is ask the kernel whether you are there. Your stealth script was waiting at a function it never called.',
    },
    {
      kind: 'read',
      title: 'The check behind the door',
      tldr: 'Same quiet trick as in BlinkTimer, through the private syscall. Fix the answer at the syscall instruction, then the compare tells the truth.',
      body: `
The first call is \`NtQueryInformationProcess(-1, 7, buffer, 8, 0)\`, by number. What happens to the answer:

${code(`
14000112F  call 140001000                       ; the syscall
140001134  mov  r14d, 5EC0DE5A
14000113A  and  r14d, dword ptr [rbp+8]         ; the debug port: 0, or FFFFFFFF under a debugger
   ...
1400011D0  xor  r14d, 6B10C5ED                  ; the key. Clean: 6B10C5ED
`)}

Quiet again: under a debugger the key is \`6B10C5ED ^ 5EC0DE5A\`. \`hide\` does not help, the port lives in the kernel. Your script from “Debugger detected” does not help, it waits in ntdll.

The fix is the same idea at a different address. Stop at the \`syscall\`, remember the buffer, step over, rewrite:

${code(`
bp 140001058
`)}

F9 to the first stop. Then:

${code(`
var buf
mov buf, r8
sto
memset buf, 0, 8
`)}

\`sto\` is one step over. Take the buffer address **before** the step: the kernel does not promise to keep your registers.

Then the check itself:

${code(`
1400011F0  movzx ecx, byte ptr [rbp+r15-30]     ; a letter of the name
1400011F6  call rdi                             ; RtlUpcaseUnicodeChar
1400011F8  mov  byte ptr [rbp+r15-30], al       ; ... back into the name
   ...
14000120A  xor  ecx, ecx
14000120F  call rsi                             ; RtlComputeCrc32(0, name, length)
140001211  mov  ecx, eax
140001213  xor  ecx, r14d                       ; crc ^ key
140001216  cmp  dword ptr [rbp+14], ecx         ; first half of your serial
140001219  jne  140001268
14000121B  rol  eax, B
14000121E  imul eax, eax, 1000193               ; rol(crc, 11) * 01000193
140001224  add  r14d, ebx                       ; key + length
140001227  add  r14d, eax
14000122A  cmp  dword ptr [rbp+18], r14d        ; second half
`)}

Without the two names this is two calls through registers into nowhere. With them it is four lines of Python. \`RtlComputeCrc32\` with a start value of 0 is the ordinary CRC-32: \`zlib.crc32\`.

The name is upper-cased first. \`kestrel\` and \`KESTREL\` get the same serial.
`,
    },
    {
      kind: 'hex',
      title: 'Two keys',
      intro: 'Name `kestrel`. Breakpoint at `140001216`, where ECX holds the first half the program wants.',
      rounds: [
        { ask: 'ECX at `140001216` when you did **not** fix the debug port?', answer: '17A51F5E', hint: 'Just `bp 140001216` and F9 from the entry point.' },
        { ask: 'ECX at `140001216` when you zeroed the buffer after the first syscall?', answer: '4965C104', hint: 'The four commands from the last step at the first stop on `140001058`, then `bp 140001216` and F9.' },
        { ask: 'The clean key, the constant at `1400011D0`?', answer: '6B10C5ED', hint: 'It is in the listing: `xor r14d, …`.' },
      ],
      win: '`17A51F5E` is the serial of a program that knows it is watched. `4965C104` is the real one, and `4965C104 ^ 6B10C5ED` is the CRC-32 of `KESTREL`.',
    },
    {
      kind: 'serial',
      title: 'Keygen',
      intro: 'Write the keygen from the listing: upper-case the name, CRC-32, the two formulas. Check each serial on the real program in a console.',
      names: ['offby1', 'mov_eax', 'nfo'],
      serialFor: ghostSerial,
      ignoreCase: true,
      hints: [
        'First half: `crc ^ 6B10C5ED`. Second half: `rol(crc, 11) * 01000193 + length + 6B10C5ED`, cut to 32 bits.',
        '`crc = zlib.crc32(name.upper().encode())`. Rotate left by 11: `((crc << 11) | (crc >> 21)) & 0xFFFFFFFF`.',
        'For `kestrel` your keygen must print `4965C104-33E8CEDD`.',
      ],
      win: 'Accepted outside the debugger, all three. patchwork: “so the handles were the PEB and two bytes of syscall. noted.”',
    },
    {
      kind: 'read',
      title: 'What you can do now',
      tldr: 'No imports and no strings means look one level down: the PEB walk, the hash compare, the syscall instruction.',
      body: `
When a binary shows you nothing, look for the things it cannot hide:

- **A PEB read:** \`gs:[60]\` (or \`fs:[30]\` in 32-bit code). A program that reads the PEB by hand is finding modules or checking for you.
- **An export walk:** the offsets \`3C\`, \`88\`, \`18\`, \`1C\`, \`20\`, \`24\` in one function. That is a walk through a PE header to the export table. The loop inside it is the hash.
- **API hashes:** constants like \`73F5CB9F\` passed to that function. Hash the export names of the DLL yourself and match them, or break after the lookup and read the name off the register.
- **A syscall outside ntdll:** the bytes \`0F 05\` in the program's own code. A private door to the kernel. Break on it and you see every call, with EAX as the number.
- **The stub signature:** \`4C 8B D1 B8\` as a constant. Somebody is reading system call numbers out of ntdll's stubs.

What real ones add:

- **More DLLs.** kernel32 and others are found the same way, or loaded through a hashed \`LdrLoadDll\`.
- **Hash per build.** A new start value or a new mix for every sample, so that hash lists do not carry over. Your method does not care: you hash the candidates with whatever the sample uses.
- **Indirect syscalls.** The program sets up the registers itself but **jumps into ntdll** to a \`syscall\` instruction there, so that the kernel sees a return address inside ntdll and nothing looks out of place. Then there is no \`0F 05\` in the program at all, and you look for the jump into the middle of an ntdll stub.
- **Strings built at run time everywhere**, decrypted for one call and wiped after.

And the limit of all of it: the kernel call still happens. A tool that watches from the kernel, or the CPU itself, sees \`NtWriteFile\` no matter who executed the instruction. That is the other side of this game, and it comes back in “Ring 0 is watching”.
`,
    },
    {
      kind: 'chat',
      title: 'End of the act',
      lines: [
        { who: 'patchwork', text: 'no imports, no strings, no ntdll. and it still had to call the kernel. so did all of them.' },
        { who: 'mov_eax', text: 'that is the whole act. packers, layers, traps, a debugger that lies to itself. every one of them had to run on a real CPU in the end, and you were there when it did.' },
        { who: 'kestrel', text: 'you read all of it one instruction at a time. next act, the machine reads it back to you in C. keep the habit: the C has opinions, the instructions do not.' },
      ],
    },
  ],
}
