// Act 1: API breakpoints and a double check. Every address, byte, patch and serial was run on the real target:
// targets/solutions/test_cleaner64.py.
import { checkCleanerPatch, cleanerSerial } from '@/lib/checks'
import type { Mission } from '../types'

export const c08: Mission = {
  id: 'c08',
  title: 'Follow the API',
  target: 'SpyCleaner 64',
  binary: 'cleaner64.exe',
  minutes: 35,
  xp: 350,
  skills: ['API breakpoints', 'exceptions', 'double checks', 'serial fishing', 'keygen'],
  brief: 'It says “Registration successful” and then “not registered”. Find the routine that really decides.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Success. Or not.',
      lines: [
        { who: 'kestrel', text: '**SpyCleaner 64**. pretend spyware cleaner. scans, refuses to clean until you register.' },
        { who: 'patchwork', text: 'i already tried the obvious jump. it said “Registration successful. Thank you!” and then “could not be verified”. and it stops my debugger dead at start.' },
        { who: 'mov_eax', text: 'that stop is an exception it throws on purpose and catches itself. and what you patched was the front door. the program asks somebody else at start-up.' },
      ],
    },
    {
      kind: 'read',
      title: 'An exception on purpose',
      tldr: 'x64dbg stops on `ud2` at 140001030. The program catches that itself. Shift+F9 hands it over.',
      body: `
Open \`cleaner64.exe\` in x64dbg and press **F9** until something happens. x64dbg stops and the log says:

**First chance exception on 140001030 (C000001D, EXCEPTION_ILLEGAL_INSTRUCTION)**

- \`14000102A\` \`call [AddVectoredExceptionHandler]\`
- \`140001030\` \`ud2\`

\`ud2\` is an instruction whose only job is to be invalid. The line before it is the explanation: the program installed **its own exception handler**. That handler catches the illegal instruction, steps over it, and the program runs on as if nothing happened.

A debugger sees every exception before the program does. That is the “first chance”. It stops and asks you.

- **Shift+F9** (run, pass the exception): hand it to the program. Its handler does the rest.
- Tired of being asked: **Options → Preferences → Exceptions**, and add \`C000001D\` to the ignored list.

Protectors do this a lot. With no debugger the handler runs and all is well. With a debugger that swallows the exception, the handler never runs, and the program takes a different path. When a target acts strange only under x64dbg, read the **Log** tab for exceptions first.
`,
    },
    {
      kind: 'read',
      title: 'The usual suspects',
      tldr: 'A program must call Windows to read what you typed. Break on that call instead of hunting strings.',
      body: `
Run the program without the debugger first: status **“UNREGISTERED version: scanning only, no removal”**, the About box says **“This copy is NOT registered.”**, and any name and code give **“Invalid registration code.”**

Strings can be hidden, encrypted, or built at run time. API calls are harder to hide: to read an edit box the program has to ask Windows. The crews kept a list. It is still good, with an \`A\` (ANSI) or \`W\` (wide) at the end of most names:

- **reading input:** \`GetWindowTextA\`, \`GetDlgItemTextA\`, \`GetDlgItemInt\`
- **messages:** \`MessageBoxA\`, \`MessageBoxExA\`
- **registry:** \`RegOpenKeyExA\`, \`RegQueryValueExA\`, \`RegSetValueExA\`
- **files:** \`CreateFileA\`, \`ReadFile\`, \`WriteFile\`
- **INI files:** \`GetPrivateProfileStringA\`, \`WritePrivateProfileStringA\`
- **strings:** \`lstrcmpA\`, \`lstrlenA\`, \`wsprintfA\`
- **time:** \`GetSystemTime\`, \`GetLocalTime\`, \`SetTimer\`
- **windows:** \`CreateWindowExA\`, \`ShowWindow\`, \`DialogBoxParamA\`

Not sure which ones a target uses? Right-click in the code, **Search for → Current module → Intermodular calls**. That lists every API call in the program.
`,
    },
    {
      kind: 'read',
      title: 'In through GetWindowTextA',
      tldr: '`bp GetWindowTextA`, click Register, Ctrl+F9, F8. Below the two reads: check 1, the success box, and then a second call.',
      body: `
In the command bar: \`bp GetWindowTextA\`. Type a name and a code in the program and click **Register**. x64dbg stops in user32. **Ctrl+F9**, **F8**: back in the program, right after the first read (the name). Delete the API breakpoint now (Alt+B), or it stops again on the second read and on every edit box after. The second read (the code) follows, and then:

- \`1400014B0\` \`call 1400015E0\`: **check 1**, is the code right?
- \`1400014B5\` \`test eax, eax\`
- \`1400014B7\` \`je 1400015AE\`: no → “Invalid registration code.”
- \`1400014BD\` and on: two calls to \`WritePrivateProfileStringA\`. Name and code go into \`cleaner.ini\`
- \`1400014FA\` \`lea rdx, ...\`: “Registration successful. Thank you!”
- \`140001511\` \`call [MessageBoxA]\`
- \`140001517\` \`call 140001690\`: **a second check**
- \`14000151C\` \`test al, al\`
- \`14000151E\` \`jne 14000153D\`
- \`140001520\` \`lea rdx, ...\`: “Your registration information could not be verified...”

Now do what patchwork did. Fill the \`je\` at \`1400014B7\` with NOPs (6 bytes) and register with rubbish:

- **“Registration successful. Thank you!”**
- **“Your registration information could not be verified. SpyCleaner 64 is not registered.”**
- status: still UNREGISTERED. About: still NOT registered.

That is a **double check**. Check 1 guards the dialog. Then the program saves what you typed and asks \`140001690\` to check it all over again.
`,
    },
    {
      kind: 'quiz',
      title: 'Who decides',
      question: 'Go to `140001690` and press **Ctrl+R** (references). It is called from four places: at start-up, after registering, for the status line and in the About box. What does that tell you?',
      options: [
        'It is a helper that draws text, since so many places use it',
        'It is the routine the whole program trusts. Patch this one and every caller gets the answer you want',
        'You need four patches, one at each caller',
      ],
      answer: 1,
      explain: 'The routine that is asked at start-up and in the About box is the one that matters. A check that only the Register button calls is a front door. One patch inside the callee beats four patches at the callers.',
    },
    {
      kind: 'read',
      title: 'Read the real check',
      tldr: 'It reads cleaner.ini back and returns its verdict in AL. Every exit but one leaves AL = 0.',
      body: `
- \`140001690\` \`push rbp\`: start of the routine
- \`1400016E4\` \`call r15\`: GetPrivateProfileStringA, section License, key Name
- \`140001705\` \`call r15\`: the same for key Serial
- \`14000170B\` \`call [lstrlenA]\`: length of the name
- \`140001713\` \`xor eax, eax\`: al = 0, “not registered”
- \`140001715\` \`cmp ecx, 4\` and \`jl 1400017CC\`: name shorter than 4 → leave with 0
- \`14000171E\` \`cmp byte [rbp-10], 53\`: first character \`S\`?
- \`140001728\` \`cmp byte [rbp-F], 43\`: second character \`C\`?
- then a dash, the digits, and a number worked out from the name
- \`1400017B4\` \`cmp eax, ecx\`: the number you typed against the number it worked out
- \`1400017C2\` \`cmp eax, 9\`: exactly 9 characters?
- \`1400017C5\` \`sete al\`: **the only place AL becomes 1**
- \`1400017DB\` \`ret\`

A function hands its result back in **RAX**. When the result is a yes or no, compilers use just the lowest byte, **AL**. The callers do \`test al, al\`. So the whole protection is one question: does this routine return AL = 0 or not?

**The patch.** On \`140001690\`, assemble two lines:

- \`mov al, 1\`
- \`ret\`

Three bytes: \`B0 01 C3\`. The routine now answers yes before it reads anything. Start the patched file: **“REGISTERED version”** at once, About says **“Registered version.”**, no registering needed, no ini file needed. The NOPs at the front door are not needed either.
`,
    },
    {
      kind: 'debug64',
      title: 'Both doors, here',
      intro: `
The real \`cleaner64.exe\`, from WinMain, running in the page. It installs its handler, hits its own \`ud2\`, and carries on: the **windows calls** tab shows the exception going to the program's handler and coming back. Then it shows its window, you press **Register** with whatever is in the two boxes, and then **About**.

Try the front door first if you like: nop the \`je\` at \`1400014B7\` and watch the double check catch you. Then press **undo patches** and fix only the routine that decides.

No Windows PC? This counts for the hand-in.
`,
      task: 'With a wrong code in the boxes, make **About** say **Registered version.**, with no “could not be verified”. Leave the front door alone: Register must still say “Invalid registration code.”',
      binary: 'cleaner64.exe',
      start: 0x140001000,
      view: [0x140001490, 0x1400017dc],
      canPatch: true,
      fields: [
        { id: 100, label: 'Name' },
        { id: 101, label: 'Code' },
      ],
      clicks: [{ id: 102 }, { id: 103 }],
      goal: (r) =>
        r.status === 'exited' && r.patched && r.boxes[0] === 'Invalid registration code.' && r.boxes.at(-1) === 'SpyCleaner 64\nRegistered version.',
      hints: [
        'Run with **F9**: “Invalid registration code.”, then About says NOT registered. The front door does not matter: the start-up and About ask `140001690`.',
        'Select `140001690`, **Assemble** `mov al, 1`.',
        'Then select the next line, `140001692`, and **Assemble** `ret`. Run again.',
      ],
      win: 'Wrong code, and About says Registered version. Three bytes in the routine that decides.',
    },
    {
      kind: 'upload',
      title: 'Ship it',
      intro: 'Upload your patched `cleaner64.exe`. It must be registered from the first start, with no `cleaner.ini` next to it.',
      accept: '.exe',
      check: checkCleanerPatch,
      hints: [
        'Not the `je` at `1400014B7`. That only changes what the dialog says.',
        'The routine at `140001690` must return with AL not zero.',
        '`mov al, 1` and `ret` on the first line of the routine: `B0 01 C3`.',
      ],
      win: 'patchwork started it in an empty folder: REGISTERED version. Three bytes in the right routine did what six bytes in the wrong one could not.',
    },
    {
      kind: 'read',
      title: 'Bonus: fish it, then keygen it',
      tldr: 'Check 1 builds the right code and compares. So the right code is in memory, and the routine that builds it is short enough to read.',
      body: `
A patch is fine. A serial is better. Look into check 1 at \`1400015E0\`: it works a number out of the name, prints it with \`wsprintfA\` and the format \`SC-%06u\`, and compares the result with your code using \`lstrcmpA\`.

**Fish:** on the original file, \`bp lstrcmpA\`, register with name \`Lena\` and any code. At the stop, RCX points to the right code, \`SC-594628\`, and RDX to yours.

**Keygen:** fishing gives you one code for one name. For any name, you need the maths, and nobody hands that over: read it. It all sits between \`140001610\` and \`140001651\`: a start value, a loop that eats one character of the name per pass, and five lines after the loop. Step through it with a short name and keep your eyes on **R8D**.

Then write it again in Python, or whatever you like. The compiler dressed a few plain operations up. If one stops you, search “<instruction> x86” first. The hints say what the instructions do, not what the answer is:

- \`shl ecx, 5\` and then \`add ecx, r8d\` {?Shift left by 5 means multiply by 32: each place doubles, five times. ECX was a copy of R8D, so adding R8D once more makes it one more than 32 times. Shifting is cheaper than multiplying, so compilers write it this way.?}
- \`or al, 20\` {?OR with 20h switches one bit on and leaves the rest. In ASCII that bit is the whole difference between a capital and a small letter: \`K\` is 4Bh, \`k\` is 6Bh.?}
- \`imul rax, rax, 431BDE83\` and then \`shr rax, 32\` {?A multiply by a huge strange constant, followed by a shift right, is a division by a fixed number in disguise: the real divide instruction is slow. To find the number, take 2 to the power of the shift and divide by the constant. x64dbg shows the shift in hex: 32h is 50.?}
- \`imul eax, eax, F4240\` and then \`sub r8d, eax\` {?The result of a division, multiplied back and taken away from the number you started with: what stays is the remainder. Five instructions here were one \`%\` in the source.?}
- the registers themselves: \`ecx\`, \`r8d\` {?They hold 32 bits. Whatever goes above FFFFFFFFh falls off, and no instruction says so. Python numbers never overflow, so cut it yourself: \`& 0xFFFFFFFF\` after every step that can grow.?}

The real check at \`140001690\` does the same sum, and it also wants a name of at least 4 characters.

Test your keygen: \`Lena\` → \`SC-594628\`.
`,
    },
    {
      kind: 'serial',
      title: 'Keys for the crew',
      intro: 'Make a code for each name. These go into the untouched program, and they must survive the double check.',
      names: ['kestrel', 'mov_eax', 'patchwork'],
      serialFor: cleanerSerial,
      hints: [
        'Run the name `Lena` through `140001610` to `140001651` and write down R8D after each pass of the loop. Four passes, four numbers. Your code must give the same four.',
        'One pass: R8D = R8D × 33 + (the character OR 20h), cut to 32 bits. It starts at `5C64`. After the loop: R8D mod 1000000.',
        'Python: `h = 0x5C64`, then for each byte c of the name: `h = (h * 33 + (c | 0x20)) & 0xFFFFFFFF`. The code: `f"SC-{h % 1000000:06d}"`.',
      ],
      win: 'All three register in the original exe and stay registered after a restart: the ini file holds a name and a code the real check agrees with.',
    },
    {
      kind: 'chat',
      title: 'Out',
      lines: [
        { who: 'patchwork', text: 'patch works, keys work. i am shipping the keygen. cleaner.' },
        { who: 'mov_eax', text: 'when a program says yes and then no, stop patching the yes. find who it asks when it starts. that one is the boss.' },
        { who: 'kestrel', text: 'next: no debugger. a hex editor, the PE header and your head.' },
      ],
    },
  ],
}
