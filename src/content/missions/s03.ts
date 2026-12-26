// Act 2: the first unpack. Everything here was run on the real target in the lab VM by targets/solutions/test_unpack.py:
// the breakpoint on the saved registers, the dump, both IAT ranges, and the static unpack. Scylla's dump and fix were
// driven through its library (the same code as its window). In its window (x64dbg build of May 27 2026, Ctrl+I) we clicked
// IAT Autosearch (both answers) and Get Imports for all three ranges. OllyDumpEx 1.84 and the IDA Free 9.4 route in the
// reveals of "Dump it" were clicked through by hand in the lab VM; the OllyDumpEx file starts and passes checkUnpackDump.
import { checkUnpackDump } from '@/lib/checks'
import type { Mission } from '../types'

export const s03: Mission = {
  id: 's03',
  title: 'Find the OEP',
  target: 'UnpackMe 64',
  binary: 'unpackme64.exe',
  minutes: 35,
  xp: 350,
  skills: ['packers', 'OEP', 'hardware breakpoints', 'dumping', 'Scylla'],
  brief: 'A packed program: the code in the file is noise. Let it unpack itself, stop at the original entry point, and write memory back to disk.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Noise',
      lines: [
        { who: 'kestrel', text: 'next four are a chain. Blinksoft started wrapping their builds, so before you touch one of those you learn to take a wrapper off.' },
        { who: 'patchwork', text: 'i wrote you a packer. small one. `unpackme64.exe` is what comes out of it. open it in a disassembler and tell me what the check looks like.' },
        { who: 'mov_eax', text: 'it will not look like anything. the code in the file is encrypted. the program still runs, so at some point the real code is in memory. you take it from there.' },
      ],
    },
    {
      kind: 'read',
      title: 'Packer, stub, OEP',
      tldr: 'A packer encrypts the program and bolts a small stub on. The stub restores the code in memory, then jumps to the program’s real start: the OEP.',
      body: `
A **packer** takes a finished program, compresses or encrypts its code, and adds a small piece of its own: the **stub**. The file’s entry point now points at the stub. At start the stub puts the original code back **in memory** and jumps to where the program would have started without the packer. That address is the **OEP**, the original entry point.

A **protector** is the same idea with a different goal: size does not matter to it, stopping you does.

In the file you cannot read the code and you cannot patch it. And every packer ever written has the same weak spot: the processor only runs plain code. So the moment the stub jumps to the OEP, the whole program sits decrypted in memory. Three jobs:

1. **Find the OEP.**
2. **Dump** memory to a file.
3. **Fix** the file so Windows will load it.

Now look at \`unpackme64.exe\` before running anything (PE-bear, or Detect It Easy):

- Sections: the usual \`.text\`, \`.rdata\`, \`.data\` and so on, plus one extra at the end, \`.lena\`. Packers add sections. UPX calls its own \`UPX0\` and \`UPX1\`.
- Entry point: \`140018000\`. That is inside \`.lena\`, not inside \`.text\`.
- Characteristics of \`.text\`: \`E0000020\`. Code that is also **writable**. A normal build has \`60000020\`. The stub needs to write there.
- In x64dbg, go to \`140001000\`: the bytes \`19 20 20 DD\` and on. The disassembler turns them into instructions because it turns anything into instructions. It is noise.

Run it: a window, “I run fine. Now find my OEP and dump me!”.
`,
    },
    {
      kind: 'read',
      title: 'The whole stub',
      tldr: 'Save registers, XOR 5F0 bytes with a key that changes every byte, restore registers, jump.',
      body: `
Load it in x64dbg and run to the entry point (\`F9\` until you stand at \`140018000\`). This packer’s stub is 38 bytes, so you can read all of it:

- \`140018000\` \`pushfq\`: save the flags
- \`140018001\` \`push rax\`
- \`140018002\` \`push rcx\`
- \`140018003\` \`push rsi\`: and the three registers it is going to use
- \`140018004\` \`lea rsi, [140001000]\`: where the encrypted code starts
- \`14001800B\` \`mov ecx, 5F0\`: how many bytes
- \`140018010\` \`mov al, 4C\`: the key
- \`140018012\` \`xor byte [rsi], al\`: decrypt one byte
- \`140018014\` \`add al, 15\`: the key changes for the next byte
- \`140018016\` \`inc rsi\`
- \`140018019\` \`dec ecx\`
- \`14001801B\` \`jne 140018012\`: loop
- \`14001801D\` \`pop rsi\`
- \`14001801E\` \`pop rcx\`
- \`14001801F\` \`pop rax\`
- \`140018020\` \`popfq\`: everything back as Windows handed it over
- \`140018021\` \`jmp 1400011A0\`: the OEP

Two things to take from it for every packer you will ever meet.

**It saves and restores.** The program was built to start with the registers Windows gives a new process. A stub that leaves them changed breaks the program, so stubs push first and pop last.

**The last jump goes far.** From the last section of the file back into the first. Inside a function, jumps are short. A jump across the whole image at the end of a stub is the hand-over.
`,
    },
    {
      kind: 'hex',
      title: 'Be the stub',
      intro: 'All numbers hex. The key starts at 4C and gets 15 added after every byte. The first three bytes at `140001000` in the file are `19 20 20`.',
      rounds: [
        { ask: 'The first byte, decrypted: 19 XOR 4C?', answer: '55', hint: '0001 1001 XOR 0100 1100. 55 is `push rbp`: a function starts here.' },
        { ask: 'The key for the second byte?', answer: '61', hint: '4C + 15.' },
        { ask: 'The second byte, decrypted: 20 XOR 61?', answer: '41', hint: '0010 0000 XOR 0110 0001.' },
        { ask: 'The stub decrypts from 140001000 for 5F0 bytes. The first address it does NOT touch?', answer: '1400015F0', hint: '140001000 + 5F0.' },
      ],
      win: 'The OEP at 1400011A0 is inside that range. The rest of `.text` is the C runtime, and this packer left it alone.',
    },
    {
      kind: 'read',
      title: 'The RSP trick',
      tldr: 'Put a hardware breakpoint on the registers the stub saved. It fires when the stub restores them, one step before the jump to the OEP.',
      body: `
Here you can see the \`jmp\`. In a real packer the stub is thousands of instructions with loops inside loops, and you want a way that does not need reading it.

The stub saved registers on the stack at the start. It has to read them back at the very end. So watch that spot on the stack:

1. At \`140018000\`, press \`F8\` four times. You stand at \`140018004\`, after \`push rsi\`. The saved values are on the stack and \`RSP\` points at the last one.
2. Right-click \`RSP\` in the registers → **Follow in Dump**.
3. In the dump, select the first bytes, right-click → **Breakpoint** → **Hardware, Access** → **Qword**.
4. \`F9\`. x64dbg stops at \`14001801E\`: the instruction after \`pop rsi\`. A hardware breakpoint reports after the instruction that touched the memory has run, so you always land one instruction late.
5. \`F8\` to the \`jmp 1400011A0\` and once more. You are at the OEP. Delete the hardware breakpoint (Breakpoints tab).

In 32-bit packers the stub starts with one instruction, \`PUSHAD\`, that saves all registers, and ends with \`POPAD\`. People watched ESP, and the method is still called the **ESP trick**. 64-bit code has no \`PUSHAD\`, so stubs push registers one by one, and the trick works the same with RSP.

A hardware breakpoint and not a normal one, for two reasons: a normal breakpoint is an \`int3\` byte written into **code**, and this is data on the stack. And a stub that checksums or decrypts its own code would trip over an \`int3\`. Hardware breakpoints live in the processor’s debug registers and change no byte.

How do you know you are at an OEP and not in another layer? It looks like a compiler wrote it. This one is the Clang/MinGW start-up:

- \`1400011A0\` \`push rbp\`
- \`1400011A1\` \`mov rbp, rsp\`
- \`1400011A4\` \`mov rax, [...]\`
- \`1400011AB\` \`mov dword [rax], 1\`
- \`1400011B1\` \`pop rbp\`
- \`1400011B2\` \`jmp 1400011C0\`

A Visual C++ program starts with \`sub rsp, 28\`, a \`call\`, \`add rsp, 28\`, and a \`jmp\`. Learn a few of these by sight. In mission **Stolen bytes** you will need them.
`,
    },
    {
      kind: 'quiz',
      title: 'Why there',
      question: 'You put the hardware breakpoint on the stack slot after the last push. Why does it fire near the end of the stub and not somewhere in the middle?',
      options: [
        'Because hardware breakpoints only work on the last instructions of a section.',
        'Because the stub does not touch its saved registers again until it restores them, right before handing over.',
        'Because x64dbg skips loops when a hardware breakpoint is set.',
      ],
      answer: 1,
      explain: 'Between the pushes and the pops the stub works with registers and with the code it decrypts. The saved values just sit there. The first access is the pop. A stub that knows this trick can read its own stack on purpose in the middle to fool you, and then you get early stops and press F9 again.',
    },
    {
      kind: 'read',
      title: 'Dump it',
      tldr: 'Scylla: OEP, IAT range, Get Imports, Dump, Fix Dump. Check the IAT range it found before you trust it.',
      body: `
Stand at the OEP, \`1400011A0\`, and press **Ctrl+I**. That opens **Scylla**. It is built into x64dbg, so do not look for it in the **Plugins** menu: the only thing there with that name is ScyllaHide, and that one hides your debugger, it does not dump.

1. **OEP**: must say \`00000001400011A0\`. Scylla writes this into the dumped file as its entry point.
2. **IAT Autosearch**. Scylla looks for the table of API addresses (the IAT, next mission is all about it) and fills in **VA** and **Size**.
3. **Get Imports**. The tree lists every DLL and function it recognised.
4. **Dump** → save as \`unpackme64_dump.exe\`. That is memory written back to a file.
5. **Fix Dump** → pick \`unpackme64_dump.exe\`. Scylla adds a section \`.SCY\` with a fresh import table and saves \`unpackme64_dump_SCY.exe\`.

Step 2 is where it goes wrong on this target. Scylla searches twice, gets two answers and asks you: **“Result of advanced and normal search is different. Do you want to use the IAT Search Advanced result?”** Both are wrong. The real table is **VA 140011CC0, size 1C0**.

- **No** (normal search): **VA 140011AF8, size 380**. It started too early and swallowed the list of name pointers that sits right before the table. Fix Dump with that range wrote a file whose import table names a DLL called \`?\`, and Windows refused to start it.
- **Yes** (advanced search): **VA 140011CC8, size 1B0**. It started one slot too late. Get Imports shows 47 functions, nothing invalid, and looks fine. The first function of user32 is missing.

So after **Get Imports**, look at the tree. If there are entries marked invalid, or a module shown as \`?\`, the range is wrong. A tree with nothing invalid can still be one short, so check the numbers too. Type \`140011CC0\` into **VA** and \`1C0\` into **Size**, press **Get Imports** again: three DLLs (user32 with 8, kernel32 with 12, ucrtbase with 28), 48 functions, nothing invalid. Then Dump and Fix Dump.

Where do the right numbers come from? This packer did not hide them: the PE header’s data directory number 12, “IAT”, says \`11CC0\` and \`1C0\`. When a protector wipes those entries from the header (the next mission), you find the table by following any \`call [...]\` at the OEP into the dump.

With this packer the plain **Dump** already runs, because the imports in the file were never damaged. Upload either file.

**Same job, other tools.** Open the one you want:

- OllyDumpEx, a plugin many x64dbg installs carry: {?**Plugins** → **OllyDumpEx** → **Dump process**. The **Entry Point** box says \`00018000\`: press **Get RIP as OEP** and it changes to \`000011A0\`. Leave the rest as it is, press **Dump**, save, **Finish**. The file is bigger than Scylla’s (102,400 bytes), it starts, and the uploader takes it. OllyDumpEx does not rebuild imports. It works here for the same reason the plain Scylla dump does.?}
- IDA: {?IDA has no dump button. What it can do is pull the unpacked bytes into the database, which is all you need for reading. Go to the stub’s last line, \`jmp loc_1400011A0\` at \`140018021\`, and press **F2**. **F9**, answer **Yes**, and you stop on the jump. **F7**: you are at \`1400011A0\`, and IDA still lists it as \`db 55h\`. Now **Debugger** → **Take memory snapshot** → **Loader segments** → **OK**, then **Ctrl+F2** to end the run. Go to \`1400011A0\` again: \`push rbp\`, \`mov rbp, rsp\`. No file comes out of this. For the upload use x64dbg, or the script in **Without running it**.?}
`,
    },
    {
      kind: 'checklist',
      title: 'Your turn',
      intro: 'On your machine, with x64dbg:',
      items: [
        'Run `unpackme64.exe` to its entry point `140018000` and step over the four pushes',
        'Hardware access breakpoint on the qword at `RSP`, then `F9`: you stop at `14001801E`',
        'Step to `1400011A0` and look at `140001000` again: real code now',
        'Scylla (`Ctrl+I`): OEP `1400011A0`, IAT `140011CC0` size `1C0`, Get Imports, Dump, Fix Dump',
        'Start the dumped file: the same window, and no stub runs',
      ],
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Upload your unpacked file (`unpackme64_dump.exe` or `unpackme64_dump_SCY.exe`). The entry point must be the OEP, the code must be plain, and the import table must be one Windows can load.',
      accept: '.exe',
      check: checkUnpackDump,
      hints: [
        'The OEP is the target of the stub’s last instruction: `jmp 1400011A0`.',
        'In Scylla the OEP box must say `1400011A0` when you press Dump. If it still says `140018000`, the dump starts with the stub, and the stub scrambles the good code.',
        'A DLL called `?` in your file means the IAT range was too wide. VA `140011CC0`, Size `1C0`, Get Imports, Dump, Fix Dump.',
      ],
      win: 'Open your dump in Ghidra or IDA: `.text` reads like any other program now. That is what unpacking buys you.',
    },
    {
      kind: 'read',
      title: 'Without running it',
      tldr: 'You read the stub, so you can do its job yourself. Ten lines of Python unpack this file on disk.',
      body: `
A debugger is one way. When the stub is simple and you understand it, there is a second one: do what the stub does, to the file, in a script. This is called a **static unpacker**, and for malware it is often the only way you want, because nothing gets executed.

\`\`\`python
import struct
f = bytearray(open('unpackme64.exe', 'rb').read())
start, size, key = 0x400, 0x5F0, 0x4C          # file offset of 140001000, mov ecx, mov al
for i in range(size):
    f[start + i] ^= key
    key = (key + 0x15) & 0xFF                  # add al, 15
pe = struct.unpack_from('<I', f, 0x3C)[0]
struct.pack_into('<I', f, pe + 0x28, 0x11A0)   # AddressOfEntryPoint = the OEP
open('unpackme64_static.exe', 'wb').write(f)
\`\`\`

\`0x400\` is the file offset of \`140001000\` (the sum from **Address arithmetic**: \`.text\` has RVA 1000 and raw offset 400). We ran this: the 5F0 bytes it writes are the same bytes Scylla dumped from memory, and the file starts and shows its window. The uploader takes this file too.

The stub is still in the file, in \`.lena\`. Nothing jumps to it any more. You can delete that section in PE-bear and set \`.text\` back to \`60000020\` if you want a clean file. Test after every change.
`,
    },
    {
      kind: 'chat',
      title: 'One down',
      lines: [
        { who: 'patchwork', text: 'runs here. no stub. released.' },
        { who: 'mov_eax', text: 'that packer was polite. it left the import table in the file. the next one takes it out, and then a dump is a dead file until you rebuild the table yourself.' },
      ],
    },
  ],
}
