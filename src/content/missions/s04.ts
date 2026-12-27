// Act 2: imports. Proven on the real target in the lab VM by targets/solutions/test_unpack.py: the header has no
// import directory, the stub fills 52 of 60 slots, Dump alone does not start, Dump + Fix Dump with the right range does.
// Scylla was driven through its library (the same search, dump and fix code as its window); its window was not clicked by us.
// The two IAT Autosearch answers (Yes 140011CF8 / 1D0, No 140011B08 / 3C0) are from the Scylla window in x64dbg build May 27 2026.
import { checkImportDump } from '@/lib/checks'
import type { Mission } from '../types'

export const s04: Mission = {
  id: 's04',
  title: 'Rebuild the imports',
  target: 'ImportMe 64',
  binary: 'importme64.exe',
  minutes: 40,
  xp: 350,
  skills: ['import table', 'IAT', 'PEB walk', 'Scylla', 'TLS callbacks'],
  brief: 'This protector took the import table out of the file and loads every API itself. Your dump is a dead file until you build a new table.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'No imports',
      lines: [
        { who: 'patchwork', text: 'second wrapper. bigger stub, written in C this time. open `importme64.exe` in Detect It Easy and look at the imports.' },
        { who: 'patchwork', text: 'there are none. zero DLLs. and it still opens a window.' },
        { who: 'mov_eax', text: 'a program cannot draw a window without user32. so something loads user32 at runtime, and that something is the stub. dump it like last time and you get a file that dies on the first API call. today you fix that.' },
      ],
    },
    {
      kind: 'read',
      title: 'Imports in three minutes',
      tldr: 'The file lists the APIs it needs. Windows writes their addresses into a table of 8-byte slots, the IAT. Code calls through the slots.',
      body: `
A program does not contain \`CreateWindowExA\`. That code lives in \`user32.dll\`, at an address that changes on every boot. So the file carries a shopping list, the **import directory** (data directory 1 in the PE header): “from USER32.dll I need CreateWindowExA, DefWindowProcA…”.

When Windows loads the program it looks every name up and writes the real address into a table of 8-byte slots: the **IAT**, import address table (data directory 12). The code never calls an API by address. It calls through its slot:

- \`call qword [140011D10]\`: call whatever address is in the slot at \`140011D10\`

That is why x64dbg could print \`USER32.LoadCursorA\` next to calls in every mission so far: it read the import directory.

Within one DLL the slots come in a row, and a slot holding zero ends that DLL’s row. Keep that for later.

Now the attack on **you**: a protector deletes the import directory from the file and fills the slots itself at start-up. The running program does not notice. A dump of it has slots full of addresses from this boot of this machine, and no list of names. Start the dump and Windows fills in nothing, and the leftover addresses point to wherever the DLLs were when you dumped. After a reboot that is nowhere.
`,
    },
    {
      kind: 'read',
      title: 'Look at the file',
      tldr: 'The program starts in a stub, and the file has no import list at all. Something fetches the API addresses at start-up.',
      body: `
Open \`importme64.exe\` in PE-bear and check two things.

1. **Where it starts.** The last section is \`.lena\`, at \`140018000\`. The entry point is \`140018000\` too. So the program starts in a stub again, like last mission.
2. **The import list.** Look at the data directories. **Import Directory** and **IAT** both have address 0 and size 0. In a damaged file the address would point at garbage. Here there is no address at all: the protector took the list out of the file.

Now run it. A window opens: “Unpacked and running at … Now dump me!”.

Opening that window takes 52 API calls, and the file lists none of them. So some code has to fetch those 52 addresses after the program starts. The only code that runs before the program itself is the stub.
`,
    },
    {
      kind: 'read',
      title: 'How the stub shops',
      tldr: 'No imports means no `GetProcAddress` either. The stub finds kernel32 through the PEB, reads its export table by hand, then loads everything else.',
      body: `
A stub with no import table has a chicken-and-egg problem: to look up an API you call \`GetProcAddress\`, and \`GetProcAddress\` is an API. The way out is the same one shellcode and malware use, so read this part twice.

- \`140018015\` \`mov r11, gs:[60]\`: the **PEB**, the process’s own info block. You met it in **Debugger detected**.
- \`14001801E\` \`mov rdx, [r11+18]\`: \`PEB.Ldr\`, the list of loaded modules
- then a loop that walks the list until it finds the entry named \`KERNEL32.DLL\`. Every 64-bit process has kernel32 loaded before its first instruction runs.
- then it reads kernel32’s **export table** by hand and picks out three functions: \`LoadLibraryA\`, \`GetProcAddress\`, \`VirtualAlloc\`

Now it can shop like the Windows loader:

- \`140018490\`: the decryption loop for \`.text\` (a rolling XOR, like last mission)
- \`14001850F\` \`call [rbp]\`: \`LoadLibraryA("USER32.dll")\`
- \`140018555\` \`call r15\`: \`GetProcAddress(dll, "CreateWindowExA")\`
- \`140018570\` \`mov [r14+rdx], rax\`: **write the address into its IAT slot**
- \`1400185DD\` \`call rax\`: run the program’s TLS callbacks (last step of this mission)
- \`140018622\` \`jmp rcx\`: hand over

The names are still in the file, inside the stub’s own data. At \`14001850F\`, follow \`rdi\` in the dump and you can read the list.
`,
    },
    {
      kind: 'quiz',
      title: 'Chicken and egg',
      question: 'The stub has no imports. How does it get the address of `GetProcAddress`?',
      options: [
        'Windows always loads `GetProcAddress` at the same fixed address.',
        'It walks the module list in the PEB to kernel32 and reads kernel32’s export table itself.',
        'It calls `LoadLibraryA("kernel32.dll")` first.',
      ],
      answer: 1,
      explain: '`LoadLibraryA` is an API too, so the third answer has the same problem. And DLL addresses are randomised at boot (ASLR), so nothing is fixed. The PEB is reachable with one instruction, `gs:[60]`, and from there it is only reading memory.',
    },
    {
      kind: 'read',
      title: 'To the OEP',
      tldr: 'Same trick, eight pushes this time. Stop at 140018617, step to `jmp rcx`, land on 140001240.',
      body: `
This stub is compiled C, so it saves the eight registers a C function has to preserve:

- \`140018000\` \`push rbp\`
- \`140018001\` \`push r15\`
- \`140018003\` \`push r14\`
- \`140018005\` \`push r13\`
- \`140018007\` \`push r12\`
- \`140018009\` \`push rsi\`
- \`14001800A\` \`push rdi\`
- \`14001800B\` \`push rbx\`
- \`14001800C\` \`sub rsp, 38\`

1. \`F8\` eight times, until you stand on \`14001800C\`.
2. \`RSP\` → **Follow in Dump** → hardware breakpoint, **Access**, **Qword**, on the first 8 bytes.
3. \`F9\`. You stop at \`140018617\`, right after \`pop rbx\`.
4. \`F8\` down to \`140018622\` \`jmp rcx\`, and once more: OEP \`140001240\`. The start-up code you know: \`push rbp\`, \`mov rbp, rsp\`, \`mov rax, [...]\`, \`mov dword [rax], 1\`.

The stub has filled the table of API addresses by now. It is somewhere in memory, and next you find it.
`,
    },
    {
      kind: 'read',
      title: 'Find the table',
      tldr: 'Follow one API call to its slot. In Address view, scroll up and down until the DLL labels stop. What lies between is the table.',
      body: `
Scylla needs two numbers: where the IAT starts and how long it is. Its search gets both wrong on this target, so you find them by hand. No numbers from us this time.

1. **Find one slot.** Just above the OEP, at \`140001234\`, there is a \`jmp qword ptr [...]\`. The program jumps through a slot there. Right-click it → **Follow in Dump**, and pick the address in the brackets. You are now somewhere inside the table.
2. **Show slots, not bytes.** Right-click the dump → **Address**. Every row is now one 8-byte value, and x64dbg puts a label next to it when the value points into a DLL.
3. **Scroll up to the start.** The table starts at the first row with a label. The rows above it hold small numbers that are not addresses.
4. **Scroll down to the end.** The rows of one DLL sit together, and one zero row ends each DLL. So a single zero row is not the end of the table. The end is the zero row under the last label. Below it the ASCII column turns into readable text.
5. **Subtract.** The size is the first address after that last zero row, minus the start. The command bar does hex for you: type \`end-start\` with your two addresses and press Enter. The answer shows up at the bottom left.

How to tell an address in a DLL from anything else: system DLLs sit high, at \`00007FF…\`. The program’s own addresses start with \`14000\`. Everything else is data.
`,
    },
    {
      kind: 'hex',
      title: 'Count the table',
      intro: 'The answers are in your dump, in **Address** view. All numbers hex unless it says decimal.',
      rounds: [
        { ask: 'Where does the table start?', answer: '140011CF0', hint: 'The first row with a DLL label. The three rows above it hold small numbers or zero.' },
        { ask: 'The first address after the table?', answer: '140011ED0', hint: 'Find the last row with a label and the zero row under it. The answer is the row after that zero, where the ASCII column turns into text.' },
        { ask: 'How long is the table, in bytes?', answer: '1E0', hint: 'Type `140011ED0-140011CF0` in the command bar.' },
        { ask: 'How many 8-byte slots is that? (decimal)', answer: '60', hint: '1E0 is 480. 480 / 8.' },
        { ask: '52 slots have a label. How many zero rows are in the table? (decimal)', answer: '8', hint: '60 − 52. One zero row ends each DLL, so the file imported from 8 DLLs.' },
        { ask: 'The jump at `140001234` goes through the second slot. Its address?', answer: '140011CF8', hint: 'Slots are 8 bytes. Start + 8.' },
      ],
      win: 'Eight rows: user32, kernel32 and six of the `api-ms-win-crt-…` runtime DLLs. Open the file in PE-bear at RVA `11CF0`: on disk the same `1E0` bytes are all zero, because the stub had not run yet. Remember 140011CF8, you will set a breakpoint on it next mission.',
    },
    {
      kind: 'read',
      title: 'A new table',
      tldr: 'Scylla at the OEP: IAT `140011CF0`, size `1E0`, Get Imports, Dump, Fix Dump. Fix Dump writes a new import directory into the file.',
      body: `
Stand at \`140001240\` and press **Ctrl+I** to open Scylla.

1. **OEP** \`0000000140001240\`.
2. **IAT Autosearch**. Scylla asks if you want the result of the advanced search. Answer either way, then type over what it filled in: VA \`140011CF0\`, Size \`1E0\`.
3. **Get Imports**. 52 functions, nothing invalid.
4. **Dump** → \`importme64_dump.exe\`.
5. **Fix Dump** → pick it → \`importme64_dump_SCY.exe\`.

Why type the range yourself? Because both answers of the search are wrong on this target:

- **Yes** (advanced) gives \`140011CF8\` / \`1D0\`. That starts one slot late. Look at \`140011CF0\` in the dump: it holds \`CreateWindowExA\`, and the range leaves it out.
- **No** (normal) gives \`140011B08\` / \`3C0\`. That is twice the real size and starts too early. With that range Fix Dump wrote 104 entries, half of them under a DLL called \`?\`, and the file did not start.

What you just did, in plain words: Scylla read each slot, asked “which DLL owns this address and what is the function called”, and wrote a brand-new import directory into a new section, \`.SCY\`. Data directory 1 points there now, and the first-thunk fields point at the old slots at \`140011CF0\`. Windows can fill the table again on any machine.

The DLL names will surprise you. The original program imported from user32, kernel32 and six DLLs called \`api-ms-win-crt-…\`. Our rebuilt file has three: **user32.dll, kernel32.dll, ucrtbase.dll**. Scylla names the DLL where the code really **is**. The \`api-ms-win-crt-…\` names are aliases (API sets) that Windows sends to the C runtime, \`ucrtbase.dll\`. The file runs all the same.

We started both files. \`importme64_dump.exe\`, without Fix Dump: no window. \`importme64_dump_SCY.exe\`: runs.
`,
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Upload `importme64_dump_SCY.exe`: entry point at the OEP, plain code, and an import table that names all 52 functions.',
      accept: '.exe',
      check: checkImportDump,
      hints: [
        'OEP `140001240`. In Scylla: VA `140011CF0`, Size `1E0`.',
        'Dump alone is not enough here. Fix Dump on the dumped file writes the import table.',
        'A DLL called `?` means the range in Scylla was wider than the real table. Do not press Fix Dump while Get Imports shows invalid entries.',
      ],
      win: 'A file with no stub in its way and its own import table. Ghidra will name every API call in it.',
    },
    {
      kind: 'read',
      title: 'What ran before the entry point',
      tldr: 'TLS callbacks run before the entry point. The protector hid one so Windows would not run it on encrypted code. Your dump still has it hidden.',
      body: `
One more thing the stub did: \`1400185DD\` \`call rax\`, twice. Those are the program’s **TLS callbacks**: small functions listed in the PE header (data directory 9) that Windows runs **before** the entry point. This program has two, at \`140001690\` and \`140001710\`.

They live in \`.text\`. Windows would run them while \`.text\` is still encrypted, and the process would die before the stub got one instruction in. So the protector edited the list. In the file, at \`140011A20\`:

- \`0000000000000000\`
- \`0000000140001710\`

The list ends at the first zero, so for Windows it is empty. The stub calls both callbacks itself once the code is decrypted.

Your dump has the same list, starting with zero. So in the unpacked file nobody runs the callbacks at all: Windows sees an empty list, and the stub is gone. This program does not mind. Another one might keep its licence setup in a callback, and then the dump behaves differently from the original for a reason you will not find at the OEP. The repair is to write \`140001690\` back into the first slot.

TLS callbacks are also a classic hiding place for anti-debug code, because a debugger that breaks “at the entry point” has already let them run. x64dbg: **Options** → **Preferences** → **Events** → **TLS Callbacks**. Mission **Before main** is about exactly that.
`,
    },
    {
      kind: 'chat',
      title: 'Two down',
      lines: [
        { who: 'patchwork', text: 'copied your file to the other box and it runs there too. so the table is real. released.' },
        { who: 'mov_eax', text: 'that worked because every slot held a real API address and Scylla could name it. the next protector puts its own code in half the slots. then Scylla has nothing to name.' },
      ],
    },
  ],
}
