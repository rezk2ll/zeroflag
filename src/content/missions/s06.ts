// Act 2: stolen bytes. Proven on the real target in the lab VM by targets/solutions/test_unpack.py: where `jmp rcx`
// goes, the eleven zero bytes, and four dumps that were each started: entry behind the gap (dead), entry in .lena (runs),
// bytes put back with the right distance (runs), bytes copied as they were (dead).
// Scylla was driven through its library; its window was not clicked by us.
import { checkStolenDump } from '@/lib/checks'
import type { Mission } from '../types'

export const s06: Mission = {
  id: 's06',
  title: 'Stolen bytes',
  target: 'StolenMe 64',
  binary: 'stolenme64.exe',
  minutes: 40,
  xp: 400,
  skills: ['stolen bytes', 'rebuilding an OEP', 'RIP-relative addressing', 'compiler start-up patterns'],
  brief: 'You find the OEP and there is a hole in it. The protector took the program’s first instructions and runs them somewhere else.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'A hole at the start',
      lines: [
        { who: 'patchwork', text: 'last switch: `stolenme64.exe`. imports are clean this time, no redirects. go to the OEP.' },
        { who: 'mov_eax', text: 'watch where `jmp rcx` takes you. it is not 140001240.' },
        { who: 'kestrel', text: 'a protector cannot stop you finding the OEP. it can make sure that what you find there is not the whole program.' },
      ],
    },
    {
      kind: 'read',
      title: 'Where the jump goes',
      tldr: '`jmp rcx` lands in `.lena` on three familiar instructions, then jumps to 14000124B. At 140001240 there are eleven zero bytes.',
      body: `
Same stub, same route: eight pushes, hardware access breakpoint on \`RSP\`, stop at \`140018617\`, step to \`140018622\` \`jmp rcx\`.

Look at \`rcx\` before you step: \`140019310\`. Not \`140001240\`. Not even in \`.text\`: that is the protector’s own section. Step:

- \`140019310\` \`push rbp\`
- \`140019311\` \`mov rbp, rsp\`
- \`140019314\` \`mov rax, [14000E080]\`
- \`14001931B\` \`jmp 14000124B\`

Three instructions you have seen at the top of every OEP in this act, then a jump into \`.text\`. Step over it and you are standing here:

- \`14000124B\` \`mov dword [rax], 1\`
- \`140001251\` \`pop rbp\`
- \`140001252\` \`jmp 140001260\`

Now scroll up a line or two to see what comes before, and the listing changes under you:

- \`140001240\` \`00 00\` \`add byte ptr [rax], al\`
- the same line four more times, down to \`140001248\`
- \`14000124A\` \`00 C7\` \`add bh, al\`

Your \`mov\` is gone, and nobody wrote an \`add\` there. When you scroll up, x64dbg starts decoding from an earlier address, and \`00 00\` happens to be a real instruction, so it reads the zeros two at a time. There are eleven of them. The odd one out at \`14000124A\` grabs the \`C7\` that opens the \`mov\`, and the listing is out of step from there. Ctrl+G, \`14000124B\` puts it back on the real instruction.

A column of \`add byte ptr [rax], al\` is what empty memory looks like through a disassembler. Read it as bytes, not as code: from \`140001240\` to \`14000124A\` there is nothing but \`00\`.

Eleven zero bytes where the program used to begin, and then the rest of the start-up code as if nothing happened. The first three instructions of the program were cut out, moved into the protector, and the hole was wiped. Those are **stolen bytes**.

The program runs fine: the instructions execute, only somewhere else. The damage is to your dump.
`,
    },
    {
      kind: 'quiz',
      title: 'Dump it anyway',
      question: 'You dump with the OEP set to `14000124B`, the first address in `.text` that actually runs. What does that file do?',
      options: [
        'It runs: the first instruction there is real code.',
        'It dies on its first instruction: `mov dword [rax], 1` writes through `rax`, and nothing has loaded `rax`.',
        'It runs, but without a window.',
      ],
      answer: 1,
      explain: 'The stolen `mov rax, [14000E080]` is what gives `rax` its value. Start behind it and `rax` holds whatever Windows left there. And the `pop rbp` two lines later has no `push rbp` before it, so the stack is off by eight as well. We built this dump and started it: no window.',
    },
    {
      kind: 'read',
      title: 'Dirty or clean',
      tldr: 'Entry point in `.lena` gives a dump that runs and depends on the protector for ever. Putting the bytes back gives you the original program.',
      body: `
You are holding two addresses from step 2, and each one is a possible entry point. \`140019310\` is what \`rcx\` held at \`jmp rcx\`: the place execution really went when the stub was done. \`140001240\` is where the zeros begin, straight after the row of \`int3\` that closes the function before it.

**The dirty way.** Set the OEP to \`140019310\` and dump. The entry point is the stolen copy, it runs its three instructions and jumps into \`.text\`. We built it and it starts. It also means the protector’s section has to stay in the file for good, your “unpacked” program starts inside protector code, and any tool that expects a compiler’s entry point in \`.text\` gets confused. With a real protector the stolen code is not three tidy instructions in one place, either.

**The clean way.** Put the instructions back where they came from and make \`140001240\` the entry point again. Then nothing in the file needs \`.lena\` any more, and the program starts with its own first instruction.

You have eleven empty bytes at \`140001240\`. Count what was taken:

- \`push rbp\`: \`55\`, one byte
- \`mov rbp, rsp\`: \`48 89 E5\`, three bytes
- \`mov rax, [14000E080]\`: \`48 8B 05\` and four more, seven bytes

Eleven, and the first byte that survived is at \`14000124B\`. \`14000124B\` − \`B\` = \`140001240\`: the hole starts exactly where the zeros start. It fits, which is no accident: the protector takes whole instructions until it has at least ten bytes.

So copy the eleven bytes from \`140019310\` to \`140001240\`? The first four, yes. The last seven will bite you.
`,
    },
    {
      kind: 'read',
      title: 'Mind the RIP',
      tldr: 'In 64-bit code `mov rax, [address]` stores a distance from the next instruction, not the address. Move the instruction and the distance is wrong.',
      body: `
Look at the bytes of the third instruction where it sits now, in \`.lena\`:

- \`140019314\`: \`48 8B 05 65 4D FF FF\`

\`48 8B 05\` is “mov rax, [rip + distance]”, and \`65 4D FF FF\` is the distance: \`FFFF4D65\`, a negative number, −B29B. The processor adds it to the address of the **next** instruction:

- \`14001931B\` − \`B29B\` = \`14000E080\`

That is **RIP-relative addressing**, and nearly every access to a global variable in 64-bit code uses it. x64dbg hides it from you by printing the finished address.

Now copy those seven bytes to \`140001244\`. The next instruction there is \`14000124B\`:

- \`14000124B\` − \`B29B\` = \`13FFF5FB0\`

That is below the start of the image. Nothing is mapped there, and the program dies reading it. We built this file too: it does not start.

The protector had to recalculate the distance when it moved the instruction out. You recalculate it moving it back:

- \`14000E080\` − \`14000124B\` = \`CE35\` → \`48 8B 05 35 CE 00 00\`

In 32-bit programs addresses were stored whole, and stolen bytes could be copied back as they were. In 64-bit, anything that touches memory or calls a function probably carries a distance. **Assemble** it at the new place (\`Space\` in x64dbg and type the instruction): the assembler does the sum.
`,
    },
    {
      kind: 'hex',
      title: 'Do the sums',
      intro: 'All numbers hex. A RIP-relative distance is counted from the address of the next instruction.',
      rounds: [
        { ask: 'The `mov rax, [...]` goes to `140001244` and is 7 bytes long. Address of the next instruction?', answer: '14000124B', hint: '140001244 + 7.' },
        { ask: 'Distance from there to `14000E080`?', answer: 'CE35', hint: '14000E080 − 14000124B.' },
        { ask: 'The seven bytes of the instruction at its new place?', answer: '48 8B 05 35 CE 00 00', hint: '48 8B 05, then the distance as four bytes, lowest first.' },
        { ask: 'The jump in `.lena` is `E9 2B 7F FE FF` at `14001931B`. Its distance is −180D5. Where does it go? (next instruction: 140019320)', answer: '14000124B', hint: '140019320 − 180D5.' },
      ],
      win: 'Same rule for the jump and for the data access: next instruction plus distance.',
    },
    {
      kind: 'read',
      title: 'Put them back',
      tldr: 'Assemble three instructions at 140001240, set Scylla’s OEP to 140001240, dump, fix.',
      body: `
Stand anywhere after the stub has finished (at \`140019310\` is fine).

1. Go to \`140001240\`. Press \`Space\` and assemble, one after the other, with **Keep size** off:
   \`push rbp\`
   \`mov rbp, rsp\`
   \`mov rax, [14000E080]\`
2. Check the bytes: \`55 48 89 E5 48 8B 05 35 CE 00 00\`, and the next line is still \`mov dword [rax], 1\` at \`14000124B\`. If that line changed, you wrote too many bytes. If the assembler chose other bytes for the \`mov rax\`, select the eleven bytes and type them in with **Binary** → **Edit** (\`Ctrl+E\`).
3. Scylla: type \`140001240\` into **OEP**. (Scylla offers the current RIP. The OEP box is what goes into the file, and you can type any address there.) VA \`140011CF0\`, Size \`1E0\`, **Get Imports**, **Dump**, **Fix Dump**.

The dump starts at \`140001240\`, runs the three instructions in place, and never goes near \`.lena\`. We built it this way and it runs.
`,
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Upload your unpacked `stolenme64_dump_SCY.exe`: entry point `140001240`, the three instructions back in place with the right distance, and the import table rebuilt.',
      accept: '.exe',
      check: checkStolenDump,
      hints: [
        'Eleven bytes at `140001240`: `55 48 89 E5 48 8B 05 35 CE 00 00`.',
        'Do not copy the bytes of the `mov rax` from `.lena`. Assemble the instruction at `140001244` so the distance gets recalculated.',
        'In Scylla, the OEP box must say `140001240` when you press Dump, not `140019310`.',
      ],
      win: 'The program as it was built: its own first instruction at its own entry point.',
    },
    {
      kind: 'read',
      title: 'When there is no copy',
      tldr: 'Real protectors do not leave the stolen code lying around in one piece. You rebuild it from what the compiler always writes and from what the rest of the code expects.',
      body: `
This protector handed you the stolen instructions in plain sight. A commercial one runs them mixed into junk, rewritten into different instructions with the same effect, or inside its virtual machine, and wipes them after use. Then there is nothing to copy, and you **reconstruct**:

**Know your compilers.** Start-up code is written by the compiler, not by the programmer, so it is the same in every program from that compiler.

- Clang/MinGW: \`push rbp\`, \`mov rbp, rsp\`, \`mov rax, [...]\`, \`mov dword [rax], 1\`, \`pop rbp\`, \`jmp\`. You found \`mov dword [rax], 1\` and \`pop rbp\` with nothing before them. Something has to push \`rbp\` and load \`rax\`.
- Visual C++: \`sub rsp, 28\`, \`call __security_init_cookie\`, \`add rsp, 28\`, \`jmp\`. Land on a \`call\` followed by \`add rsp, 28\` with no \`sub rsp, 28\` above it, and you know what was taken.

**Read what the remaining code expects.** A register that is used and never set, a \`pop\` without a \`push\`, a stack that is off by 8: each one tells you an instruction that must have run.

**Compare the stack and registers** at the stub’s entry with what you see when you arrive behind the gap. A value that appeared on the stack in between was pushed by stolen code.

**Build the same compiler’s hello-world** and look at its entry point. For the common compilers that settles it in a minute.
`,
    },
    {
      kind: 'chat',
      title: 'Chain done',
      lines: [
        { who: 'patchwork', text: 'runs, and the entry point is in `.text` where it belongs. released.' },
        { who: 'mov_eax', text: 'find the OEP, dump, rebuild imports, undo redirection, restore stolen bytes. that is the unpacker’s whole routine, and you did each part by hand once. UPX, ASPack, the old Armadillo: same five jobs, more junk in between.' },
        { who: 'kestrel', text: 'sometimes you do not want to unpack at all. next one stays packed and gets patched while it runs.' },
      ],
    },
  ],
}
