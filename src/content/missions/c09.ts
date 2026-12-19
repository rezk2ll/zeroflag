// Act 1: no debugger. A listing, the section table and a hex editor. Every number here is pinned by tests/act1b.test.ts,
// every patch was run on the real target: targets/solutions/test_typewriter64.py.
import { checkTypewriterPatch } from '@/lib/checks'
import type { Mission } from '../types'

export const c09: Mission = {
  id: 'c09',
  title: 'Address arithmetic',
  target: 'TypeWriter 64',
  binary: 'typewriter64.exe',
  minutes: 30,
  xp: 300,
  skills: ['deadlisting', 'PE sections', 'VA, RVA, file offset', 'hex editing'],
  brief: 'VA, RVA and file offset: crack a program without ever running it, with a listing and a hex editor.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'No debugger',
      lines: [
        { who: 'kestrel', text: '**TypeWriter 64**. one box, one serial. rule for today: you do not run it in a debugger. not once.' },
        { who: 'mov_eax', text: 'the old crews called it deadlisting. you read the disassembly of the file like a book. then you patch the file on disk with a hex editor.' },
        { who: 'mov_eax', text: 'the catch: the listing talks in memory addresses. the hex editor talks in file positions. they are not the same number. today you learn to convert.' },
      ],
    },
    {
      kind: 'read',
      title: 'The deadlist',
      tldr: 'Open the file in a disassembler, find the badboy string, follow the reference to the code.',
      body: `
Run \`typewriter64.exe\` once, outside any tool: type anything, get **“Wrong serial!”**. Close it. That was the last time it runs today.

Open the file in a **disassembler**. Ghidra and IDA Free both do the job, and both are free. A disassembler does not run the program. It reads the file and shows you all of its code at once.

Find the string \`Wrong serial!\` (Ghidra: **Search → For Strings**. IDA: **Shift+F12**) and follow the reference to the code that uses it. You land here:

- \`140001210\` \`mov rcx, rdi\`: the text you typed
- \`140001213\` \`call 140001280\`: check it
- \`140001218\` \`test eax, eax\`
- \`14000121A\` \`je 140001252\`: 0 → “Wrong serial!”
- \`14000121C\` \`lea rdx, ...\`: “Serial accepted. TypeWriter 64 is now registered!”

(Ghidra and IDA write \`jz\` where x64dbg writes \`je\`, and \`jnz\` for \`jne\`, \`setz\` for \`sete\`. Same instructions, same bytes: two names for one thing.)

Same shape as always: a call, a test, a jump. The bytes of that jump are \`74 36\`.
`,
    },
    {
      kind: 'read',
      title: 'Read the check',
      tldr: 'One compare per character, and out at the first wrong one. The serial is sitting in the listing.',
      body: `
Go into the routine at \`140001280\`:

- \`xor eax, eax\`: the answer starts as 0
- \`cmp byte [rcx], 54\` and \`jne\` to the end
- \`cmp byte [rcx+1], 57\` and \`jne\` to the end
- \`cmp byte [rcx+2], 36\` and \`jne\` to the end
- and so on, one character after the other
- \`cmp byte [rcx+C], 31\` and \`jne\` to the end
- \`cmp byte [rcx+D], 0\`: and there the text must stop
- \`sete al\`: 1 only when you got this far
- \`ret\`

Thirteen compares, each with one byte. \`54\` is the letter T, \`57\` is W, \`36\` is the digit 6. Read all thirteen from top to bottom, turn each one into its character (an ASCII table will do. In IDA press **R** on the number, in Ghidra right-click it → **Convert → Char**), and you hold the serial. You never ran the program.

**A thing worth knowing.** In the source code of this program the serial is stored XOR-encrypted and decoded at run time. The compiler saw that the “encryption” gives the same result every time, worked it out itself, and wrote plain compares. Never assume a binary does what its source says. And never trust a home-made XOR to hide anything.
`,
    },
    {
      kind: 'hex',
      title: 'The serial',
      intro: 'Read the thirteen compares in the routine at `140001280` and type what they spell.',
      rounds: [{ ask: 'The serial TypeWriter 64 accepts:', answer: 'TW64-LENA-151', hint: 'It starts with `54 57 36 34 2D`: T, W, 6, 4, and a dash.' }],
      win: 'It takes that serial, and only that one: thirteen characters, capitals included. That is the proper solution. Now the patch, for the practice.',
    },
    {
      kind: 'read',
      title: 'VA, RVA, file offset',
      tldr: 'offset = RVA − the section’s VirtualAddress + the section’s PointerToRawData.',
      body: `
The listing says the jump is at \`14000121A\`. Open the file in a hex editor and go to position 14000121A: there is no such place. The file is 74752 bytes long.

Three kinds of number:

- **VA**, virtual address: where a byte is in memory when the program runs. \`14000121A\`.
- **RVA**, relative virtual address: the VA minus the **image base**. The base here is \`140000000\`, so the RVA is \`121A\`.
- **file offset**: where the same byte is in the file on disk.

RVA and file offset differ because Windows does not copy the file into memory in one piece. The file is cut into **sections** (\`.text\` for code, \`.rdata\` for constants, \`.data\` for variables) and each section is put at its own address. The **section table** in the PE header says where. No tool needed: it is in the file, and you can read it.

**Find the table.** The four bytes at file offset \`3C\` say where the PE header starts. Here: \`78\`. The table comes right behind that header:

- at PE start + \`14\` is a 2-byte number, the size of the optional header. Here, at \`8C\`: \`F0 00\`, so \`F0\`
- table = PE start + \`18\` + that size: \`78 + 18 + F0 = 180\`

**Read one entry.** Every section gets 40 bytes (\`28\` hex), always in this order:

- bytes \`00\` to \`07\`: the name, as text
- \`08\`: VirtualSize, 4 bytes
- \`0C\`: **VirtualAddress**, 4 bytes: the RVA where the section lands in memory
- \`10\`: SizeOfRawData, 4 bytes
- \`14\`: **PointerToRawData**, 4 bytes: where the section starts in the file
- the last 16 bytes are not needed today

The first entry of this file, as a hex editor shows it:

\`\`\`
180  2E 74 65 78 74 00 00 00 26 CE 00 00 00 10 00 00  .text...&.......
190  00 D0 00 00 00 04 00 00 00 00 00 00 00 00 00 00  ................
1A0  00 00 00 00 20 00 00 60 2E 72 64 61 74 61 00 00  .... ....rdata..
\`\`\`

The name says \`.text\`. VirtualAddress is at \`180 + 0C = 18C\`: \`00 10 00 00\`. Little-endian, so read it backwards: \`1000\`. PointerToRawData is at \`180 + 14 = 194\`: \`00 04 00 00\`, so \`400\`.

So \`.text\` starts at byte 400 of the file and lands at RVA 1000 in memory. A byte that is 21A bytes into the section in memory is 21A bytes into the section in the file:

**offset = RVA − VirtualAddress + PointerToRawData**

For the jump: \`121A − 1000 + 400 = 61A\`.

PE-bear, CFF Explorer, Ghidra's Memory Map and IDA's Segments window all show this table with names. Use them to check yourself, after you have read it by hand once.
`,
    },
    {
      kind: 'hex',
      title: 'Read the table',
      intro: `
The section table of \`typewriter64.exe\`, from \`180\` on. One entry is 28 bytes long, VirtualAddress is at +0C, PointerToRawData at +14. All numbers are hex.

\`\`\`
180  2E 74 65 78 74 00 00 00 26 CE 00 00 00 10 00 00  .text...&.......
190  00 D0 00 00 00 04 00 00 00 00 00 00 00 00 00 00  ................
1A0  00 00 00 00 20 00 00 60 2E 72 64 61 74 61 00 00  .... ....rdata..
1B0  E8 44 00 00 00 E0 00 00 00 46 00 00 00 D4 00 00  .D.......F......
1C0  00 00 00 00 00 00 00 00 00 00 00 00 40 00 00 40  ............@..@
1D0  2E 62 75 69 6C 64 69 64 1C 00 00 00 00 30 01 00  .buildid.....0..
1E0  00 02 00 00 00 1A 01 00 00 00 00 00 00 00 00 00  ................
1F0  00 00 00 00 40 00 00 40 2E 64 61 74 61 00 00 00  ....@..@.data...
200  E0 00 00 00 00 40 01 00 00 02 00 00 00 1C 01 00  .....@..........
210  00 00 00 00 00 00 00 00 00 00 00 00 40 00 00 C0  ............@...
\`\`\`
`,
      rounds: [
        { ask: 'The first entry starts at `180`. Where does the second one start?', answer: '1A8', hint: '180 + 28.' },
        { ask: 'The second entry is `.rdata`. Its VirtualAddress?', answer: 'E000', hint: 'Four bytes at 1A8 + 0C = 1B4: `00 E0 00 00`. Read them backwards.' },
        { ask: 'And the PointerToRawData of `.rdata`?', answer: 'D400', hint: 'Four bytes at 1A8 + 14 = 1BC: `00 D4 00 00`.' },
        { ask: 'Two entries further is `.data`. Where does that entry start?', answer: '1F8', hint: '1A8 + 28 + 28. The one in between is `.buildid`.' },
        { ask: 'The VirtualAddress of `.data`?', answer: '14000', hint: 'Four bytes at 1F8 + 0C = 204: `00 40 01 00`.' },
        { ask: 'And its PointerToRawData?', answer: '11C00', hint: 'Four bytes at 1F8 + 14 = 20C: `00 1C 01 00`.' },
      ],
      win: 'Three sections, six numbers, read out of the raw header. That is all PE-bear does when it shows you the table.',
    },
    {
      kind: 'hex',
      title: 'Convert',
      intro: 'All numbers are hex. Use the numbers you read out of the section table: `.text` 1000 / 400, and your own for `.rdata` and `.data`.',
      rounds: [
        { ask: 'The check starts at VA `140001280`. Its RVA?', answer: '1280', hint: 'VA minus the image base 140000000.' },
        { ask: 'And its file offset?', answer: '680', hint: '1280 − 1000 + 400.' },
        { ask: 'The string “Wrong serial!” is at VA `14000E07F`. That is in `.rdata`. Its file offset?', answer: 'D47F', hint: 'E07F − E000 + D400.' },
        { ask: 'The other way. You see something interesting at file offset `11C10`. Which VA is that?', answer: '140014010', hint: '11C10 is in .data: 11C10 − 11C00 + 14000, plus the image base.' },
      ],
      win: 'That formula works for every PE file there is, 32 or 64 bit. x64dbg did this for you each time you pressed Ctrl+P.',
    },
    {
      kind: 'read',
      title: 'Patch with a hex editor',
      tldr: 'Copy the file, go to 61A, check that `74 36` is there, write `90 90`.',
      body: `
The plan: the \`je\` at \`14000121A\` must never jump. Two NOPs in its place and the program always falls into “Serial accepted”.

- **Copy** the exe first. Always patch a copy.
- Open the copy in a hex editor. HxD is free and enough.
- Go to offset \`61A\` (HxD: **Ctrl+G**, hex).
- Look before you write: the two bytes there must be \`74 36\`. If they are not, your sum is wrong. **Checking the old bytes is the whole safety net.**
- Type \`90 90\` over them. Save.

Run the patched copy, type anything: **“Serial accepted. TypeWriter 64 is now registered!”**

Other bytes do the same job. \`74 00\` keeps the jump and gives it distance zero: it jumps to the next line. A crew that wanted its patch small in a diff picked that one: one byte changed.
`,
    },
    {
      kind: 'hexedit',
      title: 'Patch it here',
      intro: `
A hex editor on a fresh copy of \`typewriter64.exe\`, right in the page. Like HxD: rows of 16 bytes, the offset on the left, the text on the right.

No Windows PC? This counts for the hand-in. With one, **Save the file** and run it.
`,
      task: 'Go to the offset of the `je` at `14000121A`, check the two bytes there, and write the patch. Then **Hand it in**.',
      binary: 'typewriter64.exe',
      check: checkTypewriterPatch,
      hints: [
        'File offset = VA − ImageBase − VirtualAddress + PointerToRawData. Here that is `61A`.',
        '**Go to** `61A`. You must see `74 36` there before you write anything.',
        'Type `90 90`, **Write**, then **Hand it in**.',
      ],
      win: 'Two bytes at the right offset, found with a calculator. No debugger touched it.',
    },
    {
      kind: 'quiz',
      title: 'Wrong number',
      question: 'The jump is at RVA `121A`. Somebody opens the file in a hex editor, types `121A` into “go to offset” and writes `90 90` there. What did they patch?',
      options: [
        'The same jump: the editor converts for you',
        'Two bytes C00 further into the code than the jump: some other instruction, now broken',
        'Nothing: offset 121A does not exist in the file',
      ],
      answer: 1,
      explain: 'A hex editor only knows file offsets, and offset 121A is a real place in the file. It is just not this jump, which is at offset 61A. File offset 121A is RVA 1E1A (121A − 400 + 1000): other code, C00 further on. The program may run for weeks before it reaches the two bytes they destroyed. This is the classic way to ship a broken crack.',
    },
    {
      kind: 'upload',
      title: 'Ship it',
      intro: 'Upload your patched `typewriter64.exe`. It must accept any serial. Hex editor only.',
      accept: '.exe',
      check: checkTypewriterPatch,
      hints: [
        'The jump is at VA `14000121A`. In the file that is offset `61A`.',
        'At `61A` you must see `74 36` before you change anything.',
        '`90 90` there. Or make the check itself say yes: `B8 01 00 00 00 C3` at offset `680`.',
      ],
      win: 'patchwork typed “asdf” and got “Serial accepted”. You cracked a program you never ran in a debugger, with a calculator and a hex editor.',
    },
    {
      kind: 'chat',
      title: 'Out',
      lines: [
        { who: 'patchwork', text: 'works. and thanks for the serial too, that goes in the nfo.' },
        { who: 'mov_eax', text: 'RVA minus section start plus raw pointer. you will use it for the rest of your life: patchers, unpackers, loaders all do that sum.' },
        { who: 'kestrel', text: 'next target is not native code at all. .NET. it keeps its own source, more or less. bring dnSpy.' },
      ],
    },
  ],
}
