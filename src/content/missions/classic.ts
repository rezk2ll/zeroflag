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
          { who: 'kestrel', text: 'trainers are over. from here the targets are real Windows exes.' },
          { who: 'mov_eax', text: 'one tool today: **x64dbg**. free, open source. the trainer you just used was built to look like it.' },
          { who: 'patchwork', text: 'the targets are unsigned, so Windows will whine. ignore it. the source of every one is in the repo if you want to see what you are running.' },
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
- Later on, packed and patched files will make your antivirus twitchy, because malware uses the same packers. Keep everything in one work folder and exclude it, or do what most reversers do: work in a virtual machine.
`,
      },
      {
        kind: 'checklist',
        title: 'Ready check',
        intro: 'Tick each one when it is done. This is the only setup in the whole act.',
        items: [
          'I unzipped x64dbg and can start `release\\x64\\x64dbg.exe`',
          'I made a work folder, like `C:\\ra`',
          'I downloaded **reverseme64.exe** (link at the top of this page) into it',
          'I ran reverseme64.exe by double-clicking it, and it showed a message and closed',
        ],
        skip: 'No Windows PC at hand? Play on in the browser',
      },
      {
        kind: 'debug64',
        title: 'Run it here too',
        intro: `
This is the **real** \`reverseme64.exe\`, the same bytes as the download, running in a small CPU inside this page. Windows functions are played by stand-ins.

No Windows machine? Every Act 1 mission can be finished right here. Later acts need x64dbg.
`,
        task: 'Press **Run** (**F9**) and read the message box it shows.',
        binary: 'reverseme64.exe',
        start: 0x140001000,
        view: WINMAIN,
        goal: (r) => r.status === 'exited' && r.boxes.length > 0,
        hints: ['Press **F9**. The **output** tab under the code shows the box.'],
        win: 'That box is the badboy. Note its exact words.',
      },
      {
        kind: 'quiz',
        title: 'What did it say?',
        question: 'Which message did reverseme64.exe show you?',
        options: ['“Wrong serial number”', '“Evaluation period out of date. Purchase new license”', '“You really did it! Congratz !!!”'],
        answer: 1,
        explain: 'That is the badboy. Always run a target first and note the exact words it throws at you. Those words are your way in.',
      },
      {
        kind: 'read',
        title: 'Open it in x64dbg',
        tldr: 'F3 opens a program. F9 runs to the entry point. Same keys as the trainer.',
        body: `
Start x64dbg and press **F3** to open \`reverseme64.exe\`.

The debugger stops first inside Windows itself (\`ntdll\`). Press **F9** until you are at the program's **entry point**, \`140001110\`, and the title bar shows the module name \`reverseme64.exe\`. On the way x64dbg may also stop at a **TLS callback**, a bit of start-up code Windows runs before the entry point: just press **F9** again.

What you see is the trainer, grown up:

- the middle is the code, with address, bytes and instruction
- top right are the registers: \`RAX\`, \`RCX\`... and \`RIP\` instead of eip
- under the registers are the flags, with **ZF** among them
- bottom left is the **dump** (memory as hex), bottom right the **stack**

The keys you know still work: **F8** step, **F9** run, **F2** breakpoint, **Space** assemble, **Ctrl+F2** restart.

Two new ones: **F7** steps **into** a call (F8 steps over it), and **Ctrl+G** jumps to an address you type.

**What a breakpoint is.** Press F2 on a line and x64dbg writes the byte \`CC\` over the first byte of that instruction, in the memory of the running program. \`CC\` is \`int3\`: “stop and call the debugger”. When it hits, x64dbg puts the old byte back and shows you the code as if nothing happened. Remember that it is a changed byte. Later targets look for exactly that.

Close x64dbg when you have looked around. The next mission is the job.

The **Lab** page (top of this site) has the crew's full box: the VM, the tool list, and a cheat sheet with every key and command the missions use.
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
          { who: 'kestrel', text: 'target: **Key File ReverseMe 64**. won’t run without a licence file.' },
          { who: 'kestrel', text: 'i want a patched exe that shows the goodboy on a box with no keyfile at all.' },
          { who: 'patchwork', text: 'drop it on the last step. i walk your code from the file check on. it never leaves your browser.' },
        ],
      },
      {
        kind: 'read',
        title: 'Let the strings lead you',
        tldr: 'Search the program’s text strings and double-click the interesting one.',
        body: `
Open \`reverseme64.exe\` in x64dbg and press **F9** to reach the entry point.

The code you land in is start-up code the compiler adds. Nobody reads that. The check is somewhere else, and the program's own texts will walk you to it.

Right-click in the code → **Search for → Current Module → String references**. Among the results:

- \`"Keyfile.dat"\`
- \`"Evaluation period out of date. Purchase new license"\`
- \`"Keyfile is not valid. Sorry."\`
- \`"You really did it! Congratz !!!"\`

So there is a file name, two badboys and a goodboy. **Double-click** \`"Keyfile.dat"\`.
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

On 64-bit Windows the first four arguments of a function go in **rcx, rdx, r8, r9**, and the answer comes back in **rax**. Burn that order in. At any \`call\` you can read what the function is about to get, straight from the registers.

Loading an address is done with \`lea\` (“load effective address”): \`lea rcx, [somewhere]\` puts the **address** in rcx, not what is stored there. Square brackets everywhere else mean memory: \`mov eax, [rbp-4]\` reads the 4 bytes at address rbp minus 4.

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
In boot camp you would flip the \`jne\` now. Test it first, the cheap way: stop on the \`jne\`, double-click **ZF**, and step on.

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

Try your idea here first. It is a rehearsal. The hand-in at the end comes from x64dbg on your own machine.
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

Why there, and not on the \`jne\` itself? The \`jne\` is a **short jump**: 2 bytes, and it reaches 127 bytes forward at most. The goodboy is further away, so you need a **near jump**: \`E9\` and a 4-byte distance, 5 bytes. At \`140001040\` it replaces the \`cmp\` (4 bytes) and the first byte of the \`jne\`. You counted bytes in boot camp for this.

Where does \`9A\` come from? The distance in a jump is counted **from the end of the jump instruction**. The jump sits at \`140001040\` and is 5 bytes long, so it ends at \`140001045\`. Target minus that: \`1400010DF - 140001045 = 9A\`. Stored as a dword, lowest byte first: \`9A 00 00 00\`. x64dbg did the sum for you. With a hex editor you do it yourself.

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
        win: 'Verified. No keyfile, and your exe walks straight to the goodboy. First real crack of a real exe.',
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
          { who: 'mov_eax', text: 'patching is quick and dirty. the file has changed bytes now, and some programs checksum themselves.' },
          { who: 'mov_eax', text: 'the clean way: give the program what it wants. the original exe runs, not one byte touched.' },
          { who: 'kestrel', text: 'ORIGINAL reverseme64.exe. make me a Keyfile.dat it eats.' },
        ],
      },
      {
        kind: 'read',
        title: 'Get past the first check, no patch',
        tldr: 'Create any Keyfile.dat next to the program, and the first check passes by itself.',
        body: `
In your work folder, make a text file called \`Keyfile.dat\` with a few letters in it, next to \`reverseme64.exe\`. (Make sure Windows doesn't secretly call it \`Keyfile.dat.txt\`.)

Run the program. The message has changed: **“Keyfile is not valid. Sorry.”** The file opens now, so the first check passes. The program doesn't like what is **in** the file.

Open the program in x64dbg again and go to \`14000104F\` (**Ctrl+G**), where the code continues after the first check.
`,
      },
      {
        kind: 'read',
        title: 'Three more checks',
        tldr: 'Every way into 1400010B8 is one rule the keyfile must pass.',
        body: `
Every way into \`1400010B8\` (the second badboy) is a rule. There are three:

- \`140001079\` \`call ReadFile\`, then \`test eax, eax\` and \`je 1400010B8\`: the file must be readable. It reads at most 46h = 70 bytes.
- \`14000108C\` \`cmp dword ptr [rbp-4], 0x10\` then \`jb 1400010B8\`: \`[rbp-4]\` is a local variable on the stack, 4 bytes (\`dword ptr\`), and it is where ReadFile wrote **how many bytes it read**. \`jb\` means “jump if below”.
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
        explain: '0x10 is 16, and the badboy comes when the count is **below** it. So 16 bytes or more.',
      },
      {
        kind: 'read',
        title: 'The loop',
        tldr: 'Put a breakpoint in the loop and watch it eat your file one character at a time.',
        body: `
This is the loop, from \`1400010A0\` to \`1400010B1\`:

- \`1400010A7\` \`movzx ecx, byte ptr [rsi]\`: take the next character of the file into ecx. \`movzx\` copies a small value into a bigger register and fills the rest with zeros. rsi is the pointer that walks through the file.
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
        win: 'Accepted. The untouched exe shows the goodboy because you fed it what it asked for. You read a loop in assembly and worked out its rule. Every keygen starts like that.',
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
          { who: 'kestrel', text: '**KeygenMe 64**. name and serial. no patch this time. a patch is what you ship when you could not do the keygen.' },
          { who: 'kestrel', text: 'working serials. yours first, then one for each of us.' },
          { who: 'mov_eax', text: 'to compare your serial, the program has to build the right one. so for a moment the right one sits in memory, in clear. go fishing.' },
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

That is **serial fishing**. You didn't read one line of the algorithm, and you have a valid key.

It only works on lazy checks. This one builds the right serial and compares it with yours, so the right one has to be in memory. A smarter check never builds it: it grinds **your** serial through the maths and compares the result with a constant. Nothing to fish there. You meet those in Act 4.
`,
      },
      {
        kind: 'debug64',
        title: 'Fish it here',
        intro: `
Below is the **real** \`keygenme64.exe\`, paused at the start of its \`check\` function: the code that runs when you click **Check**. The two boxes under the code are the program's name and serial fields.

No Windows PC? You can fish the serial right here, and x64dbg works the same way when you have it.
`,
        task: 'Type your handle and any serial, put a breakpoint on `1400014CC` (click the dot left of the address), press **Run** and read the text next to **RCX**.',
        binary: 'keygenme64.exe',
        start: 0x140001350,
        view: [0x140001350, 0x14000151b],
        fields: [
          { id: 106, label: 'name' },
          { id: 107, label: 'serial' },
        ],
        goal: (r) => r.boxes.some((b) => b.startsWith('Sorry, wrong serial') || b.startsWith('Well done')),
        hints: [
          'Fill both boxes first: with an empty one the program only says “Please enter a name and a serial.”',
          'The run stops on the breakpoint at `1400014CC`. The **windows calls** tab also shows what `wsprintfA` built just before.',
          'Press **Run** again to let the check finish and show its message.',
        ],
        win: 'You watched the right serial sit in memory. Now enter it in the next step.',
      },
      {
        kind: 'serial',
        title: 'Your own serial',
        intro: 'Enter the serial you fished for your handle.',
        names: ['@handle'],
        serialFor: keygenmeSerial,
        hints: ['The name must match exactly, capitals included.', 'The right serial is the text at RCX. It looks like `123456-1F4`: a decimal number, a dash, a hex number.'],
        win: 'Valid. One name down. The crew wants keys for everybody, and nobody fishes forty serials by hand. Time to read the algorithm.',
      },
      {
        kind: 'read',
        title: 'Read the algorithm',
        tldr: 'A short loop turns the name into one number. Four lines after it turn that number into the serial.',
        body: `
The serial is built just above the compare. Read upwards from \`1400014BF\`.

Here are the lines that matter. What each one does to the name is yours to work out: step over them in the debugger and watch the registers change. Never seen an instruction? Search its name with “x86” next to it. Every instruction has a reference page, and looking them up is half of this job. Each line also has a hint: it explains the instruction with an example on other numbers, never what it computes here.

**The end of it** (\`1400014A2\` to \`1400014BF\`):

- \`imul r8d, eax\` {?\`imul a, b\` multiplies: a = a × b, and b is not changed. Only the low 32 bits of the result are kept. Example: eax = 6 and ecx = 7, then \`imul eax, ecx\` leaves eax = 2Ah (42). To read a line like this, stop on it and look at what both registers hold.?}
- \`xor r8d, 0x151\` {?\`xor a, b\` compares the two numbers bit by bit: where the bits differ the result bit is 1, where they are equal it is 0. The result goes into a. Example: 5 (0101) xor 3 (0011) = 6 (0110). Doing the same xor a second time gives the first number back.?}
- \`imul r9d, eax, 0x64\` {?\`imul a, b, n\` is the three-operand multiply: a = b × n. b is not changed, and n is always a fixed number. Example: ecx = 5, then \`imul eax, ecx, 0xA\` gives eax = 32h (50). The debugger shows that fixed number in hex.?}
- \`wsprintfA\` with the format \`"%u-%X"\` {?The \`sprintf\` of Windows: \`wsprintfA(buffer, format, values...)\` writes a text into the buffer. Every \`%\` code in the format is replaced by the next value: \`%u\` is a number in decimal, \`%X\` a number in hex capitals, \`%s\` a text. Example: the format \`"%u/%X"\` with the values 255 and 255 gives \`255/FF\`. In 64-bit code the buffer is in RCX, the format in RDX and the first two values in R8 and R9.?}

**The loop** (\`140001480\` to \`1400014A0\`) runs once per character of the name:

- \`movzx r8d, byte ptr [...]\` {?\`movzx a, b\` (move with zero extend) copies a small value into a bigger register and sets all the bits above it to 0. \`byte ptr [...]\` means: read one byte from memory at the address between the brackets. Example: the byte there is 41h, so r8d becomes 00000041h. Text is stored as one byte per character.?}
- \`imul r10d, r8d\` (after a copy) {?\`imul a, b\`: a = a × b. The copy is the \`mov r10d, r8d\` just above it, and \`mov a, b\` puts the value of b into a. Example: \`mov ecx, eax\` with eax = 9 makes ecx = 9 too. So what do both registers hold when the multiply runs??}
- \`shr r8d, 1\` {?Shift right by 1 means divide by 2, rounded down: 13 becomes 6. \`shr a, n\` moves every bit of a n places to the right, and the bits that fall off the end are lost: 1101 (13) becomes 110 (6). Every extra place halves again, so \`shr a, 3\` divides by 8. The opposite, \`shl\`, multiplies by 2 per place.?}
- two \`add\`s {?\`add a, b\`: a = a + b, and b is not changed. Example: eax = 10h and ecx = 5, then \`add eax, ecx\` gives eax = 15h. A register that a loop only ever adds to is a running total.?}

Above that loop is a block full of \`xmm\` registers. That is the same loop, written by the compiler to do eight characters at a time. Skip it. Or do what people do today: open the file in **Ghidra** and let the decompiler print the loop as four lines of C. Act 3 lives there.

All numbers are 32 bits. If your language has bigger numbers, cut the total back to 32 bits (\`& 0xFFFFFFFF\`).
`,
      },
      {
        kind: 'quiz',
        title: 'Check',
        question: 'For the name `AB` (A = 65, B = 66), what is the total before the multiply?',
        options: ['65² + 66² = 8581', '65² + 32 + 66² + 33 = 8646', '(65 + 66)² = 17161'],
        answer: 1,
        explain: 'Each character adds its square, plus half of the character itself (rounded down). Times the length 2 is 17292, xor 151h gives 17117, and the second part is 2 × 100 = C8h. Serial: `17117-C8`.',
      },
      {
        kind: 'serial',
        title: 'Keys for the crew',
        intro: 'Write the keygen in whatever you like. Python or PowerShell will do. Then make a serial for each name.',
        names: ['kestrel', 'mov_eax', 'patchwork'],
        serialFor: keygenmeSerial,
        hints: [
          'Test your keygen with `AB` → `17117-C8` and with `Lena` → `151013-190` before you trust it.',
          'Python: `v = sum(c*c + (c >> 1) for c in name.encode())`, then `v = (v * len(name) ^ 0x151) & 0xFFFFFFFF`.',
          'The output is `f"{v}-{len(name)*100:X}"`. And every serial here also works in the real program: try one.',
        ],
        win: 'Three valid keys from your own keygen. patchwork typed them into the real exe and it took all three. Lena151 called the keygen “the top of the bill”. You just did one.',
      },
    ],
  },
]
