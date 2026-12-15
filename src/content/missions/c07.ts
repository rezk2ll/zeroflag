// Act 1: a trial counter. Every address, byte and patch was run on the real target: targets/solutions/test_trial64.py.
import { checkTrialPatch } from '@/lib/checks'
import type { Mission } from '../types'

export const c07: Mission = {
  id: 'c07',
  title: 'Thirty days',
  target: 'Trial 64',
  binary: 'trial64.exe',
  minutes: 30,
  xp: 300,
  skills: ['trials', 'run comparison', 'breakpoint types', 'patching the cause'],
  brief: 'A trial that counts down. Compare a good run with an expired one, find where they split, and fix the cause.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Five runs',
      lines: [
        { who: 'kestrel', text: '**Trial 64**. five runs, then limited mode and a nag when you close it. make it run forever.' },
        { who: 'mov_eax', text: 'you do not know where the check is. you do not need to. the program acts one way while the trial is good and another way after. somewhere a jump changes direction. find the jumps that change.' },
        { who: 'patchwork', text: 'and no “run 9 of your 5 trial runs” in the release please. i have seen that crack. everybody laughed.' },
      ],
    },
    {
      kind: 'read',
      title: 'Look first',
      tldr: 'The counter is a file next to the exe: `trial.dat`. Keep one good copy and one expired copy.',
      body: `
Download \`trial64.exe\` into an empty folder and run it six times.

- runs 1 to 5: **“This is run N of your 5 trial runs.”**, title “Trial 64 - trial version”
- run 6: **“Your trial period is over. The program will run in limited mode.”**, title “Trial 64 - LIMITED MODE”, and when you close it: **“Buy Trial 64 today and get rid of this ugly closing screen!”**

After the first run a file appeared next to the program: \`trial.dat\`, four bytes. That is the counter. Delete it and you are back at run 1.

Now make your two test states:

- copy the \`trial.dat\` from run 1, name it \`good.dat\` (not the one from run 5: it holds 5, so the next run is already over)
- copy the one from run 6, name it \`expired.dat\`

Copy either one over \`trial.dat\` and you choose which program you get. A reverser who can switch the target between “works” and “refuses” at will has already half won.
`,
    },
    {
      kind: 'hex',
      title: 'Read the counter',
      intro: 'Open `trial.dat` in a hex editor. The number is stored little-endian: lowest byte first.',
      rounds: [
        { ask: 'You ran the program 3 times from fresh. Which four bytes are in the file?', answer: '03 00 00 00', hint: 'A 32-bit number 3, lowest byte first.' },
        { ask: 'You put `FF 00 00 00` in the file and start the program. Which run does it think this is? (decimal)', answer: '256', hint: 'It reads 255 earlier runs and adds this one.' },
      ],
      win: 'So one way to beat it is to delete the file before every start. That is a workaround. kestrel wants the program fixed.',
    },
    {
      kind: 'read',
      title: 'Get close with an API breakpoint',
      tldr: '`bp CreateFileA` stops where the program opens trial.dat. Ctrl+F9, F8, and you are in the trial code.',
      body: `
The program has to open its counter file. Windows opens files with \`CreateFileA\`.

In the command bar: \`bp CreateFileA\`, then **F9**. x64dbg stops inside kernel32. **RCX** holds the first argument: right-click it, **Follow in Dump**, and read \`trial.dat\`. Then **Ctrl+F9** and **F8**, and you are in the program:

- \`140001088\` \`call [CreateFileA]\`: open trial.dat for reading
- \`14000108E\` \`cmp rax, -1\`
- \`140001092\` \`je 1400010DB\`: no file → zero earlier runs
- \`1400010B4\` \`call [ReadFile]\`: read 4 bytes
- \`1400010D7\` \`mov r15d, [rbp-20]\`: **r15d = the counter from the file**
- \`1400010DB\` \`lea edi, [r15+1]\`: this run = counter + 1
- \`14000110D\` \`call [CreateFileA]\`: open trial.dat for writing
- \`140001139\` \`call [WriteFile]\`: save the new counter
- \`140001148\` \`cmp r15d, 5\`
- \`14000114C\` \`jl 14000117A\`

Delete the API breakpoint now (**Breakpoints** tab, Alt+B) or it stops on every file the program opens. Put a normal one (**F2**) on \`140001088\` instead: every session starts there.
`,
    },
    {
      kind: 'read',
      title: 'Four kinds of breakpoint',
      tldr: 'Software (F2), hardware, conditional, memory. You will need all four before this site is done with you.',
      body: `
**Software** (F2, or \`bp\`). x64dbg writes the byte \`CC\` over the instruction. Unlimited, fast, and visible to a program that reads its own code.

**Hardware.** Right-click a line, **Breakpoint → Set Hardware on Execution**. The address goes into one of the CPU's debug registers. No byte changes, so a program that checksums itself sees nothing. There are only **four**.

**Conditional.** In the Breakpoints tab, right-click a breakpoint, **Edit**. Set **Break Condition** to \`r15d >= 5\` and it only stops on an expired trial. The same window has **Log Text**: write \`counter={d:r15}\` and it prints the value to the Log tab.

**Memory.** In the dump, right-click, **Breakpoint → Memory, Access**. It stops on whichever instruction touches those bytes. That answers “who reads this variable?” without reading any code.
`,
    },
    {
      kind: 'read',
      title: 'Compare the jumps',
      tldr: 'Step the good run and mark every conditional jump. Step the expired run. Only the jumps that changed matter.',
      body: `
The method, and it works on any program with two behaviours:

**Round 1, trial good.** Copy \`good.dat\` over \`trial.dat\`. **Ctrl+F2** (restart), **F9** to your breakpoint at \`140001088\`, then **F8** through the code. On every conditional jump look at the line under the code (“Jump is taken” or not) and put a comment on it with the **;** key: \`V\` when it jumps, \`X\` when it does not. Comments survive a restart.

When you reach the message box, click it away and keep going: close the program's window and step on to the end.

**Round 2, trial over.** Copy \`expired.dat\` over \`trial.dat\`, restart, step again. At every jump compare with your mark.

Nearly all of them do the same thing both times: file found, read fine, write fine. Those are not the protection. **Two change:**

- \`14000114C\` \`jl 14000117A\`: good → jumps to “run N of 5”. Expired → falls into “trial period is over”.
- \`140001330\` \`jl 14000134E\`: good → jumps over the closing nag. Expired → shows it.

Both sit behind a compare of the same register: **r15d**, the number read from the file.

Tip: **Ctrl+F8** (animate over) steps by itself and shows you the path like a film. **F12** stops it.
`,
    },
    {
      kind: 'quiz',
      title: 'The lazy patch',
      question: 'You make both jumps unconditional (`7C` → `EB`, twice) and run the patched file with `expired.dat` copied over `trial.dat`. What does the start message say?',
      options: ['“This is run 1 of your 5 trial runs.”', '“This is run 7 of your 5 trial runs.”', '“Your trial period is over.”'],
      answer: 1,
      explain: 'The jumps are forced, the counter is not. It still reads 6 from the file, adds 1, prints 7, saves 7. The program works, and the message tells everybody it was patched by somebody in a hurry.',
    },
    {
      kind: 'read',
      title: 'Patch the cause',
      tldr: 'Both jumps ask r15d. Make r15d zero where it is loaded: one patch, and the program believes it.',
      body: `
Two jumps went wrong because one number was too high. Fix the number.

At \`1400010D7\` the program loads the counter: \`mov r15d, [rbp-20]\`, four bytes (\`44 8B 7D E0\`). Replace it with

- \`xor r15d, r15d\`

That is three bytes (\`45 31 FF\`), and Fill with NOPs adds one \`90\`.

Now every start reads the file, throws the number away, and goes on with 0 earlier runs. It prints “run 1 of your 5”, writes 1 back to \`trial.dat\`, takes both jumps the good way by itself, and never shows the nag. You did not touch a single jump.

Why \`xor\` and not \`mov r15d, 0\`? Count: \`mov r15d, 0\` is six bytes (\`41 BF 00 00 00 00\`), and you have four. \`xor reg, reg\` is the shortest way to make a zero, which is why compilers use it everywhere.

**Symptom or cause.** The jumps were symptoms. The value was the cause. A patch at the cause is smaller, and it fixes the places you have not found yet.
`,
    },
    {
      kind: 'debug64',
      title: 'Run out the trial here',
      intro: `
The real \`trial64.exe\`, from WinMain, running in the page with a folder of its own. Each run writes its counter to \`trial.dat\`, and the file is still there when you press **restart**: watch it in the **files** tab.

No Windows PC? Do the whole job here: this counts for the hand-in.
`,
      task: 'Use up the five runs. Then patch the cause, so that even with an expired `trial.dat` the run says **run 1 of your 5** and closes without a nag.',
      binary: 'trial64.exe',
      start: 0x140001000,
      view: [0x140001000, 0x140001360],
      canPatch: true,
      canFiles: true,
      goal: (r) => {
        const t = r.before['trial.dat']
        const runs = t && t.length >= 4 ? t[0] | (t[1] << 8) | (t[2] << 16) | (t[3] << 24) : 0
        return r.status === 'exited' && r.patched && runs >= 5 && r.boxes.length === 1 && /^This is run [1-5] of your 5/.test(r.boxes[0])
      },
      hints: [
        'Press **F9**, then **restart**, six times. The sixth run is over: two message boxes, and `trial.dat` holds `06 00 00 00`.',
        'The counter is loaded at `1400010D7`: `mov r15d, [rbp-20]`.',
        'Select `1400010D7`, press **Space** (assemble), type `xor r15d, r15d`, keep **Fill with NOPs** ticked, then run again.',
      ],
      win: 'An expired trial.dat, and it still says run 1 of 5. You fixed the cause, not the jumps.',
    },
    {
      kind: 'upload',
      title: 'Ship it',
      intro: 'Upload your patched `trial64.exe`. With any `trial.dat` next to it, it must say “run 1 of your 5 trial runs” and close without a nag.',
      accept: '.exe',
      check: checkTrialPatch,
      hints: [
        'One instruction: `1400010D7`. Do not touch the two `jl`.',
        'Space on that line, type `xor r15d, r15d`, keep Fill with NOPs ticked. Bytes: `45 31 FF 90`.',
        'Test it yourself first: put `FF 00 00 00` in trial.dat and start the patched file.',
      ],
      win: 'patchwork fed it a trial.dat with 77 in it. “This is run 1 of your 5 trial runs.” Every time. Four bytes.',
    },
    {
      kind: 'chat',
      title: 'Out',
      lines: [
        { who: 'patchwork', text: 'run 1 of 5, forever. no nag. shipped.' },
        { who: 'mov_eax', text: 'two things to keep. one: compare a good run with a bad run and only look at what changes. two: when two checks ask the same value, go where the value is born.' },
        { who: 'kestrel', text: 'next target says “registration successful” and one second later says it is not registered. have fun.' },
      ],
    },
  ],
}
