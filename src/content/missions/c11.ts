// Act 1: several checks in a row and a goodboy reached through a pointer table. Every address, byte, patch and serial
// was run on the real target: targets/solutions/test_planner64.py.
import { checkPlannerPatch, plannerSerial } from '@/lib/checks'
import type { Mission } from '../types'

export const c11: Mission = {
  id: 'c11',
  title: 'One patch is not enough',
  target: 'TaskPlanner 64',
  binary: 'planner64.exe',
  minutes: 35,
  xp: 350,
  skills: ['multi-patching', 'flag flipping', 'pointer tables', 'keygen'],
  brief: 'A lying error message, three checks in a row, and a goodboy that no jump leads to. Guide the program there by hand.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'It lies',
      lines: [
        { who: 'patchwork', text: 'TaskPlanner 64. i typed a serial and it said “Error 0x1F: task database index is damaged.” did i break it?' },
        { who: 'mov_eax', text: 'no. that is its way of saying “wrong serial”. authors do that so you think you broke something and go away.' },
        { who: 'kestrel', text: 'find the goodboy, then walk the program to it by hand, obstacle by obstacle. then make it stick.' },
      ],
    },
    {
      kind: 'read',
      title: 'A goodboy nobody calls',
      tldr: 'The thank-you routine starts at 140001610. Ctrl+R on it finds nothing: its address is in a table.',
      body: `
Run \`planner64.exe\`. Status: **“Status: unregistered (max. 10 tasks)”**. Register with name \`Lena\` and serial \`12345\`: **“Error 0x1F: task database index is damaged.”**

In x64dbg search the string references for \`Thank you\`. There is one: **“Thank you! TaskPlanner 64 is now registered.”** Double-click it and scroll up to the top of that routine: \`140001610\`, a \`push rbp\`.

Now select \`140001610\` and press **Ctrl+R** (find references). **Nothing.** No call goes there, no jump goes there. And still it must run somehow.

The trick: the code never names the address. The address is stored as **data**, in a table of pointers, and the code calls “whatever is in slot N”. To find the table, search memory for the address itself. An address is 8 bytes, lowest byte first:

- Memory Map (Alt+M), right-click the \`.rdata\` line, **Find Pattern**, and type \`10 16 00 40 01 00 00 00\`

One hit: \`14000F0A8\`. Look at the 8 bytes in front of it, at \`14000F0A0\`: \`F0 15 00 40 01 00 00 00\`. That is the address \`1400015F0\`, a routine that shows **“The serial you entered is not valid.”**

A table with two slots: **slot 0 is the badboy, slot 1 is the goodboy.**
`,
    },
    {
      kind: 'read',
      title: 'Who uses the table',
      tldr: '`call [rdx+rax*8]` at 1400014C0. The index is whatever ends up in cl.',
      body: `
Find references to the table itself. Click into the **dump** pane (bottom left), **Ctrl+G**, \`14000F0A0\`. Right-click the first byte, **Find References**.

**Nothing found?** x64dbg does not search the whole program. It searches the section your **disassembly** is showing at that moment. If you followed the table in the disassembler, the top pane now shows \`.rdata\`, and there is no code in there to find. Put the disassembly back into the code first (click into it, **Ctrl+G**, \`140001610\`) and search again from the dump. Or type it into the command bar, with an address in the code to say where to look: \`findref 14000F0A0, 140001000\`.

One place:

- \`1400014B3\` \`movzx eax, cl\`: the index is cl
- \`1400014B6\` \`lea rdx, [14000F0A0]\`: the table
- \`1400014BD\` \`mov rcx, rsi\`
- \`1400014C0\` \`call [rdx+rax*8]\`: call slot number eax

So \`cl\` decides. 1 → goodboy, 0 → “not valid”.

Compilers make tables like this out of a \`switch\`, out of virtual methods in C++, and out of arrays of function pointers. A protection author makes them on purpose, because a string search and a reference search both come up empty. Whenever a routine has no callers, look for its address as data.
`,
    },
    {
      kind: 'read',
      title: 'The obstacles',
      tldr: 'Three jumps to the lying error, then three results collected in cl with sete and and.',
      body: `
Scroll up from the table call to where the routine reads the two edit boxes, and read down:

- \`14000140E\` \`cmp byte [rbp-60], 0\` and \`je 1400014D4\`: no name → “Please enter your name and serial.”
- \`140001418\` \`cmp byte [rbp-20], 0\` and \`je 1400014D4\`: no serial → the same
- \`140001426\` \`call [lstrlenA]\`: length of the serial
- \`14000142C\` \`cmp eax, E\`: 14 characters?
- \`14000142F\` \`jne 1400014FC\`: no → **“Error 0x1F”**. Obstacle 1
- \`140001435\` \`cmp byte [rbp-1C], 2D\`: a dash at position 4?
- \`140001439\` \`jne 1400014FC\`: no → “Error 0x1F”. Obstacle 2
- \`14000143F\` \`cmp byte [rbp-17], 2D\`: a dash at position 9?
- \`140001443\` \`jne 1400014FC\`: no → “Error 0x1F”. Obstacle 3
- \`140001474\` \`cmp eax, edi\` and \`sete dil\`: first four digits right?
- \`140001496\` \`cmp eax, ebx\` and \`sete al\`: last four digits right?
- \`1400014AB\` \`sete cl\`: starts with TP?
- \`1400014AE\` \`and cl, dil\`
- \`1400014B1\` \`and cl, al\`: cl = all three together

Two kinds of check here. The first three **jump away** when they fail. The last three do not jump at all: each puts a 0 or a 1 in a register (\`sete\` = “set to 1 if equal”) and \`and\` joins them. Only if all three are 1 is cl 1.

So the lying error means: wrong shape. The honest “not valid” means: right shape, wrong numbers. The shape is \`TP??-0000-0000\`: only the \`T\` and the \`P\` are compared, and the two characters behind them are never looked at. The program's own serials say \`TP64\`, so that is what we write.
`,
    },
    {
      kind: 'read',
      title: 'Guide it by hand',
      tldr: 'Breakpoint, F8, and at every obstacle flip ZF with a double-click. At the end set RCX to 1.',
      body: `
Before you patch anything, prove the route. Put a breakpoint on \`14000142C\`, **F9**, register with \`Lena\` and \`12345\`, and step with **F8**.

- At \`14000142F\` x64dbg says **Jump is taken**. In the registers pane double-click the **ZF** flag: it flips, and the line now says the jump is not taken. F8.
- \`140001439\`: taken again. Flip ZF. F8.
- \`140001443\`: flip ZF. F8.
- Keep stepping to \`1400014B3\`. The honest answer is in cl, and it is 0. Double-click **RCX** in the registers and set it to 1.
- **F9**.

**“Thank you! TaskPlanner 64 is now registered.”** The status line turns to **“Status: registered”**.

You changed no byte of the program. You changed what the CPU believed at four moments. This is how you test a theory about a protection in thirty seconds, before spending time on patches.
`,
    },
    {
      kind: 'read',
      title: 'Make it stick',
      tldr: 'The same four places, as bytes: three jumps filled with NOPs, and `mov cl, 1` over the two ands.',
      body: `
- \`14000142F\`: the \`jne\`, 6 bytes → six \`90\`
- \`140001439\`: the \`jne\`, 6 bytes → six \`90\`
- \`140001443\`: the \`jne\`, 6 bytes → six \`90\`
- \`1400014AE\`: \`and cl, dil\` and \`and cl, al\`, 5 bytes together → \`mov cl, 1\` and three NOPs: \`B1 01 90 90 90\`. Fill with NOPs only pads the instruction you assemble over, so fill the \`and cl, al\` line with NOPs as a second step.

Careful at the jumps. Each \`cmp\` is the line **before** its \`jne\`. Select the \`jne\` line, not the \`cmp\`, or you fill the wrong six bytes and the program breaks somewhere else.

Save with **Ctrl+P → Patch File**. Run it, register with anything: thank you, status registered. Restart it: still registered.

Why it survives the restart: the goodboy writes a file, \`taskplanner.key\`, and at start-up the program only looks whether that file **exists**. That is luck. SpyCleaner checked again at start-up, and guiding it through the dialog was not enough there.

**A sneaky second way.** Leave the two \`and\`s alone and change the **table**: overwrite slot 0 at \`14000F0A0\` with the goodboy's address, \`10 16 00 40 01 00 00 00\`. Now both slots say thank you. The three jumps still have to go, because they never reach the table.
`,
    },
    {
      kind: 'debug64',
      title: 'Guide it here',
      intro: `
The real \`planner64.exe\`, from WinMain, running in the page. Its window opens, you press **Register** with the serial \`12345\` and the name you type below. Watch the status line in the **output** tab, and \`taskplanner.key\` in the **files** tab after a good run.

You can guide it by hand first: a breakpoint on \`14000142F\`, **F8**, and click **ZF** to flip it at each \`jne\`. Registers cannot be edited here, so that walk ends at the honest “not valid”. Then make it stick with patches.

No Windows PC? This counts for the hand-in.
`,
      task: 'Type any name, then patch it so that `12345` ends in **“Thank you! TaskPlanner 64 is now registered.”**',
      binary: 'planner64.exe',
      start: 0x140001000,
      view: [0x140001400, 0x140001530],
      canPatch: true,
      canFiles: true,
      fields: [{ id: 100, label: 'Name' }],
      clicks: [{ id: 102, type: { 101: '12345' } }],
      goal: (r) => r.status === 'exited' && r.patched && r.boxes[0] === 'Thank you! TaskPlanner 64 is now registered.',
      hints: [
        'Run with **F9**: “Error 0x1F”. That is the length check at `14000142F`, the first of three `jne`.',
        'Select each `jne` (`14000142F`, `140001439`, `140001443`) and **Assemble** `nop` with **Fill with NOPs** ticked: six NOPs each.',
        '`1400014AE`: **Assemble** `mov cl, 1`, then `1400014B1`: `nop`. The table call now picks the goodboy.',
      ],
      win: 'Thank you, registered, and the key file is in the folder: restart and the status line still says registered.',
    },
    {
      kind: 'quiz',
      title: 'Out of the table',
      question: 'Somebody patches `1400014AE` with `mov cl, 2`. What happens when they click Register?',
      options: [
        'The goodboy runs twice',
        'The program calls whatever 8 bytes sit behind the two table slots, as if they were an address',
        'Nothing: Windows checks table indexes',
      ],
      answer: 1,
      explain: '`call [rdx+rax*8]` with rax = 2 reads the 8 bytes at 14000F0B0 and jumps there. Nobody checks. A table call with a wrong index is a crash at best. It is also how a lot of exploits start.',
    },
    {
      kind: 'upload',
      title: 'Ship it',
      intro: 'Upload your patched `planner64.exe`. Any name with the serial `12345` must end in “Thank you!”.',
      accept: '.exe',
      check: checkPlannerPatch,
      hints: [
        'Three obstacles and one answer: `14000142F`, `140001439`, `140001443`, and `1400014AE`.',
        'The jumps: select the `jne` line, **Binary → Fill with NOPs**.',
        '`1400014AE`: Space, `mov cl, 1`, Fill with NOPs ticked. That only fills the first `and`: select `and cl, al` at `1400014B1` and fill it with NOPs too. Bytes `B1 01 90 90 90`.',
      ],
      win: 'patchwork registered as “asdf” with “12345”. Thank you, registered, and still registered after a restart.',
    },
    {
      kind: 'read',
      title: 'Bonus: the real serial',
      tldr: 'v = v × 7 + character over the name. Serial: TP64, v mod 10000, then v / 10000 mod 10000.',
      body: `
The numbers the first two \`sete\`s compare against come from the routine at \`140001530\`. It runs over the **name**:

- start with \`v = 0\`
- for each character: \`v = v × 7 + character\`, kept to 32 bits
- first group of digits: \`v mod 10000\`
- second group: \`(v / 10000) mod 10000\`, the division rounded down

Both groups are printed with four digits, zeros in front when needed. In front of it all goes \`TP64-\`, and a dash between the groups.

For \`Lena\`: \`TP64-1884-0003\`.

You can also watch it: on the original, breakpoint on \`140001474\`, register with a serial of the right shape like \`TP64-1234-5678\`, and look at eax and edi. One is what you typed. The other is what it wanted.
`,
    },
    {
      kind: 'serial',
      title: 'Keys for the crew',
      intro: 'A serial for each name, for the untouched program.',
      names: ['kestrel', 'mov_eax', 'patchwork'],
      serialFor: plannerSerial,
      hints: [
        'Python: `v = 0`, then for each byte c of the name: `v = (v * 7 + c) & 0xFFFFFFFF`.',
        '`f"TP64-{v % 10000:04d}-{v // 10000 % 10000:04d}"`',
        'Check with `Lena` → `TP64-1884-0003`. Capitals matter: `lena` gives another serial.',
      ],
      win: 'All three register in the original exe.',
    },
    {
      kind: 'chat',
      title: 'Out',
      lines: [
        { who: 'patchwork', text: 'patch and keygen both in the release. the error 0x1F thing nearly got me.' },
        { who: 'mov_eax', text: 'flip flags first, patch second. and when a routine has no callers, its address is lying around as data somewhere.' },
        { who: 'kestrel', text: 'last one of the act. the patch you want is five bytes and the hole is three. you will have to build an extension.' },
      ],
    },
  ],
}
