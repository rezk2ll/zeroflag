// Act 1: aesthetic patching. Every address, byte and patch was run on the real target: targets/solutions/test_phonebook64.py.
import { checkPhonebookPatch } from '@/lib/checks'
import type { Mission } from '../types'

export const c06: Mission = {
  id: 'c06',
  title: 'Make it look right',
  target: 'PhoneBook 64',
  binary: 'phonebook64.exe',
  minutes: 25,
  xp: 250,
  skills: ['finding message boxes', 'limit removal', 'aesthetic patching', 'string patching'],
  brief: 'Crack it, then fix the title bar and the red text so nobody can tell it was ever a trial.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Crippled',
      lines: [
        { who: 'kestrel', text: '**PhoneBook 64**. four entries, three groups, then it begs. lift both limits.' },
        { who: 'patchwork', text: 'and if it still says UNREGISTERED VERSION in the title bar after your crack, i send it back. a release has to look paid for.' },
        { who: 'mov_eax', text: 'new trick for finding a message box today: let it show, pause, and walk back into the program.' },
      ],
    },
    {
      kind: 'read',
      title: 'Look first',
      tldr: 'Two limits, one red line of text, one title. Four things that say “trial”.',
      body: `
Download \`phonebook64.exe\` and run it.

- Type a name, click **Add entry**. The fifth one: **“The unregistered version is limited to 4 entries.”**
- Click **Add group**. The fourth one: **“The unregistered version is limited to 3 groups.”**
- At the bottom, in red: **“Thank you for trying PhoneBook 64. Please register!”**
- In the title bar: **PhoneBook 64 - UNREGISTERED VERSION**

The first two stop you from using the program. The last two only remind you. Removing reminders is called **aesthetic patching**, and it is the difference between a crack and a release.
`,
    },
    {
      kind: 'read',
      title: 'Pause and walk back',
      tldr: 'Box on screen → F12, once → Call Stack → the first phonebook64 row → F2 → F9 → click OK. You land behind the call.',
      body: `
While a message box is on screen, the program is waiting deep inside Windows. You can use that.

- Open the program in x64dbg and press **F9** until its window shows.
- Add five entries, so the limit message is on screen. **Do not click OK.**
- In x64dbg press **F12** (pause). **Once.** You are somewhere in \`ntdll\` or \`win32u\`, and the title bar says **Main Thread**.
- Open the **Call Stack** tab (**Alt+K**). It is the chain of calls that led here, newest on top. The top rows are Windows: \`win32u\`, then \`user32\`, down to \`user32.MessageBoxA\`.
- Right under those is the first row that says \`phonebook64\`. Double-click it. The CPU tab jumps to \`1400014A0\`.
- Press **F2** on that line. The address turns red: a breakpoint. Then press **F9**.
- The program runs again. Now click **OK** on the message.

x64dbg stops on your breakpoint, the first instruction back in the program:

- \`14000149A\` \`call [MessageBoxA]\`
- \`1400014A0\` \`jmp 14000150F\`: you are here

**Frozen is normal.** While x64dbg says *Paused*, the program does nothing: its windows do not react and Alt+Tab will not bring them up. F9 wakes it.

**Pause once.** A second F12 does not pause again. x64dbg prints \`Error setting breakpoint ... (SetBPX)\`, keeps saying *Running*, and the program stays frozen. If that happens, restart with Ctrl+F2.

**Not Alt+F9.** “Run to user code” is the shortcut people reach for here. On this program it stops at \`140001970\` instead, a small function the program runs every time a thread starts, and you never get to click OK. The Call Stack does not have that problem.

This works for any window that blocks the program. No API name needed, no string needed.
`,
    },
    {
      kind: 'read',
      title: 'The entries limit',
      tldr: 'Two jumps to the same place: “fewer than 4” or “registered”. Make the first one always jump.',
      body: `
That \`call\` at \`14000149A\` is shared: both limit messages end there. Scroll up to where the entries message is prepared:

- \`1400013B6\` \`mov eax, [140015040]\`: the “registered” variable
- \`1400013BC\` \`cmp dword [140015044], 4\`: the number of entries, against 4
- \`1400013C3\` \`jl 1400014DB\`: fewer than 4 → add the entry
- \`1400013C9\` \`test eax, eax\`
- \`1400013CB\` \`jne 1400014DB\`: registered → add the entry
- \`1400013D1\` \`lea rdx, ...\`: “...limited to 4 entries...”
- \`1400013E2\` \`jmp 140001494\`: to the shared message box

In C this was one line: \`if (!registered && entries >= 4) nag;\`. The compiler made two jumps to the same address out of it. You will see this shape all the time: **two different tests, one landing place**.

**Patch:** on \`1400013C3\` press Space, type \`jmp 1400014DB\`, and keep **Fill with NOPs** ticked. The \`jl\` was 6 bytes (\`0F 8C\` and a 4-byte distance). The \`jmp\` is 5 (\`E9\` and a distance). The sixth byte becomes a \`nop\`, so the next instruction still starts where it should.
`,
    },
    {
      kind: 'quiz',
      title: 'Why fill with NOPs',
      question: 'You replace a 6-byte instruction with a 5-byte one and leave the sixth byte as it was. What happens when the CPU gets there?',
      options: [
        'Nothing. The CPU skips bytes it does not need',
        'The leftover byte is decoded as the start of the next instruction, and what follows is read wrong',
        'x64dbg refuses to save the file',
      ],
      answer: 1,
      explain: 'The CPU has no idea where instructions were “meant” to start. It decodes whatever comes next. Here the jump is always taken, so the stray byte would never run. Make the habit anyway: fill, always.',
    },
    {
      kind: 'read',
      title: 'Groups, and the red text',
      tldr: 'The same shape twice more: 140001480 for the groups, 1400013FB for the red line.',
      body: `
**The groups limit** sits a little lower, same pattern:

- \`14000146F\` \`mov r8d, [140015048]\`: the number of groups
- \`140001476\` \`mov eax, [140015040]\`: registered
- \`14000147C\` \`cmp r8d, 3\`
- \`140001480\` \`jl 1400014A2\`: fewer than 3 → add the group
- \`140001482\` \`test eax, eax\`
- \`140001484\` \`jne 1400014A2\`: registered → add the group

**Patch:** \`140001480\`, \`jl\` → \`jmp 1400014A2\`. A short jump this time: \`7C\` becomes \`EB\`.

**The red text.** You know its words, so a string search is fine here: right-click, **Search for → Current module → String references**, filter on \`Thank you\`. It leads to the paint code:

- \`1400013EE\` \`call [BeginPaint]\`
- \`1400013F4\` \`cmp dword [140015040], 0\`: registered?
- \`1400013FB\` \`jne 14000143F\`: yes → skip the drawing
- \`140001439\` \`call [TextOutA]\`: draws the red line
- \`14000143F\`: EndPaint

**Patch:** \`1400013FB\`, \`jne\` → \`jmp 14000143F\` (\`75\` → \`EB\`).
`,
    },
    {
      kind: 'read',
      title: 'The title bar',
      tldr: 'No check at all: it is a string in the file. Overwrite it, same length or shorter, zeros behind it.',
      body: `
The title is never tested. It is just text in the \`.rdata\` section: \`PhoneBook 64 - UNREGISTERED VERSION\`, 35 characters and a zero byte, at \`14000F00C\`.

- In the dump press **Ctrl+G** and go to \`14000F00C\`.
- Select the 35 bytes of the string and press **Ctrl+E**.
- Type the new title in the ASCII field, for example \`PhoneBook 64 - Registered\`.
- Make every byte you did not use \`00\`.

Two rules for patching strings:

- **Never longer than the old one.** Behind the string is the next string. Write past the end and you eat it.
- **A zero byte ends it.** C strings stop at the first \`00\`. No zero, and the program prints on until it finds one somewhere.

**Ctrl+P → Patch File** saves the code patches and the string together.
`,
    },
    {
      kind: 'quiz',
      title: 'One flag',
      question: 'Three of the four things read the same variable, `[140015040]`. Its starting value 0 is a byte in the file. You set that byte to 1 on a fresh copy and change nothing else. What is left to fix?',
      options: ['Everything: data patches do not survive a restart', 'Only the title bar', 'The groups limit and the title bar'],
      answer: 1,
      explain: 'Entries, groups and the red text all ask the flag, so one byte fixes all three. The title is plain text that nothing checks. One data byte and one string: that is the whole release.',
    },
    {
      kind: 'debug64',
      title: 'Crack it here',
      intro: `
The real \`phonebook64.exe\`, from WinMain, running in the page. Its window paints, then you add six names and press **Add group** five times, then close it. Every click arrives as a \`WM_COMMAND\` through \`GetMessageA\` and \`DispatchMessageA\` into the window code at \`140001350\`. The **windows calls** tab shows each one.

The title bar is a string in the data. The **dump** tab shows memory from \`14000F000\`, and edits it the way x64dbg's binary edit does (**Ctrl+E** there).

No Windows PC? This counts for the hand-in.
`,
      task: 'Patch it so the run keeps **all six names and five groups**, shows **no nag**, paints **no red line**, and the title bar no longer says **UNREGISTERED**.',
      binary: 'phonebook64.exe',
      start: 0x140001000,
      view: [0x140001350, 0x14000151b],
      dump: 0x14000f000,
      canPatch: true,
      clicks: [
        ...['Ada', 'Grace', 'Alan', 'Linus', 'Ken', 'Dennis'].map((n) => ({ id: 101, type: { 100: n } })),
        ...Array.from({ length: 5 }, () => ({ id: 102 })),
      ],
      goal: (r) =>
        r.status === 'exited' &&
        r.patched &&
        r.boxes.length === 0 &&
        r.drawn.length === 0 &&
        r.lists[0]?.length === 6 &&
        r.lists[1]?.length === 5 &&
        // the old string has 35 characters and a zero: longer means its zero was overwritten and the next string runs on
        r.title.trim() !== '' &&
        r.title.length <= 35 &&
        !/unregistered/i.test(r.title) &&
        /^[\x20-\x7e]*$/.test(r.title),
      hints: [
        'Run with **F9** first: four names, three groups, four nags and the red line. Then read the window code from `140001350`.',
        'Entries: `1400013C3` → `jmp 0x1400014DB`. Groups: `140001480` → `jmp 0x1400014A2`. Red line: `1400013FB` → `jmp 0x14000143F`. Keep **Fill with NOPs** ticked for each.',
        'The title starts at `14000F00C`. **Go to** it in the dump and **Write text** `PhoneBook 64`. Then **Go to** `14000F018` and **Write hex** 23 zeros (`00 00 ...`). Then **restart** and **F9**.',
      ],
      win: 'Six names, five groups, no red, and a clean title bar. Three jumps and one string: the trial is gone.',
    },
    {
      kind: 'upload',
      title: 'Ship it',
      intro: 'Upload your patched `phonebook64.exe`: no entries limit, no groups limit, no red text, and a title bar without the word UNREGISTERED. Three jumps or one flag byte, your call.',
      accept: '.exe',
      check: checkPhonebookPatch,
      hints: [
        'Code way: `1400013C3` → `jmp 1400014DB` (with fill), `140001480` → `jmp 1400014A2`, `1400013FB` → `jmp 14000143F`.',
        'Data way: one byte at `140015040` from `00` to `01`.',
        'Either way the title is separate: the string at `14000F00C`, at most 35 characters, zeros behind it.',
      ],
      win: 'patchwork added twenty entries and six groups. No red line, clean title. It looks like the paid version, because now it is.',
    },
    {
      kind: 'chat',
      title: 'Out',
      lines: [
        { who: 'patchwork', text: 'that is a release. thanks.' },
        { who: 'mov_eax', text: 'you had two ways in again: three jumps or one byte of data. always ask what the checks have in common before you patch them one by one.' },
        { who: 'kestrel', text: 'next one counts its own runs and goes into limited mode after five. no flag to flip. you compare a good run with a bad one.' },
      ],
    },
  ],
}
