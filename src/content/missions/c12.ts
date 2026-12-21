// Act 1: the first inline patch. Every address, byte and patch was run on the real target with an expired trial:
// targets/solutions/test_menustudio64.py.
import { checkMenustudioPatch } from '@/lib/checks'
import type { Mission } from '../types'

export const c12: Mission = {
  id: 'c12',
  title: 'Code cave',
  target: 'MenuStudio 64',
  binary: 'menustudio64.exe',
  minutes: 40,
  xp: 400,
  skills: ['inline patching', 'code caves', 'short and near jumps', 'data patching'],
  brief: 'The patch you want is five bytes and the hole is three. Write your code in an empty corner of the file and jump there.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Expired',
      lines: [
        { who: 'kestrel', text: '**MenuStudio 64**. 30-day trial. the copy we got is already expired, so the only buttons left are Register and Exit.' },
        { who: 'mov_eax', text: 'the check gives points. four points is a valid code. you want it to always say four. that instruction does not fit where it has to go.' },
        { who: 'mov_eax', text: 'so you write it somewhere else in the file and jump there and back. the old word for it: inline patch. the empty space you use: a code cave.' },
      ],
    },
    {
      kind: 'read',
      title: 'Make it expire',
      tldr: 'The trial lives in `menustudio.dat`. Clock forward 31 days, start once, clock back: it stays expired.',
      body: `
Run \`menustudio64.exe\` in an empty folder. The main window comes up, and a moment later a nag: **“This is a 30-day trial. You have 30 days left.”** with three buttons: **Continue trial**, **Register**, **Exit**.

Next to the exe there is now a file, \`menustudio.dat\`: the date of the first run and an “expired” flag.

To get the expired state without waiting a month: set the Windows clock 31 days ahead, start the program once, set the clock back. From now on: **“Your trial period has expired. Please register to continue.”** and **Continue trial is greyed out**. Putting the clock back did not help, because the flag in the file remembers. (Delete the file and the trial starts fresh.)

Notice the order of things on screen: the main window is built first, and the nag comes a moment later. Keep that for the end of the mission.
`,
    },
    {
      kind: 'read',
      title: 'The check gives points',
      tldr: 'The routine at 1400018D0 runs four tests and returns how many passed. Both callers want 4.',
      body: `
Type \`MS64-1234-5678\` and click Register: **“This registration code is not valid.”** Find that string in x64dbg and scroll up:

- \`140001450\` \`call [GetWindowTextA]\`: read the code
- \`140001459\` \`call 1400018D0\`: check it
- \`14000145E\` \`cmp eax, 4\`
- \`140001461\` \`jne 140001507\`: not 4 → “not valid”

There is a second \`cmp eax, 4\` after a call to the same routine, at \`140001207\`: that is the start-up, checking the saved \`menustudio.key\`. Two callers, one routine. You know where to patch.

The routine:

- \`1400018DE\` \`call [lstrlenA]\`
- \`1400018E6\` \`cmp eax, E\` and \`sete cl\`: **test 1**, 14 characters
- \`1400018EC\` \`cmp byte [rsi], 4D\` and on: **test 2**, starts with \`MS64-\`
- \`14000197E\` \`cmp byte [rsi+9], 2D\` and \`sete r8b\`: **test 3**, a dash at position 9
- \`140001986\` \`add r8d, ecx\`
- \`140001989\` \`xor eax, eax\`
- \`14000198B\` \`cmp edx, 3C\`: **test 4**, the eight digits add up to 60
- \`14000198E\` \`sete al\`
- \`140001991\` \`add eax, r8d\`: eax = number of tests passed
- \`140001994\` \`add rsp, 28\`
- \`140001998\` \`pop rsi\`
- \`140001999\` \`pop rbp\`
- \`14000199A\` \`ret\`

A **score**. One point per test, and 4 means valid.
`,
    },
    {
      kind: 'quiz',
      title: 'A real code',
      question: 'Which of these codes scores 4 on the untouched program?',
      options: ['`MS64-1234-5678`', '`MS64-9999-6666`', '`MS64-99996666`'],
      answer: 1,
      explain: '14 characters, starts with MS64-, a dash at position 9, and 9+9+9+9+6+6+6+6 = 60. The first one has the shape and adds up to 36: three points. The third has no second dash and only 13 characters. We typed the middle one into the real program: “Thank you for registering MenuStudio 64!”',
    },
    {
      kind: 'read',
      title: 'It does not fit',
      tldr: '`add eax, r8d` is 3 bytes. `mov eax, 4` is 5. And a jump out of there is 5 too.',
      body: `
The obvious patch: at \`140001991\`, instead of adding up the score, just load a 4.

- \`add eax, r8d\` is **3 bytes**: \`44 01 C0\`
- \`mov eax, 4\` is **5 bytes**: \`B8 04 00 00 00\`

Assemble it there anyway and it eats the first two bytes of \`add rsp, 28\`. The stack is never put right, and the \`ret\` jumps into nowhere.

So the new instruction goes somewhere else, and at \`140001991\` you put a **jump** to it. Jumps come in two sizes:

- **short**, 2 bytes (\`EB\` and a 1-byte distance): reaches 128 bytes back or 127 forward
- **near**, 5 bytes (\`E9\` and a 4-byte distance): reaches anywhere in the program

Free space is never that close, so it is the 5-byte jump. Which does not fit in 3 bytes either. The fix: take the **next instruction as well**. \`add eax, r8d\` (3) plus \`add rsp, 28\` (4) is 7 bytes: room for a 5-byte jump and two NOPs. And whatever you overwrite, you **do again** in your own code.

- \`140001991\` \`jmp cave\`
- \`140001996\` \`nop\`, \`nop\`
- \`140001998\` \`pop rsi\`: the cave jumps back to here

In the cave:

- \`mov eax, 4\`: what you wanted
- \`add rsp, 28\`: the instruction your jump destroyed
- \`jmp 140001998\`: back
`,
    },
    {
      kind: 'read',
      title: 'Find a cave',
      tldr: 'Sections are padded in the file. .text uses D4E6 bytes of D600: 282 free bytes at the end.',
      body: `
A **code cave** is a run of bytes in the file that nothing uses.

Every section in a PE file is rounded up to a multiple of 200h bytes on disk. The code almost never ends exactly on that line, so there is padding behind it. Look at \`.text\` in the section table (PE-bear, or by hand as in **Address arithmetic**):

- **VirtualSize**, the bytes really used: \`D4E6\`
- **SizeOfRawData**, the bytes in the file: \`D600\`

The section starts at \`140001000\`. Used up to \`140001000 + D4E6 = 14000E4E6\`. In the file up to \`14000E600\`. Between them: **282 bytes** that are loaded into memory, are executable, and belong to nobody.

In x64dbg press **Ctrl+G**, go to \`14000E4F0\`. Nothing but \`CC\`. That is your cave.

Three things make a cave good:

- **it is in the file.** Memory behind SizeOfRawData exists while the program runs, and is not saved.
- **it is executable.** A cave in \`.data\` holds your bytes fine and crashes when you jump to it.
- **nothing else uses it.** Zeros in \`.data\` can be a variable that is filled in later.
`,
    },
    {
      kind: 'hex',
      title: 'Do the sums',
      intro: 'All numbers hex. A near jump is `E9` plus a 4-byte distance, counted from the end of the jump: distance = target − (address of the jump + 5).',
      rounds: [
        { ask: 'How many unused bytes does `.text` have at its end? (D600 − D4E6)', answer: '11A', hint: '11A hex is 282.' },
        { ask: 'The jump at `140001991` goes to the cave at `14000E4F0`. Its distance?', answer: 'CB5A', hint: '14000E4F0 − 140001996.' },
        { ask: 'So the five bytes of that jump, as they sit in the file?', answer: 'E9 5A CB 00 00', hint: 'E9, then the distance with the lowest byte first.' },
      ],
      win: 'x64dbg works this out for you when you type `jmp 14000E4F0`. Now you know what it typed.',
    },
    {
      kind: 'read',
      title: 'Build it',
      tldr: 'Three lines in the cave, one jump with Fill with NOPs at 140001991, Ctrl+P. Count what it saved: 21 bytes, not 7.',
      body: `
- **Ctrl+G** \`14000E4F0\`. Press **Space** and assemble three lines, one after the other:
- \`mov eax, 4\`
- \`add rsp, 28\`
- \`jmp 140001998\`
- **Ctrl+G** \`140001991\`. Space, \`jmp 14000E4F0\`, with **Fill with NOPs** ticked.

Check the result: \`140001991\` shows \`E9 5A CB 00 00\`, then two \`90\`, then \`pop rsi\` at \`140001998\`.

Test before you save. Breakpoint on \`140001991\`, **F9**, type any code, Register. Step with **F8**: into the cave, three lines, and back to \`140001998\` with eax = 4.

**Ctrl+P → Patch File**, and read the message it gives you. You made 21 bytes of patches: 7 at the jump, 14 in the cave.

**“7/21 patch(es) applied!”** means x64dbg saved the jump and dropped the cave. For x64dbg, \`.text\` ends at its VirtualSize, and your cave sits behind that line. Windows does not care: it loads the whole page from the file, padding included. So the saved file jumps into a row of \`CC\` and dies when you click Register.

Two ways to get all 21 into the file:

- **Fix the header first.** Your cave is code now, so \`.text\` should say so. In a fresh copy, find the VirtualSize of \`.text\` in the section table, as you did in **Address arithmetic**, and raise it from \`D4E6\` to \`D600\`. {?The field is at file offset \`188\`: \`E6 D4 00 00\` becomes \`00 D6 00 00\`.?} Open that copy in x64dbg, build the cave again, Patch File: **“21/21 patch(es) applied!”**
- **Or type the cave into the file.** Keep what x64dbg saved, open it in a hex editor, work out the file offset of \`14000E4F0\` and write the 14 bytes of the cave there. {?\`E4F0 − 1000 + 400 = D8F0\`. The bytes: \`B8 04 00 00 00 48 83 C4 28 E9 9A 34 FF FF\`.?}

Some builds of x64dbg save all 21 without help. The one we tested (May 2026) saved 7.

Run the patched file with the expired \`menustudio.dat\`, type anything, Register: **“Thank you for registering MenuStudio 64!”** Start it again: no nag, and the title says **“MenuStudio 64 - [Untitled] - registered”**. The start-up asks the same routine, and it says 4 to everybody now.

**In 64-bit code, watch this:** instructions with \`[rip+...]\` point to memory relative to **where they stand**. Copy the bytes of one into a cave and it points somewhere else. Type the instruction as text with the real address and x64dbg computes the new distance. Today's two instructions have no such part.
`,
    },
    {
      kind: 'debug64',
      title: 'Build it here',
      intro: `
The real \`menustudio64.exe\`, from WinMain, running in the page with an expired \`menustudio.dat\` already in its folder. The main window comes up, the timer fires, the nag opens, and you press **Register** with the code \`lol\`.

The check at \`1400018D0\` is on top. Under it, after the gap, the cave at \`14000E4F0\`: nothing but \`CC\`.

No Windows PC? This counts for the hand-in.
`,
      task: 'Build the cave so that `lol` ends in **“Thank you for registering MenuStudio 64!”**',
      binary: 'menustudio64.exe',
      start: 0x140001000,
      view: [0x1400018d0, 0x14000199b],
      cave: [0x14000e4e0, 0x14000e510],
      canPatch: true,
      canFiles: true,
      files: { 'menustudio.dat': [0x00, 0x00, 0xbc, 0x99, 0xb8, 0x6c, 0xdd, 0x01, 1, 0, 0, 0] },
      clicks: [{ id: 102, type: { 100: 'lol' } }],
      goal: (r) => r.status === 'exited' && r.patched && r.boxes[0] === 'Thank you for registering MenuStudio 64!',
      hints: [
        'Run with **F9** first: “This registration code is not valid.” The score is added up at `140001991`, then `add rsp, 28` and back.',
        'In the cave: `14000E4F0` **Assemble** `mov eax, 4`, then `14000E4F5` `add rsp, 0x28`, then `14000E4F9` `jmp 0x140001998`.',
        '`140001991`: **Assemble** `jmp 0x14000E4F0` with **Fill with NOPs** ticked. Then **F9**.',
      ],
      win: 'An expired copy, the code “lol”, and a thank you. Restart: the key file is there, and the title says registered.',
    },
    {
      kind: 'upload',
      title: 'Ship it',
      intro: 'Upload your patched `menustudio64.exe`. The check at `1400018D0` must return 4 for any code, and the stack must be right when it returns.',
      accept: '.exe',
      check: checkMenustudioPatch,
      hints: [
        'Cave at `14000E4F0`: `mov eax, 4`, `add rsp, 28`, `jmp 140001998`.',
        'At `140001991`: `jmp 14000E4F0` with Fill with NOPs. It covers `add eax, r8d` and `add rsp, 28`, 7 bytes.',
        'If it crashes on Register: did x64dbg say “7/21 patch(es) applied”? Then the cave is not in your file. And did the cave redo `add rsp, 28`, and jump back to `140001998`?',
      ],
      win: 'patchwork registered an expired copy with the code “lol”. Thank you for registering. Your first inline patch.',
    },
    {
      kind: 'read',
      title: 'Attack 2: one byte',
      tldr: '`bp KillTimer` finds the start-up decision: a byte at 140015000. Its file offset is 12400.',
      body: `
The cave works. There is a second way in, and it teaches another API.

The nag comes a moment after the main window. Programs do that with a **timer**: “call me in 300 milliseconds”. Timers are made with \`SetTimer\` and stopped with \`KillTimer\`. On the original program:

- \`bp KillTimer\`, restart, **F9**. It stops before the nag shows. **Ctrl+F9**, **F8**:
- \`140001558\` \`mov edx, 1\`: timer number 1
- \`140001560\` \`call [KillTimer]\`: it should fire only once
- \`140001566\` \`cmp byte [140015000], 0\`: **the “licensed” byte**
- \`14000156D\` \`je 1400015A7\`: 0 → build the nag
- \`14000156F\` \`lea rdx, ...\`: “MenuStudio 64 - [Untitled] - registered”

A byte in \`.data\`. The program sets it at start when \`menustudio.key\` is valid. And its starting value is in the file.

The sum from **Address arithmetic**: \`.data\` has VirtualAddress \`15000\` and PointerToRawData \`12400\`. So \`15000 − 15000 + 12400 = 12400\`.

Open a fresh copy in a hex editor, go to \`12400\`: \`00\`. Make it \`01\`. Save. With an expired trial: **no nag**, title “registered”. One byte, no cave.

Two attacks on one target, and both are worth having. Patching the value fixed everything that reads the value. Patching the routine fixed everybody who calls the routine. Ask which of the two the program leans on more.
`,
    },
    {
      kind: 'quiz',
      title: 'No cave needed?',
      question: 'Look at the last four instructions before `add rsp, 28`: from `140001989` (`xor eax, eax`) to the end of `add eax, r8d` they take 11 bytes. Is there a way to return 4 without a cave?',
      options: [
        'No. Every one of those instructions is needed',
        'Yes: overwrite those 11 bytes with `mov eax, 4` (5 bytes) and six NOPs. All they did was work out eax',
        'Yes: change `add rsp, 28` into `mov eax, 4`',
      ],
      answer: 1,
      explain: 'Those four instructions only compute the score. Replace all of them and nothing is lost. We ran that file too: it registers. A cave is for when there is no room. Before you dig one, read what the neighbours of your patch actually do.',
    },
    {
      kind: 'chat',
      title: 'End of the act',
      lines: [
        { who: 'patchwork', text: 'released. that is twelve from you now.' },
        { who: 'mov_eax', text: 'you can find a check five different ways, patch code and data, read a PE header, convert addresses, write a keygen, and add your own code to somebody else’s program. that is the classic era.' },
        { who: 'kestrel', text: 'none of those targets fought back. the next ones do. packed, encrypted, checking themselves. act 2.' },
      ],
    },
  ],
}
