// Act 1, second half: nags, cosmetics, trials, API breakpoints, the PE format, .NET, multi-patching, code caves.
// Every address, byte and patch below was run on the real target: targets/solutions/test_<target>.py.
import { checkRegistermePatch } from '@/lib/checks'
import type { Mission } from '../types'

export const nag: Mission = {
  id: 'c05',
  title: 'Kill the nag',
  target: 'RegisterMe 64',
  binary: 'registerme64.exe',
  minutes: 25,
  xp: 250,
  skills: ['nag removal', 'API breakpoints', 'data patching', 'PE header'],
  brief: 'A nag screen at start and another at exit. Kill both, three different ways, then read the PE header.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Two nags',
      lines: [
        { who: 'kestrel', text: '**RegisterMe 64**. nags you when it starts, nags you again when you close it. both go.' },
        { who: 'mov_eax', text: 'no string search today. you find a nag through the function that draws it.' },
        { who: 'patchwork', text: 'and i want the release clean. if one box still pops up on my machine, it comes back to you.' },
      ],
    },
    {
      kind: 'read',
      title: 'Look first',
      tldr: 'A nag at start means the program already decided “not registered” before it. The check sits just above the nag.',
      body: `
Download \`registerme64.exe\` and run it:

- a box: **“Remove the nag screens to make this program registered...”**, title “RegisterMe 64 - starting nag”
- the main window
- close it, and a second box: **“Again a nag :) Remove me too!”**

A **nag** is a window that only shows when the program is not registered.

One thought before any tool. The first nag shows before the main window. So by that moment the program has **already decided** that it is not registered. That decision is a compare and a jump, and it has to sit a few lines above the nag. Find the nag and you have found the check.
`,
    },
    {
      kind: 'read',
      title: 'Find it through the API',
      tldr: '`bp MessageBoxA`, F9, Ctrl+F9, F8: you stand right behind the call that drew the nag.',
      body: `
Both nags are message boxes. Windows draws those with \`MessageBoxA\`. So break there.

- Open the program in x64dbg, **F9** to the entry point.
- In the command bar at the bottom type \`bp MessageBoxA\` and press Enter.
- **F9**. x64dbg stops inside \`user32.MessageBoxA\`, before anything is on screen.
- **Ctrl+F9** (run till return). Now the nag shows. Click OK, and x64dbg stops on the \`ret\` of MessageBoxA.
- **F8** once. You are back in the program at \`140001041\`, the line after the call.

Scroll up a little:

- \`14000101C\` \`cmp dword [140014028], 0\`
- \`140001023\` \`jne 140001041\`
- \`140001025\` \`lea rdx, ...\`: “Remove the nag screens...”
- \`14000102C\` \`lea r8, ...\`: “RegisterMe 64 - starting nag”
- \`140001033\` \`xor ecx, ecx\`
- \`140001035\` \`mov r9d, 40\`
- \`14000103B\` \`call [MessageBoxA]\`: the nag
- \`140001041\`: the program goes on

There is the decision. One variable in memory, at \`140014028\`, compared with 0. Not 0 means registered, and the \`jne\` skips the nag.

This trick works on any window you can name the API for. Remember the three keys: **F9, Ctrl+F9, F8**.
`,
    },
    {
      kind: 'quiz',
      title: 'Read the jump',
      question: 'The variable at `140014028` holds 0 in the shipped file. What does the `jne` at `140001023` do?',
      options: ['It jumps to 140001041 and skips the nag', 'It does not jump, so the nag code runs', 'It crashes, because 0 is not a valid address'],
      answer: 1,
      explain: '`cmp x, 0` sets ZF when x is 0. `jne` jumps only when ZF is clear. The variable is 0, ZF is set, no jump, nag.',
    },
    {
      kind: 'read',
      title: 'Starting nag: two ways',
      tldr: 'Patch the jump (`75` → `EB`), or patch the variable it reads (one byte of data).',
      body: `
**Way 1: the jump.** On \`140001023\` press **Space** and type \`jmp 140001041\`. Same length: \`75 1C\` becomes \`EB 1C\`. The nag is always skipped.

**Way 2: the data.** The variable at \`140014028\` is in the \`.data\` section. Its starting value, 0, is stored in the file like any other byte. Change the value and the program starts its life registered.

- Right-click the \`cmp\` line, **Follow in Dump**, and pick the address \`140014028\` (or press **Ctrl+G** in the dump and type it).
- Select the first byte, **Ctrl+E**, change \`00\` to \`01\`.

You changed no code at all. And every other place that asks the same variable now gets the answer you want. When a program has one “registered” flag and ten checks of it, the flag is the patch.
`,
    },
    {
      kind: 'read',
      title: 'Closing nag: nothing to flip',
      tldr: 'No compare, no jump: this nag always shows. Jump over it or nop the call.',
      body: `
Set \`bp MessageBoxA\` again, close the main window, and do **Ctrl+F9, F8** once more. You land behind the second nag:

- \`14000118A\` \`jg 140001170\`: the end of the message loop
- \`14000118C\` \`lea rdx, ...\`: “Again a nag :) Remove me too!”
- \`140001193\` \`lea r8, ...\`: “RegisterMe 64 - closing nag”
- \`14000119A\` \`xor ecx, ecx\`
- \`14000119C\` \`mov r9d, 40\`
- \`1400011A2\` \`call [MessageBoxA]\`: the nag
- \`1400011A8\` \`xor ecx, ecx\`
- \`1400011AA\` \`call [ExitProcess]\`

Look for the check. There is none. The window loop ends and the nag comes, registered or not. So Way 2 from the last step does nothing here: this code never reads the flag.

Two fixes:

- **Jump over it.** On \`14000118C\` assemble \`jmp 1400011A8\`. Two bytes, \`EB 1A\`.
- **Nop the call.** Select \`1400011A2\`, right-click, **Binary → Fill with NOPs**. The six bytes of the call become six \`90\`.

Save everything with **Ctrl+P → Patch File**, run the new file, close it. Silence.
`,
    },
    {
      kind: 'quiz',
      title: 'Why the nop is safe',
      question: 'You nop only the `call` at `1400011A2`. The four lines above it still load the arguments. Why does the program still exit cleanly?',
      options: [
        'Windows notices the missing call and cleans up',
        'The arguments are in registers: rcx, rdx, r8, r9. Nothing was pushed, so nothing is left behind',
        'It does not. The stack is off by four values and ExitProcess hides the crash',
      ],
      answer: 1,
      explain: 'On 64-bit Windows the first four arguments travel in registers. Loading them and then not calling leaves the stack exactly as it was. In 32-bit code the arguments were pushed, and a nopped call left them on the stack: there you had to remove the pushes too.',
    },
    {
      kind: 'debug64',
      title: 'Try it here',
      intro: `
The real \`registerme64.exe\`, from the top of WinMain, running in the page. Its window opens and you close it at once, so the message loop ends on the first \`GetMessageA\` and the closing nag follows. The **windows calls** tab shows every step of that.

No Windows PC? Crack it here: this counts for the hand-in.
`,
      task: 'Patch it so a run shows **no nag at all**: neither the starting one nor the closing one.',
      binary: 'registerme64.exe',
      start: 0x140001000,
      view: [0x140001000, 0x1400011b0],
      canPatch: true,
      goal: (r) => r.status === 'exited' && r.patched && r.boxes.length === 0,
      hints: [
        'Run it once with **F9**: two message boxes. The starting nag is guarded by the `jne` at `140001023`.',
        'Make that `jne` a `jmp`: select it, **Assemble**, type `jmp 0x140001041`.',
        'The closing nag has no check. Select `14000118C` and type `jmp 0x1400011A8` to step over the whole block.',
      ],
      win: 'Silent run: no nag at either end. One jump forced, one block skipped.',
    },
    {
      kind: 'upload',
      title: 'Ship it',
      intro: 'Upload your patched `registerme64.exe`. No box at start, no box at exit. Any of the ways above, in any mix.',
      accept: '.exe',
      check: checkRegistermePatch,
      hints: [
        'Two separate jobs. The starting nag has a check (`140001023`, or the byte at `140014028`). The closing nag has none.',
        'Closing nag: `jmp 1400011A8` at `14000118C`, or six `90` over the call at `1400011A2`.',
        'Patches live in memory until you save: **Ctrl+P → Patch File**, and upload the file you saved, not the original.',
      ],
      win: 'Clean. patchwork ran it: main window, close, gone. Two nags, and you never searched for a string.',
    },
    {
      kind: 'read',
      title: 'The header',
      tldr: 'The entry point is not your code any more, so the old “move the entry point” trick is dead. The header is still worth reading.',
      body: `
The old 32-bit crews had one more trick for a starting nag: change the **entry point** in the file header so the program starts behind the nag.

Look where this program starts: \`1400011F0\`. That is not the nag code, and not WinMain. It is the C runtime's startup: it sets up the heap, the command line, thread storage, and only then calls WinMain, where the nag code is. Start the program behind that and it dies before it shows anything. On compiled programs of today, that trick is gone.

The header itself you need for the rest of your life. Every Windows program starts with it. The fields that changed from 32 to 64 bit:

- **Machine**: \`14C\` (i386) became \`8664\` (AMD64)
- **Magic** of the optional header: \`10B\` (PE32) became \`20B\` (PE32+)
- **ImageBase**: 4 bytes, usually \`00400000\`, became 8 bytes, usually \`0000000140000000\`
- **AddressOfEntryPoint**: still 4 bytes, still an RVA (an address counted from the image base)
- **import table entries**: 4 bytes each became 8 bytes each

**ASLR.** The field **DllCharacteristics** holds flags. Two of them matter to you:

- \`0040\` DYNAMIC_BASE: load at a random address on every run
- \`0020\` HIGH_ENTROPY_VA: use the whole 64-bit range for that

A normal build of today has \`8160\`. The targets here have \`8100\`: both bits were cleared, so the programs always load at \`140000000\` and the addresses in the missions match your screen. On a program from the wild, x64dbg shows a new base on each run. Note addresses as RVAs there, or clear the two bits on your copy.
`,
    },
    {
      kind: 'hex',
      title: 'Read it yourself',
      intro: 'Open `registerme64.exe` in a hex editor (HxD will do), or in the x64dbg dump at `140000000`. All values are little-endian: the bytes `0B 02` are the number `20B`.',
      rounds: [
        { ask: 'The four bytes at offset `3C` say where the PE header starts. Where?', answer: '78', hint: 'Bytes `78 00 00 00`. Read them backwards.' },
        { ask: 'At that offset is the signature `PE`. Four bytes later, two bytes: the Machine. What is it?', answer: '8664', hint: 'Offset 7C: `64 86`.' },
        { ask: 'The optional header starts at offset `90` with the Magic. What is it?', answer: '20B', hint: 'Offset 90: `0B 02`.' },
        { ask: 'Four bytes at offset `A0`: AddressOfEntryPoint, an RVA. What is it?', answer: '11F0', hint: 'Add the image base 140000000 and you get the address x64dbg stops at: 1400011F0.' },
        { ask: 'Two bytes at offset `D6`: DllCharacteristics. What is it?', answer: '8100', hint: 'Offset D6: `00 81`. With ASLR on it would be 8160.' },
      ],
      win: 'You just read a PE32+ header by hand. PE-bear and CFF Explorer show the same fields with names next to them. Now you know they are not magic.',
    },
    {
      kind: 'chat',
      title: 'Out',
      lines: [
        { who: 'patchwork', text: 'tested. no nags. packed and out.' },
        { who: 'mov_eax', text: 'keep the data patch in your head. one byte in .data beat a patch in the code. the next target has three checks on one flag.' },
        { who: 'kestrel', text: 'next: a phone book that calls itself UNREGISTERED in its own title bar. make it look paid for.' },
      ],
    },
  ],
}
