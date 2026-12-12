// Act 2: code that runs before the entry point. Proof: targets/solutions/test_starfield64.py, run in the lab VM with the
// programs under a real (small) debugger: the DLL's box, then the TLS box, then the program's own box, each patch tried,
// the hidden thread (a breakpoint after the call is never reported), the three TLS callbacks the stub calls, the OEP,
// the pointer through the DLL, a fake OLLYDBG window. What x64dbg's own window shows (no entry breakpoint, the bpdll
// command) comes from the 64-bit remake of the lesson and was not replayed here.
import { checkStarDll, checkStarExe } from '@/lib/checks'
import type { Mission } from '../types'

export const s11: Mission = {
  id: 's11',
  title: 'Before main',
  target: 'Starfield 64',
  binary: 'starfield64.exe',
  extras: ['lena38.dll'],
  minutes: 50,
  xp: 550,
  skills: ['TLS callbacks', 'DLL entry points', 'entry point in the header', 'ThreadHideFromDebugger', 'anti-debug'],
  brief: 'You open it in the debugger and it is dead before the first instruction you can see. Three places run code before the entry point, and each one is looking for you.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Dead on arrival',
      lines: [
        { who: 'patchwork', text: '**Starfield 64**. runs fine. open it in x64dbg, press run: a box says “Debugger detected by lena38.dll” and it is gone. i never even saw the entry point.' },
        { who: 'mov_eax', text: 'because by the time a program reaches its entry point, a lot of code has already run. this one uses every early spot there is. and its entry point is in a place your debugger does not believe in.' },
        { who: 'kestrel', text: 'no dump today. i want the packed file and the dll fixed so that anyone can debug it. take both files, they belong together.' },
      ],
    },
    {
      kind: 'read',
      title: 'An entry point at zero',
      tldr: '`AddressOfEntryPoint` is 0: execution starts at the `MZ` at the very top of the file. Those two letters are a valid instruction.',
      body: `
Put \`starfield64.exe\` and \`lena38.dll\` in one folder. Open the exe in PE-bear, Optional Header: **AddressOfEntryPoint = 0**.

RVA 0 is the first byte of the file, the \`MZ\` of the DOS header. The first nine bytes:

\`\`\`
4D 5A 41 52 E9 F7 8F 01 00
\`\`\`

- \`140000000\` \`pop r10\` (\`4D 5A\`: the letters “MZ”)
- \`140000002\` \`push r10\` (\`41 52\`)
- \`140000004\` \`jmp 140019000\`: into the stub in \`.lena\`

Pop the return address, push it back, jump. Windows checks two things in the DOS header: the \`MZ\` and the pointer to the PE header at offset \`3C\`. Everything in between is free space, and here it holds code.

Normally the header is mapped read-only and cannot run. Look at the Optional Header again: **SectionAlignment = FileAlignment = 200**, and every section’s file offset equals its RVA. Windows maps such a “low alignment” file in one piece, header included, and all of it may execute.

A nice side effect for us: in this file, **file offset = RVA** everywhere. \`1400193B6\` is at file offset \`193B6\`.

A debugger that sees an entry point of 0 may treat it as “none” and set no entry breakpoint: you press run and the program is simply off. Stop at the system breakpoint and put a breakpoint on \`140000000\` yourself.
`,
    },
    {
      kind: 'read',
      title: 'The stub hides',
      tldr: 'One call makes the thread invisible to the debugger: `NtSetInformationThread` with `ThreadHideFromDebugger`. After it, your breakpoints kill or freeze the program and you are never told.',
      body: `
The stub is the one from **Rebuild the imports**, with a new piece near the start:

\`\`\`
140019397  lea rdx, ["NtSetInformationThread"]
1400193A1  call r15                     ; GetProcAddress
1400193A4  mov rcx, FFFFFFFFFFFFFFFE    ; this thread
1400193AB  mov edx, 11                  ; ThreadHideFromDebugger
1400193B0  xor r8d, r8d
1400193B3  xor r9d, r9d
1400193B6  call rax                     ; NtSetInformationThread
\`\`\`

From this call on, Windows sends the debugger **no events** for this thread. Not “breakpoint hit”, not “exception”, nothing. The thread runs on. When it reaches one of your breakpoints, the breakpoint exception goes to nobody.

We measured it. Breakpoint at \`1400193B6\`: stops. A second breakpoint a little further, at \`14001952F\`, then run: our debugger waited 20 seconds and never heard from the program again.

Two ways out:

- for this session: stop at \`1400193B6\` and move RIP to the next instruction, \`1400193B8\`, so the call never happens (in x64dbg: right-click the line → Set New Origin Here). We did that, and the breakpoint at \`14001952F\` fired, with \`rcx\` pointing at the text “lena38.dll”.
- for good: \`FF D0\` → \`90 90\` at file offset \`193B6\`. The stub is not encrypted. We ran that file: the breakpoint fires.

Tools like ScyllaHide hook this call for you. Know what it is anyway: protectors love it.
`,
    },
    {
      kind: 'read',
      title: 'First: the DLL',
      tldr: 'When a DLL is loaded, Windows runs its entry point before `LoadLibrary` returns. This DLL’s entry point is nothing but debugger checks.',
      body: `
The stub fills the import table itself, with \`LoadLibraryA\` at \`14001952F\` and \`GetProcAddress\`. The first library it loads is \`lena38.dll\`. And during that very call the box comes up:

**“Debugger detected by lena38.dll (IsDebuggerPresent). The program will close now.”**

Every DLL has an entry point. Windows calls it with a reason: 1 when the DLL is loaded into a process (\`DLL_PROCESS_ATTACH\`), 2 and 3 when threads start and end, 0 when the process leaves. It runs **inside** \`LoadLibraryA\`, before the caller gets control back. Any DLL a program uses can run code before the program does.

\`lena38.dll\` has a fixed base of \`10000000\` and its entry point at \`10001000\` (file offset \`400\`):

\`\`\`
10001011  cmp edx, 1                ; DLL_PROCESS_ATTACH?
10001014  jne 10001081              ; no: return 1
10001016  lea rcx, ["OLLYDBG"]
1000101F  call [FindWindowA]        ; a window of that class?
1000102A  lea rcx, ["WinDbgFrameClass"]
10001033  call [FindWindowA]
1000103E  call [IsDebuggerPresent]
10001066  mov edx, 7                ; ProcessDebugPort
10001071  call 100010F0             ; NtQueryInformationProcess
10001081  mov eax, 1                ; all clear: return 1
\`\`\`

Three kinds of check from **Debugger detected**, in a place you did not look. We ran all of it: under a debugger the box says “(IsDebuggerPresent)”. With no debugger at all and just a window of class \`OLLYDBG\` open on the desktop, it says “(FindWindowA)” and the program closes.

The entry point does nothing else, so shut it up whole. Two patches, both run under a debugger:

- \`B8 01 00 00 00 C3\` at file offset \`400\`: \`mov eax, 1\` / \`ret\`
- or \`75\` → \`EB\` at file offset \`414\`: the “not loading” branch, always

The return value matters. 1 means “I started fine”. We also tried \`xor eax, eax\` / \`ret\`: Windows treats the DLL as failed, and no star window ever appears.
`,
    },
    {
      kind: 'upload',
      title: 'The DLL, patched',
      intro: 'Upload your `lena38.dll` with the entry point silenced.',
      accept: '.dll',
      check: checkStarDll,
      hints: ['The entry point is at file offset `400`.', '`B8 01 00 00 00 C3` at `400`.'],
      win: 'One down. Run it under the debugger again and a different box comes up.',
    },
    {
      kind: 'read',
      title: 'Second: TLS callbacks',
      tldr: 'A PE file can list functions that Windows calls before the entry point. Here the stub calls them itself, and the third one is a debugger check.',
      body: `
With the patched DLL, under a debugger:

**“Starfield 64 (TLS): Debugger detected! Please close your debugger first.”**

Still before the OEP. **TLS** is thread local storage: variables that every thread gets its own copy of. The PE header has a TLS directory for it, and that directory may carry a list of **callbacks**: functions Windows calls for every new thread, and, the part that matters, **before the entry point** for the first one. They are called like a DLL entry point: module, reason, reserved.

Malware loves this. An analyst opens the sample, the debugger stops at the entry point, and the interesting code has already run. In x64dbg, Options → Preferences → Events has “TLS Callbacks”: keep it ticked.

Our packer took the callbacks out of the directory, so Windows calls nothing. The stub does it by hand, after the imports:

\`\`\`
1400195F0  mov rax, [rdi+rsi*8+28]   ; next callback from the stub's own list
1400195F5  mov edx, 1                ; DLL_PROCESS_ATTACH
1400195FD  call rax
\`\`\`

We stopped at \`1400195FD\` three times: \`rax\` = \`140001A00\`, \`140001A80\`, \`140001000\`. The first two belong to the C runtime. The third is the program’s:

\`\`\`
140001011  cmp edx, 1
140001014  jne 140001033
140001023  call [CheckRemoteDebuggerPresent]
14000102D  cmp dword [rbp-4], 0
140001031  jne 140001039             ; debugger: the box, then exit
140001033  ... ret
\`\`\`

Two fixes, both run under a debugger:

- NOP the stub’s \`call rax\`: \`90 90\` at file offset \`195FD\`. That skips all three callbacks. This program does not need the C runtime’s two. In another program that can break things.
- a \`ret\` as the first byte of the callback at \`140001000\`. Cleaner, but \`.text\` is encrypted in the file. Next step.
`,
    },
    {
      kind: 'hex',
      title: 'Patching through the encryption',
      intro: 'The stub decrypts `.text` with the scheme you know: the key is `51` for the byte at `140001000` and grows by `0F` for every byte after it. File byte = wanted byte XOR key. Hex answers.',
      rounds: [
        { ask: 'Key for the byte at `140001000`?', answer: '51', hint: 'It is the first byte.' },
        { ask: 'You want `C3` (`ret`) there after decryption. Which byte goes into the file?', answer: '92', hint: 'C3 xor 51.' },
        { ask: 'Key for the byte at `140001093`? (low byte of 51 + 0F × 93)', answer: 'ee', hint: '0F × 93 = 89D. 89D + 51 = 8EE.' },
        { ask: 'You want `90` (`nop`) at `140001093`. File byte?', answer: '7e', hint: '90 xor EE.' },
        { ask: 'And for the next `90`, at `140001094`? The key is now FD.', answer: '6d', hint: '90 xor FD.' },
      ],
      win: 'Six NOPs from 140001093 come out as `7E 6D 9C 8B BA A9`. You will want them in a minute.',
    },
    {
      kind: 'read',
      title: 'Third: the program itself',
      tldr: 'At last the OEP, and the program checks once more: `FindWindowA` called through a pointer inside the DLL, then `PEB.BeingDebugged` read directly.',
      body: `
The stub ends with \`140019683\` \`jmp rcx\`, and \`rcx\` is \`1400015B0\`: the OEP. Run on, under the debugger:

**“Starfield 64: Debugger detected! Please close your debugger first.”**

Break on \`MessageBoxA\` and read the return address on the stack: \`1400011AC\`. A few lines up, at the start of the program’s main routine:

- \`14000108C\` \`call 1400011C0\`
- \`140001091\` \`test eax, eax\`
- \`140001093\` \`jne 140001190\`: debugger → the box, \`ExitProcess\`

And the check:

\`\`\`
1400011CA  mov rax, [140012DC0]      ; = 100021B0, an address inside lena38.dll
1400011D1  lea rcx, ["OLLYDBG"]
1400011DA  call [rax]                ; [100021B0] = user32.FindWindowA
1400011E4  test rcx, rcx
1400011E7  jne ...                   ; found: return 1
1400011E9  mov rax, gs:[60]          ; the PEB
1400011F2  movzx eax, byte [rax+2]   ; PEB.BeingDebugged
\`\`\`

Two things to see.

The \`FindWindowA\` call does not go through the program’s own imports. The slot \`140012DC0\` holds \`100021B0\`, which is the **DLL’s** import slot for \`FindWindowA\`, exported by the DLL as data under the name \`LenaFindWindowA\`. We read both in memory: \`140012DC0\` → \`100021B0\` → \`user32\`. Search the program’s imports for \`FindWindowA\` and you find nothing. An API borrowed through somebody else’s table.

It still works with your patched DLL: Windows fills a DLL’s imports when it loads it, whether its entry point does anything or not. We ran it with the patched DLL and an \`OLLYDBG\` window on the desktop, no debugger: this time the **program’s** box came up.

The second half reads \`BeingDebugged\` straight from the PEB. No API call to break on.

The fix: the six-byte \`jne\` at \`140001093\` becomes six NOPs, encrypted: \`7E 6D 9C 8B BA A9\` at file offset \`1093\`. We also ran six plain \`90\` there: the stub turns them into garbage and the program dies with an access violation, \`C0000005\`.
`,
    },
    {
      kind: 'quiz',
      title: 'Order of events',
      question: 'A normal program (not packed) links to a DLL and has a TLS callback. Under a debugger with default settings you stop at the entry point. What has already run?',
      options: [
        'Nothing. The entry point is the first code of the process.',
        'The DLL’s entry point and the TLS callback.',
        'Only the TLS callback. DLLs are loaded when the first function in them is called.',
      ],
      answer: 1,
      explain: 'Windows loads the DLLs a program links to and runs their entry points, then the program’s TLS callbacks, then the entry point. With a sample you do not trust, both must be on your list before you press run.',
    },
    {
      kind: 'upload',
      title: 'The exe, patched',
      intro: 'Upload the packed `starfield64.exe`, patched so it can be debugged: no hidden thread, no TLS check, no check in the program. Remember: file offset = RVA in this file. The uploader decrypts `.text` the way the stub does.',
      accept: '.exe',
      check: checkStarExe,
      hints: [
        'TLS: `90 90` at file offset `195FD`, or `92` at file offset `1000`.',
        'Program: `7E 6D 9C 8B BA A9` at file offset `1093`.',
        'Hidden thread: `90 90` at file offset `193B6`.',
      ],
      win: 'We ran exactly these patches under a debugger with the patched DLL: stars. And with an OLLYDBG window open on top: stars.',
    },
    {
      kind: 'chat',
      title: 'Earlier than you',
      lines: [
        { who: 'patchwork', text: 'opened it in x64dbg, stopped in the header, walked all the way to the stars. nothing complained.' },
        { who: 'mov_eax', text: 'the list to keep: the header, the stub, every dll entry point, every tls callback. the entry point is the fourth place code can run, not the first.' },
        { who: 'kestrel', text: 'this was one protector. next one is a protector wrapped in a packer, with junk between you and the OEP.' },
      ],
    },
  ],
}
