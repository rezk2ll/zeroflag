// Act 1: real programs, a real debugger. The app serves the targets and checks the result.
import { checkKeyfile, checkReversemePatch, keygenmeSerial } from '@/lib/checks'
import type { Mission, Run64 } from '../types'

const goodboy = (r: Run64) => r.boxes.some((b) => b.startsWith('You really did it'))
const WINMAIN: [number, number] = [0x140001000, 0x140001103]

export const classic: Mission[] = [
  {
    id: 'c01',
    title: 'Gear up',
    minutes: 10,
    xp: 60,
    skills: ['x64dbg', 'setup'],
    brief: 'Install the debugger and run your first real target.',
    binary: 'reverseme64.exe',
    status: 'playable',
    steps: [
      {
        kind: 'chat',
        title: 'Real tools now',
        lines: [
          { who: 'kestrel', text: 'boot camp is over. from here the targets are real Windows programs.' },
          { who: 'mov_eax', text: 'you need one tool today: **x64dbg**. free, open source, and it looks like the trainer you just used.' },
          { who: 'patchwork', text: 'our targets are not signed, so Windows will ask if you are sure. they are ours. the source is in the repo if you want to read it first.' },
        ],
      },
      {
        kind: 'read',
        title: 'What you need',
        tldr: 'Windows 10 or 11 (64-bit), x64dbg, and a folder for the targets.',
        body: `
**x64dbg** is the debugger. Get the latest snapshot from its own site, **x64dbg.com**, and unzip it anywhere. Inside \`release\\x64\` is \`x64dbg.exe\`: that is the one for 64-bit programs.

The **targets** come from this app: the download link at the top of each mission, or all of them in the **Vault**.

Two things that will happen, so they don't worry you:

- Windows SmartScreen says “unrecognised app” the first time. Click **More info → Run anyway**.
- Later in the course, packed and patched files can make antivirus programs nervous, because packers are also used by malware. A separate work folder (or a virtual machine) keeps things tidy.
`,
      },
      {
        kind: 'checklist',
        title: 'Ready check',
        intro: 'Tick each one when it is done. Take your time: this is the only setup in the whole act.',
        items: [
          'I unzipped x64dbg and can start `release\\x64\\x64dbg.exe`',
          'I made a work folder, like `C:\\ra`',
          'I downloaded **reverseme64.exe** (link at the top of this page) into it',
          'I ran reverseme64.exe by double-clicking it, and it showed a message and closed',
        ],
      },
      {
        kind: 'quiz',
        title: 'What did it say?',
        question: 'Which message did reverseme64.exe show you?',
        options: ['“Wrong serial number”', '“Evaluation period out of date. Purchase new license”', '“You really did it! Congratz !!!”'],
        answer: 1,
        explain: 'That is the badboy. Always run a target first and write down exactly what it says: those words are your first way in.',
      },
      {
        kind: 'read',
        title: 'Open it in x64dbg',
        tldr: 'F3 opens a program. F9 runs to the entry point. Same keys as the trainer.',
        body: `
Start x64dbg and press **F3** to open \`reverseme64.exe\`.

The debugger stops first inside Windows itself (\`ntdll\`). Press **F9** once: now you are at the program's **entry point**, \`140001110\`, and the title bar shows the module name \`reverseme64.exe\`.

What you see is the trainer, grown up:

- the middle is the code, with address, bytes and instruction
- top right are the registers: \`RAX\`, \`RCX\`... and \`RIP\` instead of eip
- under the registers are the flags, with **ZF** among them
- bottom left is the **dump** (memory as hex), bottom right the **stack**

The keys you know still work: **F8** step, **F9** run, **F2** breakpoint, **Space** assemble, **Ctrl+F2** restart.

Close x64dbg when you have looked around. The next mission is the job.
`,
      },
    ],
  },
  {
    id: 'c02',
    title: 'The keyfile gate',
    target: 'Key File ReverseMe 64',
    binary: 'reverseme64.exe',
    minutes: 20,
    xp: 200,
    skills: ['string references', 'API calls', 'near jump', 'saving a patch'],
    brief: 'The program wants a keyfile you don’t have. Patch it so it stops asking.',
    status: 'playable',
    steps: [
      {
        kind: 'chat',
        title: 'The job',
        lines: [
          { who: 'kestrel', text: 'target: **Key File ReverseMe 64**. it refuses to run without a licence file.' },
          { who: 'kestrel', text: 'I want a patched .exe that shows the goodboy on a machine with no keyfile at all.' },
          { who: 'patchwork', text: 'drop the patched file on the last step and I check it. the file stays in your browser.' },
        ],
      },
      {
        kind: 'read',
        title: 'Let the strings lead you',
        tldr: 'Search the program’s text strings and double-click the interesting one.',
        body: `
Open \`reverseme64.exe\` in x64dbg and press **F9** to reach the entry point.

The code you land in is start-up code that the compiler adds. The interesting part is elsewhere, and the program's own texts will take you there.

Right-click in the code → **Search for → Current Module → String references**. Among the results:

- \`"Keyfile.dat"\`
- \`"Evaluation period out of date. Purchase new license"\`
- \`"Keyfile is not valid. Sorry."\`
- \`"You really did it! Congratz !!!"\`

So there is a file name, two badboys and a goodboy. **Double-click \`"Keyfile.dat"\`.**
`,
      },
      {
        kind: 'read',
        title: 'Read the check',
        tldr: 'CreateFileA tries to open the keyfile. If it returns -1, you get the badboy.',
        body: `
You land at \`140001025\`. This is what is there:

- \`140001025\` loads the address of \`"Keyfile.dat"\` into **rcx**
- \`14000103A\` is \`call CreateFileA\`: Windows, please open this file
- \`140001040\` is \`cmp rax, -1\`
- \`140001044\` is \`jne 14000104F\`
- \`140001046\` loads the “Evaluation period out of date” text: **the badboy**

On 64-bit Windows the first four arguments of a function go in **rcx, rdx, r8, r9**, and the answer comes back in **rax**.

\`CreateFileA\` answers with a handle to the file, or with **-1** (\`FFFFFFFFFFFFFFFF\`) when it can't open it.

Try it: put a breakpoint (**F2**) on \`14000103A\`, press **F9**, then **F8** once to step over the call. Look at RAX.
`,
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'There is no Keyfile.dat. After the `cmp rax, -1`, what happens at `jne 14000104F`?',
        options: [
          'ZF = 1, the jump is not taken, and the program falls into the badboy',
          'ZF = 0, the jump is taken, and the program reads the keyfile',
          'The program crashes because the file is missing',
        ],
        answer: 0,
        explain: 'rax is -1, the compare says “equal”, ZF = 1, and `jne` only jumps when ZF = 0. So no jump, and the next line is the badboy.',
      },
      {
        kind: 'read',
        title: 'Why flipping the jump is not enough',
        tldr: 'After the first check come more checks. Jump over all of them at once.',
        body: `
In boot camp you would now flip the \`jne\`. Try it the way crackers test an idea: stop on the \`jne\`, double-click **ZF**, and step on.

You get past the first badboy. Then the program calls \`ReadFile\` with a file that was never opened, that fails, and you land at \`1400010B8\`: **“Keyfile is not valid. Sorry.”** A second badboy.

Scroll down a little and look at the end of the function:

- \`1400010B8\` the second badboy
- \`1400010DF\` loads “You really did it! Congratz !!!”: **the goodboy**

Between the first check and the goodboy are three more checks. You don't need to beat them one by one today (that is the next mission). You can jump over all of them: straight from \`140001040\` to \`1400010DF\`.
`,
      },
      {
        kind: 'debug64',
        title: 'Rehearse it here',
        intro: `
Below is the **real** \`reverseme64.exe\`, the same bytes you downloaded, running in a small CPU inside this page. Windows functions like \`CreateFileA\` are played by stand-ins, and the **Windows calls** tab shows what each one answered.

Use it to try your idea before you do it for real. It is a rehearsal: the hand-in at the end has to come from x64dbg on your own machine.
`,
        task: 'There is no keyfile. Patch the program so that it shows **You really did it! Congratz !!!** anyway. Select a line, press **Space**, type the new instruction.',
        binary: 'reverseme64.exe',
        start: 0x140001000,
        view: WINMAIN,
        canPatch: true,
        goal: (r) => goodboy(r) && !r.hasFiles,
        hints: [
          'Run it once with **F9** and open the **Windows calls** tab: `CreateFileA` did not find the file.',
          'The goodboy text is loaded at `1400010DF`. You want to get there right after the `call` to CreateFileA returns.',
          'Select the `cmp rax, ...` line at `140001040`, press **Space** and type `jmp 0x1400010DF`.',
        ],
        win: 'It works here. The bytes you just wrote are `E9 9A 00 00 00`: a near jump, 5 bytes, over the `cmp` and into the first byte of the `jne`. Now do the same on your machine.',
      },
      {
        kind: 'read',
        title: 'Patch and save',
        tldr: 'In x64dbg: assemble `jmp 0x1400010DF` at 140001040, then Ctrl+P → Patch File.',
        body: `
Now for real, in x64dbg on your own machine. Restart with **Ctrl+F2** and press **F9** to get back to the entry point.

- Press **Ctrl+G**, type \`140001040\`, Enter.
- Press **Space** and type \`jmp 0x1400010DF\`. Leave **Fill with NOPs** ticked. OK.
- The new bytes show in red: \`E9 9A 00 00 00\`.

Why there, and not on the \`jne\` itself? The \`jne\` is a **short jump**: 2 bytes, and it reaches 127 bytes at most. The goodboy is further away, so you need a **near jump**, which is 5 bytes. At \`140001040\` it replaces the \`cmp\` (4 bytes) and the first byte of the \`jne\`. You counted bytes in boot camp for exactly this.

Now make it permanent: press **Ctrl+P**, click **Patch File**, and save as \`reverseme64_patched.exe\`.

Run the patched file outside the debugger. You should see the goodboy.
`,
      },
      {
        kind: 'upload',
        title: 'Hand it in',
        intro: 'Drop your patched .exe here. patchwork follows your code from the `CreateFileA` call, with no keyfile present, and checks that it arrives at the goodboy.',
        accept: '.exe',
        check: checkReversemePatch,
        hints: [
          'If the check says “unpatched”: Ctrl+P only lists patches made in this session. Assemble first, then Ctrl+P → Patch File.',
          'The jump must go to `1400010DF`, the line that loads the goodboy text.',
          'Any patch that gets there counts, not only the one in the text. A jump at `140001046` works too.',
        ],
        win: 'Verified: with no keyfile, your patched program walks straight to the goodboy. That is a real crack of a real .exe.',
      },
    ],
  },
  {
    id: 'c03',
    title: 'Forge the keyfile',
    target: 'Key File ReverseMe 64',
    binary: 'reverseme64.exe',
    minutes: 20,
    xp: 220,
    skills: ['reading a loop', 'ReadFile', 'keyfiles'],
    brief: 'No patch this time. Read what the program wants in its keyfile, and make one.',
    status: 'playable',
    steps: [
      {
        kind: 'chat',
        title: 'The clean way',
        lines: [
          { who: 'mov_eax', text: 'patching is quick. but a patched file has changed bytes, and some programs check themselves.' },
          { who: 'mov_eax', text: 'the clean way: give the program exactly what it wants. then the original file runs, untouched.' },
          { who: 'kestrel', text: 'use the ORIGINAL reverseme64.exe. make me a Keyfile.dat it accepts.' },
        ],
      },
      {
        kind: 'read',
        title: 'Get past the first check, honestly',
        tldr: 'Create any Keyfile.dat next to the program, and the first check passes by itself.',
        body: `
In your work folder, make a text file called \`Keyfile.dat\` with a few letters in it, next to \`reverseme64.exe\`. (Make sure Windows doesn't secretly call it \`Keyfile.dat.txt\`.)

Run the program. The message has changed: **“Keyfile is not valid. Sorry.”** The file opens now, so the first check passes. The program doesn't like what is *in* the file.

Open the program in x64dbg again and go to \`14000104F\` (**Ctrl+G**), where the code continues after the first check.
`,
      },
      {
        kind: 'read',
        title: 'Three more checks',
        tldr: 'Every jump to 1400010B8 is one rule the keyfile must pass.',
        body: `
Everything that jumps to \`1400010B8\` (the second badboy) is a rule. There are three:

- \`140001079\` \`call ReadFile\`, then \`test eax, eax\` and \`je 1400010B8\`: the file must be readable. It reads at most 46h = 70 bytes.
- \`14000108C\` \`cmp dword ptr [rbp-4], 0x10\` then \`jb 1400010B8\`: \`[rbp-4]\` is where ReadFile wrote **how many bytes it read**. \`jb\` means “jump if below”.
- \`1400010B3\` \`cmp eax, 8\` then \`jge 1400010DF\`: \`jge\` means “jump if greater or equal”, and it jumps **to the goodboy**. If it doesn't jump, the next line is the badboy.

So eax must be at least 8 when the program gets there. Where does eax come from? From the loop just above it.
`,
      },
      {
        kind: 'quiz',
        title: 'Rule one',
        question: '`cmp dword ptr [rbp-4], 0x10` + `jb badboy`. What does the keyfile need?',
        options: ['Exactly 10 bytes', 'At least 16 bytes', 'At most 16 bytes'],
        answer: 1,
        explain: '0x10 is 16, and the badboy comes when the count is *below* it. So 16 bytes or more.',
      },
      {
        kind: 'read',
        title: 'The loop',
        tldr: 'Put a breakpoint in the loop and watch it eat your file one character at a time.',
        body: `
This is the loop, from \`1400010A0\` to \`1400010B1\`:

- \`1400010A7\` \`movzx ecx, byte ptr [rsi]\`: take the next character of the file into ecx
- \`1400010AA\` \`cmp ecx, 0x47\`
- \`1400010AD\` \`je 1400010A0\`: if equal, go to the line that does \`add eax, 1\`
- \`1400010AF\` \`test ecx, ecx\` and \`jne 1400010A3\`: if the character is not zero, move on to the next one
- a zero byte ends the loop

So eax **counts** something: how often the character with code \`0x47\` appears, up to the first zero byte.

Put a breakpoint on \`1400010AA\`, run with **F9**, and press F9 again and again. Each time, ECX holds the next character of your file. x64dbg even shows you which letter a code is, next to the register.

Which character is \`0x47\`? Find out, then build the keyfile.
`,
      },
      {
        kind: 'debug64',
        title: 'Try keyfiles here',
        intro: `
The real program again, in the page. This time you may not patch anything.

Open the **Files** tab under the code and create a \`Keyfile.dat\`. Then put a breakpoint on \`1400010AA\` (click the dot left of the address), press **F9** a few times and watch **RCX**: it holds the character the loop is looking at.
`,
        task: 'Without patching, make the program show **You really did it! Congratz !!!** by giving it a keyfile it accepts.',
        binary: 'reverseme64.exe',
        start: 0x140001000,
        view: WINMAIN,
        canFiles: true,
        goal: (r) => goodboy(r) && !r.patched,
        hints: [
          'Start with a file containing `ABCDEFGH`. Which message do you get, and what does the **Windows calls** tab say ReadFile read?',
          'Rule one is the size: 16 bytes or more. Rule two is the count in `eax` when the loop ends.',
          'The loop adds 1 to eax each time the character is `0x47`. Put the alphabet in the file and see at which letter the `je` is taken.',
        ],
        win: 'The untouched program accepts your keyfile. Now make the same file on your disk, next to the real reverseme64.exe, and run it there.',
      },
      {
        kind: 'upload',
        title: 'Hand it in',
        intro: 'Drop your **Keyfile.dat** here. It is checked with the same rules the program uses. Test it with the original program first: that is the real proof.',
        accept: '.dat,.txt,*',
        check: checkKeyfile,
        hints: [
          'Two rules: the size, and the count from the loop.',
          '`0x47` is a capital letter. In x64dbg, look at ECX at the breakpoint when your file contains the alphabet.',
          'Sixteen capital G’s in a row satisfy both rules.',
        ],
        win: 'Accepted. The untouched program now shows the goodboy, because you gave it what it asked for. You read a loop in assembly and understood it: that is the skill behind every keygen.',
      },
    ],
  },
  {
    id: 'c04',
    title: 'KeygenMe',
    target: 'KeygenMe 64',
    binary: 'keygenme64.exe',
    minutes: 30,
    xp: 350,
    skills: ['serial fishing', 'reading an algorithm', 'keygen'],
    brief: 'First fish a serial out of memory. Then write the keygen and make keys for the whole crew.',
    status: 'playable',
    steps: [
      {
        kind: 'chat',
        title: 'Top of the bill',
        lines: [
          { who: 'kestrel', text: '**KeygenMe 64**. name and serial. a patch is not good enough this time.' },
          { who: 'kestrel', text: 'I want working serials. first yours, then one for each of us.' },
          { who: 'mov_eax', text: 'the program has to know the right serial to compare yours with it. so at some moment the right one sits in memory. go fishing.' },
        ],
      },
      {
        kind: 'read',
        title: 'Find the compare',
        tldr: 'Break on the string compare: one argument is your serial, the other is the right one.',
        body: `
Download \`keygenme64.exe\`, run it, and try any name and serial: **“Sorry, wrong serial. Try again!”**

Open it in x64dbg, **F9** to the entry point, and search the string references again. Double-click the “Sorry, wrong serial” string and look just above it:

- \`1400014BF\` \`call wsprintfA\`: builds a text
- \`1400014C5\` \`lea rdx, [rbp-0x40]\`
- \`1400014C9\` \`mov rcx, rdi\`
- \`1400014CC\` \`call lstrcmpA\`: compares two texts, answers 0 when they are the same
- \`1400014D2\` \`test eax, eax\` and \`je 1400014EF\`: same → goodboy

\`lstrcmpA\` gets its two texts in **rcx** and **rdx**. One of them is what you typed.
`,
      },
      {
        kind: 'read',
        title: 'Go fishing',
        tldr: 'Breakpoint on 1400014CC, click Check, and read RCX.',
        body: `
Put a breakpoint (**F2**) on \`1400014CC\` and press **F9** so the program runs and shows its window.

Type **your handle** as the name (exactly as in the next step) and any serial. Click **Check**.

x64dbg stops on the \`call lstrcmpA\`. Look at the registers: next to **RCX** and **RDX** x64dbg shows the text each one points to. One is your wrong serial. The other is the serial the program wanted.

That is **serial fishing**. You didn't understand one line of the algorithm, and you still have a valid key.
`,
      },
      {
        kind: 'serial',
        title: 'Your own serial',
        intro: 'Enter the serial you fished for your handle.',
        names: ['@handle'],
        serialFor: keygenmeSerial,
        hints: ['The name must match exactly, capitals included.', 'The right serial is the text at RCX. It looks like `123456-1F4`: a decimal number, a dash, a hex number.'],
        win: 'Valid. One name down. But the crew wants keys for everybody, and fishing each one is slow. Time to read the algorithm.',
      },
      {
        kind: 'read',
        title: 'Read the algorithm',
        tldr: 'Per character: square it, add half of it. Then multiply by the length, xor, and print.',
        body: `
The serial is built just above the compare. Read upwards from \`1400014BF\`.

**The end of it** (\`1400014A2\` to \`1400014BF\`):

- \`imul r8d, eax\`: total × eax. Check in the debugger what eax holds here: it is the **length of the name**.
- \`xor r8d, 0x151\`
- \`imul r9d, eax, 0x64\`: a second number, length × 64h
- \`wsprintfA\` with the format \`"%u-%X"\`: the first number in decimal, a dash, the second in hex capitals

**The loop** (\`140001480\` to \`1400014A0\`) runs once per character of the name:

- \`movzx r8d, byte ptr [...]\`: the character
- \`imul r10d, r8d\` (after a copy): the character times itself
- \`shr r8d, 1\`: the character shifted right by one bit, which is the same as halved
- two \`add\`s put both into the running total

Above that loop is a block full of \`xmm\` registers. That is the same loop, written by the compiler to do eight characters at a time. You can ignore it, or do what people do today: open the file in **Ghidra** and let the decompiler show the loop as four lines of C. Act 3 is about exactly that.

All numbers are 32 bits. If your language has bigger numbers, cut the total back to 32 bits (\`& 0xFFFFFFFF\`).
`,
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'For the name `AB` (A = 65, B = 66), what is the total before the multiply?',
        options: ['65² + 66² = 8581', '65² + 32 + 66² + 33 = 8646', '(65 + 66)² = 17161'],
        answer: 1,
        explain: 'Each character adds its square and its half (rounded down). Times the length 2 is 17292, xor 151h gives 17117, and the second part is 2 × 100 = C8h. Serial: `17117-C8`.',
      },
      {
        kind: 'serial',
        title: 'Keys for the crew',
        intro: 'Write the keygen in any language you like (PowerShell and Python are both already good enough) and make a serial for each of these names.',
        names: ['kestrel', 'mov_eax', 'patchwork'],
        serialFor: keygenmeSerial,
        hints: [
          'Test your keygen with `AB` → `17117-C8` and with `Lena` → `151013-190` before you trust it.',
          'Python: `v = sum(c*c + (c >> 1) for c in name.encode())`, then `v = (v * len(name) ^ 0x151) & 0xFFFFFFFF`.',
          'The output is `f"{v}-{len(name)*100:X}"`. And every serial here also works in the real program: try one.',
        ],
        win: 'Three valid keys, from your own keygen. patchwork typed them into the real program and all three were accepted. This is what Lena151 called “the top of the bill”.',
      },
    ],
  },
]
