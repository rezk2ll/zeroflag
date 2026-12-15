// Act 4, mission "Guards guarding guards", on guard64.exe.
// Every address, value and outcome in this text is proven by targets/solutions/test_guard64.py and by
// walks through x64dbg; tests/missions.test.ts pins the ones the app checks.
import starter from '../../../targets/solutions/guard64_crack_starter.py?raw'
import { checkGuardPatch } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

/** guard function, and what its region covers */
export const GUARD_WEB: [string, string][] = [
  ['140001000', 'the key N'],
  ['1400010E0', 'guard 1400012A0, the RSA code and the check'],
  ['1400011C0', 'guards 140001000 and 1400010E0'],
  ['1400012A0', 'guard 1400011C0'],
]

export const guards: Mission = {
  id: 'm09',
  title: 'Guards guarding guards',
  target: 'BlinkNote Pro 4.1 (Blinksoft)',
  binary: 'guard64.exe',
  minutes: 60,
  xp: 700,
  skills: ['anti-tamper', 'hardware breakpoints', 'integrity webs'],
  brief: 'The program checksums its key, its code and its own checksum code. Your breakpoint counts as a patch. Find every guard and take the web down.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'It knows',
      lines: [
        { who: 'kestrel', text: '**BlinkNote Pro 4.1**. same RSA key as 4.0. should be a ten-minute job: run our key swap, ship.' },
        { who: 'patchwork', text: 'ran the swap. crew licence: refused. no message box, no crash. just “Invalid licence.”' },
        { who: 'patchwork', text: 'it gets worse. ORIGINAL exe, your genuine licence, one breakpoint on the memcmp. refused. i remove the breakpoint. accepted.' },
        { who: 'mov_eax', text: 'your breakpoint is a byte. `CC`, written into the code. the program checksums its code. it saw you.' },
        { who: 'mov_eax', text: 'and it does not complain, which is the smart part. it lets the checksum bleed into the maths, so the answer is just wrong. no error to search for.' },
        { who: 'kestrel', text: 'so find the checksum and kill it.' },
        { who: 'mov_eax', text: 'there will be more than one. and they will be watching each other.' },
      ],
    },
    {
      kind: 'read',
      title: 'What a guard is',
      tldr: 'A loop that checksums a piece of the running program and expects one number. Good ones don’t compare. They poison.',
      body: `
A **guard** is a small piece of code that reads a region of its own program, bytes as they sit in memory, and boils them down to one number. The vendor computed that number at build time and stored it. Same bytes, same number.

The lazy version:

${code(`
if (checksum(code) != 0x1234ABCD)  exit();
`)}

You know how that dies: find the compare, flip the jump. Act 1.

The version you are facing:

${code(`
key ^= checksum(code) ^ 0x1234ABCD;     // 0 if nothing changed
`)}

No compare, no jump, no message. If the code is untouched, the line xors in a zero and nothing happens. If one byte changed, some number deep in the licence maths is off and the program honestly computes a wrong result. The failure shows up far from its cause.

Two more things make it a **web**:

- Guards cover **each other's code**. Patch a guard, and another guard's checksum changes.
- A software breakpoint is a \`CC\` byte in the code. To a guard, your debugger is a patch.

The idea is from 2001 (Chang and Atallah, “Protecting Software Code by Guards”). Commercial protectors all ship some form of it.
`,
    },
    {
      kind: 'checklist',
      title: 'Set up',
      intro: `
On your own box. You need the three files from **Why keygens died**: \`rsalic64_vendor.py\`, \`rsalic64_crewkey.py\` and your signer. Blinksoft kept its key, so kestrel's genuine licence from that mission still works here.
`,
      items: [
        'I downloaded **guard64.exe** (link at the top of this page) into my work folder',
        'I ran it with the name `kestrel` and the genuine licence (`KESTREL` in `rsalic64_vendor.py`, printed with `%0256X`): it prints `Licence accepted.`',
        'I have a crew licence for `kestrel` ready, from my signer',
      ],
    },
    {
      kind: 'read',
      title: 'Your breakpoint is a patch',
      tldr: 'F2 writes CC into the code and the guards see it. A hardware breakpoint changes nothing in memory.',
      body: `
See it yourself first. Open \`guard64.exe\` in x64dbg and set the command line at the first stop, with the name \`kestrel\` and the **genuine** licence. If your x64dbg skips the system breakpoint, start it with \`init "C:\\ra\\guard64.exe", "kestrel <licence>"\` instead.

- \`bp 1400019E7\` (that is the \`call memcmp\` at the end of the check), then run until you stop there.
- Press F8 once and read EAX: the result of memcmp. It is **not zero**. A genuine licence, refused.

Nothing is wrong with the licence. Your \`CC\` byte sits at \`1400019E7\`, inside a region a guard checksums.

Now the same without touching memory. The CPU has four **debug registers**. Each can hold one address, and the CPU itself stops when that address is executed, read or written. Not one byte of the program changes. That is a **hardware breakpoint**:

${code(`
bph 1400019E7, x          ; stop when this address is executed
bph 14000F000, r, 1       ; stop when this byte is read or written
bphc 1400019E7            ; remove it
`)}

One catch, and it cost us a run: a hardware breakpoint set at the very first stop (the system breakpoint) did not fire in our tests. Set it **at the entry point**. So: restart, set the command line, run until you stop at the entry point (\`140001F80\`), then type the \`bph\`.

Do that with \`bph 1400019E7, x\`, run, press F8. EAX is 0. Accepted.

From here on, in this mission: **no F2 inside the program's own code.** Hardware breakpoints only. You get four at a time.
`,
    },
    {
      kind: 'quiz',
      title: 'Why it failed',
      question: 'Genuine licence, untouched exe, one F2 breakpoint on the `call memcmp`. Why does memcmp return “different”?',
      options: [
        'x64dbg breaks memcmp',
        'The breakpoint is a `CC` byte in guarded code. A guard’s checksum came out different, and the difference was mixed into the numbers that memcmp compares',
        'The licence is tied to the debugger',
        'The program detects x64dbg by its window name',
      ],
      answer: 1,
      explain: 'The guard never looked for a debugger. It checksummed code, and the code had a changed byte. Same mechanism that catches a patch.',
    },
    {
      kind: 'read',
      title: 'Who reads the key?',
      tldr: 'A hardware read breakpoint on the first byte of N stops inside the guard that checksums it.',
      body: `
The key swap fails, so something looks at the key besides the RSA code. Let the CPU tell you who.

N is at \`14000F000\` now (128 bytes, as in **Why keygens died**: find it from the big-number code, or search for the bytes). At the entry point:

${code(`
bph 14000F000, r, 1
`)}

Run. You stop at \`140001047\`, long before any RSA maths. A read breakpoint stops **after** the instruction that read, so the reader is the line above. Scroll up to the start of the function, \`140001000\`:

${code(`
14000100A  xor  ecx, ecx
14000100C  call GetModuleHandleA        ; RAX = where the exe is loaded
140001012  mov  ecx, [140015000]        ; table: offset of the region
140001018  mov  edx, [140015004]        ; table: its length
140001026  add  rax, rcx                ; RAX = first byte of the region
140001029  mov  ecx, 6A09E667           ; the checksum starts here
140001040  rol  ecx, 5
140001043  movzx r9d, byte [rax]        ; <- the read you stopped after
140001047  xor  r9d, ecx
14000104A  add  r9d, 9E37
   ...                                  ; the same steps for bytes 1, 2, 3, then loop
1400010C5  xor  ecx, [140015008]        ; xor with the number it must be
1400010CB  mov  eax, ecx                ; return: 0 = untouched
`)}

Per byte: \`s = rol(s, 5) ^ byte\`, then \`s = s + 9E37\`. The compiler unrolled the loop to four bytes per round, which is why you see the same four instructions (\`rol\`, \`movzx\`, \`xor\`, \`add\`) four times.

At the end it xors the sum with a stored number and returns the result. Zero means clean. That is a guard, and \`140015000\` is its table.
`,
    },
    {
      kind: 'hex',
      title: 'Read the table',
      intro: 'Follow `140015000` in the dump. Each row is three dwords: offset of the region (from the image base `140000000`), length, the number the checksum must give. Answers in hex.',
      win: 'Four rows. Four guards. You have met one.',
      rounds: [
        { ask: 'Row 1: how long is the region? (the dword at `140015004`)', answer: '80', hint: '`log "{x:dword:[140015004]}"`. 80 hex is 128: the size of N.' },
        { ask: 'Row 1: which number must the checksum of N give? (`140015008`)', answer: 'D09AD39A', hint: '`log "{x:dword:[140015008]}"`.' },
        { ask: 'Row 2 starts at `14001500C`. At which address does its region start? (image base + offset)', answer: '1400012A0', hint: 'The dword is `12A0`. Add `140000000`.' },
        { ask: 'Row 2: how long is that region?', answer: '768', hint: 'The dword at `140015010`.' },
      ],
    },
    {
      kind: 'read',
      title: 'Where the answer goes',
      tldr: 'The guard’s result is xored into the licence number. There is no jump to flip. Make the guard return 0.',
      body: `
The guard is called from one place, inside the check:

${code(`
14000190A  call 140001000
14000190F  xor  [rbp+A0], eax           ; into the licence, before the RSA maths
`)}

The result is xored into the lowest part of the licence number you typed. Clean program: xor with 0, nothing happens. Swapped key: xor with garbage, and RSA turns one wrong bit into 128 wrong bytes.

There is no decision here to patch. But you can make the guard say “clean”. Three bytes at its first instruction:

${code(`
140001000  31 C0   xor eax, eax
140001002  C3      ret
`)}

Do the key swap from **Why keygens died**, write \`31 C0 C3\` at \`140001000\` (file offset \`400\`), and try your crew licence.
`,
    },
    {
      kind: 'quiz',
      title: 'Still refused',
      question: 'Key swapped, the guard at `140001000` returns 0. Your crew licence is still refused. What is the best next move?',
      options: [
        'Give up on the swap and patch the memcmp',
        'Put a hardware read breakpoint on a byte you just patched, `140001000`, and see who reads it',
        'Put F2 breakpoints on every function',
        'Swap the key back',
      ],
      answer: 1,
      explain: 'You changed three bytes of code. If something notices, something reads those bytes. Code is executed all the time, but only a guard **reads** it. And patching the memcmp would not help: the memcmp sits in guarded code too.',
    },
    {
      kind: 'hex',
      title: 'Follow the web',
      intro: 'Same move, three more times. Each time: restart, entry point, one `bph …, r, 1`, run, note where you stop, scroll up to the function start. A read breakpoint does not fire when the byte is executed, only when it is read as data. Answers in hex.',
      win: 'Four guards, and the last one closes the circle: it watches the guard that watches the guard that watches it.',
      rounds: [
        { ask: '`bph 140001000, r, 1` (the guard you stubbed). Where do you stop?', answer: '140001207', hint: 'RIP after the run. You are in a second guard, the function at `1400011C0`.' },
        { ask: 'That guard starts at `1400011C0`. Who reads **it**? `bph 1400011C0, r, 1`. Where do you stop?', answer: '1400012E7', hint: 'A third guard: the function at `1400012A0`.' },
        { ask: 'And `bph 1400012A0, r, 1`?', answer: '140001127', hint: 'The fourth guard, the function at `1400010E0`. This one runs first of all, from main, before the check is even called.' },
        { ask: 'The fourth guard is called from main and its result is kept in a register. At which address is that call?', answer: '140001A2D', hint: 'Look at the top of main, at `140001A10`. The line after the call is `140001A32 mov edi, eax`.' },
      ],
    },
    {
      kind: 'table',
      title: 'Who watches what',
      label: 'guard',
      intro: 'Match each guard to its region. Use the table at `140015000`: rows are in the order the guards sit in memory. Row 2 starts at `1400012A0` and is `768` long, so it ends at `140001A08`, the end of the check.',
      rows: GUARD_WEB.map(([fn, what]) => ({ label: fn, answer: what })),
      options: GUARD_WEB.map((g) => g[1]).sort(),
      hints: [
        'Row 3 is offset `1000`, length `1C0`: from `140001000` to `1400011C0`. Two functions fit in there.',
        'Row 4 is offset `11C0`, length `E0`: exactly one function.',
        'Row 2 is the big one: it starts at the fourth function and runs to the end of the check, over the two big-number functions.',
      ],
      win: 'Read it as arrows. Key ← 140001000 ← 1400011C0 ← 1400012A0 ← 1400010E0 ← 1400011C0. Every guard is inside another guard’s region.',
    },
    {
      kind: 'quiz',
      title: 'How many must die',
      question: 'You have to change the key, which guard `140001000` watches. How many of the four guards can you leave alive and untouched?',
      options: [
        'Three: only the one that watches the key matters',
        'Two: the ones that do not touch the key or its guard',
        'None, if you go by stubbing: each stub is a change inside another guard’s region, all the way round',
        'One: the last in the chain',
      ],
      answer: 2,
      explain: 'Stub the first and the third guard fires. Stub that and the fourth fires. Stub that and the second fires, because the fourth guard’s code is in its region. We ran all sixteen combinations on the real exe. Only all four works.',
    },
    {
      kind: 'read',
      title: 'Take it down',
      tldr: 'Swap the key and stub every guard in one go. Or leave the guards alive and give them new numbers.',
      body: `
**Way one: kill them all.** Once every guard returns 0, nobody is left to notice that the guards were patched. A starter:

${code(starter)}

Fill in the list and run it. Your crew licence must be accepted, and kestrel's genuine one refused.

**Way two: lie to them.** Look at where the expected numbers live: \`140015000\`, in the data section. No guard covers the table. So you can leave every guard running and write the numbers they will compute for the patched program. If you only swap the key, only row 1 changes.

You have the algorithm from the listing: start \`6A09E667\`, per byte \`s = rol(s, 5) ^ byte\`, \`s = s + 9E37\`, all in 32 bits. Run that over the 128 bytes of the crew N as they sit in the file (lowest byte first). It must give \`CA3907A7\`. Write that at \`140015008\` (file offset \`12408\`, as \`A7 07 39 CA\`), swap the key, and the program is clean by its own standards.

Way two is the quieter crack: the guards still run, and they still catch anybody else's patch. It only works because Blinksoft left the table unguarded. Do not count on that twice.
`,
    },
    {
      kind: 'upload',
      title: 'Hand it in',
      intro: 'Drop your cracked `guard64.exe` here. patchwork works out what every guard returns in your file, the way the guard would, and checks the key.',
      accept: '.exe',
      check: checkGuardPatch,
      hints: [
        'The checker tells you which guard still fires. Stub it with `31 C0 C3` at its first byte, or fix its number in the table.',
        'File offsets: a guard at `1400010E0` is at file offset `10E0 - 1000 + 400 = 4E0`.',
        'Either way works, and so does a mix. What counts: the crew key is in, and every guard result that reaches the check is 0.',
      ],
      win: 'Every guard reports clean and the key is ours. patchwork ran it on a clean box with three crew licences. All accepted.',
    },
    {
      kind: 'read',
      title: 'What you can do now',
      tldr: 'Debug without touching memory, find guards by who reads the code, and take a web down whole.',
      body: `
The moves, for any target that checks itself:

- **A program that fails only under the debugger is checking its code.** Switch to hardware breakpoints before you change anything else.
- **Find guards from the data side.** Code that is read as data is being checksummed. A read breakpoint on a byte you want to change gives you the guard in one run.
- **Find where the result goes.** A compare you can flip. A value mixed into the maths you cannot, so you fix the guard or its expected number.
- **Assume a web.** Whatever you patch, ask who reads it.

What the big ones add:

- **Numbers.** Protectors generate hundreds of guards with different loops, not four with the same shape. Nobody finds those by hand. You trace every instruction that reads from the code section and collect them.
- **No table.** Expected values are spread through the code as constants, inside guarded regions. Then way two becomes a puzzle: fixing a constant changes the checksum of the code it sits in.
- **Checksums as keys.** The sum is used to decrypt the next piece of code. A wrong sum does not fail a check, it produces garbage instructions.
- **Four debug registers.** Guards can read those too, and a web bigger than four needs other tools: page-protection breakpoints, or an emulator that logs every read.

There is also a way to beat all checksum guards at once without finding a single one: show the guards the original bytes while the CPU executes patched ones. Wurster, van Oorschot and Somayaji published it in 2005 (“A Generic Attack on Checksumming-Based Software Tamper Resistance”). It needs kernel-level control over memory, and it is why serious protections stopped trusting checksums alone.
`,
    },
  ],
}
