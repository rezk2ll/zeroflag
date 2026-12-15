// Act 2: API redirection and the magic jump. Proven on the real target in the lab VM by targets/solutions/test_unpack.py:
// 26 of 52 slots redirected, the two stops of the write breakpoint, the dump that does not start, and three ways of
// killing the redirection (jump patched in memory, in the file, and the second jump), each dumped and started.
// Scylla was driven through its library; its window was not clicked by us.
import { checkRedirectDump } from '@/lib/checks'
import type { Mission } from '../types'

export const s05: Mission = {
  id: 's05',
  title: 'Redirected',
  target: 'RedirectMe 64',
  binary: 'redirectme64.exe',
  minutes: 40,
  xp: 400,
  skills: ['API redirection', 'magic jump', 'hardware write breakpoints', 'patching a stub'],
  brief: 'Half the import slots point into memory that belongs to no DLL. Find the one jump in the stub that decides that, and flip it.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Half a table',
      lines: [
        { who: 'patchwork', text: '`redirectme64.exe`. same program, same stub, one switch more turned on in the protector. do exactly what you did last time.' },
        { who: 'patchwork', text: 'then start your dump.' },
        { who: 'mov_eax', text: 'it will not start. look at the table before you ask why. half the slots are not API addresses any more.' },
      ],
    },
    {
      kind: 'read',
      title: 'What changed',
      tldr: 'Every second API slot holds the address of a tiny piece of code the stub wrote. That code jumps to the real API.',
      body: `
Same route as **Rebuild the imports**: eight pushes, hardware access breakpoint on \`RSP\`, stop at \`140018617\`, \`jmp rcx\` to the OEP \`140001240\`. The stub is the same, so every address is the same.

At the OEP, look at the table: dump at \`140011CF0\`, **Address** view.

- \`140011CF0\`: an address starting \`00007FF…\`, labelled \`CreateWindowExA\`
- \`140011CF8\`: something like \`0000000000190000\`. No label.
- \`140011D00\`: \`00007FF…\`, \`DispatchMessageA\`
- \`140011D08\`: \`0000000000190020\`. No label.

26 slots are real, 26 are not: every second API, counted across the whole table (the zero slot between two DLLs does not count). The strangers point into a block of memory that belongs to no module. Its address changes on every run, because the stub gets it from \`VirtualAlloc\`. Follow one in the disassembler:

- \`push rbx\`
- \`pop rbx\`: junk, does nothing
- \`xchg rax, rax\`: junk
- \`mov rax, 7FF…\`: the real API
- \`jmp rax\`

Seventeen bytes: \`53 5B 48 87 C0 48 B8\`, eight bytes of address, \`FF E0\`. The next one sits 20h further.

The program does not care. \`call [140011CF8]\` runs the junk, then lands in \`DefWindowProcA\` as before. **A dumper cares.** Scylla asks “which DLL owns the address in this slot?” and for \`190000\` the answer is none. We dumped it like this with the range from last mission: Scylla wrote those 26 entries under a DLL called \`?\`, and the file did not start.

This is **API redirection**. A commercial protector makes each redirect different, mixes in hundreds of junk instructions, and sometimes copies the first instructions of the API into the redirect so that it never jumps to the API’s start at all.
`,
    },
    {
      kind: 'hex',
      title: 'Read a redirect',
      intro: 'One redirect from our run, as it sat in memory: `53 5B 48 87 C0 48 B8 20 CD 98 DE F9 7F 00 00 FF E0`. `48 B8` is `mov rax,` followed by 8 bytes, lowest byte first.',
      rounds: [
        { ask: 'Which address does it jump to?', answer: '7FF9DE98CD20', hint: 'Read the eight bytes after 48 B8 backwards: 00 00 7F F9 DE 98 CD 20.' },
        { ask: 'At which offset inside the redirect does that address start? (0 is the first byte)', answer: '7', hint: 'Count: 53, 5B, 48, 87, C0, 48, B8 are offsets 0 to 6.' },
        { ask: 'The first redirect is at 190000. Where is the third one?', answer: '190040', hint: 'They are 20h apart.' },
      ],
      win: 'You just did by hand what a “tracer” does: follow a redirect to the API it ends in. Twenty lines of script do it for all 26. That is way one.',
    },
    {
      kind: 'read',
      title: 'Two ways out',
      tldr: 'Resolve every redirect, or stop the protector from redirecting in the first place.',
      body: `
**Way one: resolve them.** For each bad slot, find the API it ends in and put that address back into the slot (or tell Scylla the name by hand). Here every redirect has the same shape and the address sits at offset 7, so a short script does it. Against a real protector with a different shape per slot, you write a tracer that single-steps each redirect until execution leaves the allocated block. It works and it is slow.

**Way two: do not let it happen.** Somewhere in the stub there is code that writes \`190000\` into slot \`140011CF8\`. And this stub has to know the real address to build the redirect, since the redirect jumps there. So at some point it holds the real address in a register and decides what to do with it. That decision is one conditional jump.

Old hands call it the **magic jump**: the one branch in a protector’s import loop between “write the real address” and “write my redirect”. Flip it, and the protector fills the table with clean addresses for you.

You find it by asking the processor: who writes to that slot?
`,
    },
    {
      kind: 'read',
      title: 'Catch the writer',
      tldr: 'Hardware write breakpoint on slot `140011CF8`. It fires twice: once for the real address, once for the redirect. The magic jump is between the two.',
      body: `
1. Restart (\`Ctrl+F2\`), run to the stub’s entry \`140018000\`. The table is still all zeros.
2. Dump → \`Ctrl+G\` → \`140011CF8\`. Select the 8 bytes → **Breakpoint** → **Hardware, Write** → **Qword**.
3. \`F9\`. First stop: \`140018574\`. The instruction before it, \`140018570\` \`mov [r14+rdx], rax\`, just wrote the slot. Look at the slot: a \`00007FF…\` address. \`rax\` is labelled \`ntdll.NtdllDefWindowProc_A\`: that is \`DefWindowProcA\`, which user32 forwards to ntdll. **The real address, written first.**
4. \`F9\` again. Second stop: \`14001858F\`. The instruction before it, \`14001858B\` \`mov [rcx+rdx], rsi\`, wrote the slot again. Now it holds the allocated address.

Everything that matters is between those two writes:

- \`140018570\` \`mov [r14+rdx], rax\`: slot = the real API
- \`140018574\` \`test dword [flags], 4\`: is redirection switched on?
- \`14001857E\` \`je 140018540\`: no → next API
- \`140018580\` \`lea r8d, [r12+1]\`: counter + 1
- \`140018585\` \`test r12b, 1\`: is the counter odd?
- \`140018589\` \`je 140018543\`: no → next API
- \`14001858B\` \`mov [rcx+rdx], rsi\`: slot = the redirect
- \`14001858F\` \`mov dword [rsi], 87485B53\`: build the redirect: \`53 5B 48 87\`…
- \`14001859F\` \`mov [rsi+7], rax\`: …with the real address at offset 7
- \`1400185A9\` \`add rsi, 20\`: next redirect goes 20h further
- \`1400185AD\` \`jmp 140018543\`

The stub writes the good address, **then** decides whether to overwrite it. Two jumps can skip the overwrite.
`,
    },
    {
      kind: 'quiz',
      title: 'Which one',
      question: 'You want every slot to keep its real address. Which change does that with the least risk?',
      options: [
        '`14001857E`: `74 C0` → `EB C0`. The “redirection on?” test always takes the “no” path.',
        '`140018570`: NOP the first write, so the slot is only written once.',
        '`14001858B`: NOP the second write and leave the rest.',
      ],
      answer: 0,
      explain: 'NOP the first write and the 26 slots that were never redirected stay empty. NOP the second write and the slots stay clean, but the stub still builds 26 redirects in memory that nobody uses, and you have changed four bytes where one does it. Making the switch itself say “off” is one byte. Changing `140018589` to `EB` works too (we ran both): then the “odd?” test always says no.',
    },
    {
      kind: 'read',
      title: 'Flip it, then dump',
      tldr: 'Patch `14001857E` to `EB` before the stub fills the table: in memory, or in the file. Then the usual route and Scylla.',
      body: `
The patch must be in place **before** the import loop runs, so do it while you stand at the entry point.

**In memory:** restart, at \`140018000\` go to \`14001857E\`, press \`Space\`, type \`jmp 140018540\`. The bytes go from \`74 C0\` to \`EB C0\`. Delete the write breakpoint from the last step.

**Or in the file:** the stub is not encrypted (it has to run as it is), so \`.lena\` can be patched on disk like any code. Same byte, then **Patches** (\`Ctrl+P\`) → **Patch File**. Run that file under x64dbg and the table comes out clean with no further work. We tried the patched file on its own too: it runs like the original. This is how you learn that patching a stub is an option at all. A protector that checksums its stub would notice, and that is mission **It checks itself**.

Then, as before:

1. Eight pushes, hardware access breakpoint on \`RSP\`, \`F9\`, stop at \`140018617\`, step through \`jmp rcx\` to \`140001240\`.
2. Look at \`140011CF0\`: 52 labelled addresses, no strangers.
3. Scylla: OEP \`140001240\`, VA \`140011CF0\`, Size \`1E0\`, **Get Imports** (nothing invalid), **Dump**, **Fix Dump**.

We did this three ways: jump patched in memory, patched in the file, and the second jump (\`140018589\`) patched instead. Each dump has the same 52 imports as last mission’s, and each one starts.
`,
    },
    {
      kind: 'checklist',
      title: 'Your turn',
      intro: 'On your machine, with x64dbg:',
      items: [
        'Dump it the old way first and see the 26 strangers in the table at the OEP',
        'Restart, hardware write breakpoint on `140011CF8`, two stops: `140018574` and `14001858F`',
        'Restart, make `14001857E` an unconditional `jmp`, run to the OEP',
        'The table at `140011CF0` now has 52 real addresses',
        'Scylla with VA `140011CF0`, Size `1E0`: Dump, Fix Dump, and the file starts',
      ],
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Upload the unpacked `redirectme64_dump_SCY.exe`: OEP `140001240`, plain code, and all 52 imports under real DLL names.',
      accept: '.exe',
      check: checkRedirectDump,
      hints: [
        'The magic jump is the `je` at `14001857E`. Make it `EB`.',
        'Patch it before the stub runs its import loop. If you patch at the OEP, the 26 redirects are already in the table.',
        'A file with only the stub patched is still packed. Run it to the OEP and dump it with Scylla.',
      ],
      win: 'One byte in the protector, and it rebuilt your import table for you.',
    },
    {
      kind: 'chat',
      title: 'Three down',
      lines: [
        { who: 'patchwork', text: 'starts on my box. 52 imports, no question marks. released.' },
        { who: 'mov_eax', text: 'this stub wrote the real address first and overwrote it after. plenty of protectors do, because they need the address anyway. the ones that never write it leave you with way one.' },
        { who: 'kestrel', text: 'one switch left in patchwork’s protector. it does not touch the imports. it takes the start of your program away.' },
      ],
    },
  ],
}
