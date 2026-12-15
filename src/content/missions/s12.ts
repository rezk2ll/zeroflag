// Act 2: a protector inside a packer. Proof: targets/solutions/test_worldclock64.py, run in the lab VM under a real (small)
// debugger: the two processes, the packer's exit to 140019000 and the halfway dump, every trap walked into on purpose
// (timing, the CC on GetProcAddress, a hardware breakpoint during the exception, the self-restart, the window title, the ud2,
// the flag, one changed byte before the hashes), the route to the OEP, the unreadable page, and Scylla's library for the dumps.
// The x64dbg script (targets/tools/deobf37.txt) was run in x64dbg when the target was made; here its four patterns were
// counted in the decrypted memory of each layer (32, 30, 37). x64dbg's own menus were not replayed.
import { checkWorldclockDump } from '@/lib/checks'
import type { Mission } from '../types'

export const s12: Mission = {
  id: 's12',
  title: 'Layers',
  target: 'WorldClock 64',
  binary: 'worldclock64.exe',
  extras: ['deobf37.txt'],
  minutes: 75,
  xp: 700,
  skills: ['multi-layer unpacking', 'junk code', 'x64dbg scripts', 'RDTSC', 'debug registers', 'self-restart', 'anti-dump'],
  brief: 'A packer on the outside, a protector inside, three encrypted layers, junk in every one, and a trap for each kind of breakpoint you own. Walk into all of them once, then walk around them.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'It runs, somewhere',
      lines: [
        { who: 'patchwork', text: '**WorldClock 64**. a clock. no lock, no trial. i pressed run in the debugger: “process stopped with exit code 0”. and the clock is on my screen anyway. ticking.' },
        { who: 'mov_eax', text: 'it left. started a copy of itself that you are not attached to, and quit. that is one trick of about ten in there.' },
        { who: 'kestrel', text: 'no crack today. the job is the clean dump: the program without any of its armour, one process. everything in this one you will meet again in the commercial stuff.' },
      ],
    },
    {
      kind: 'read',
      title: 'Outside: the packer',
      tldr: 'The outer layer is a plain packer. Four pushes, the stack trick, a `jmp rax` to 140019000. That is not the OEP. It is the protector.',
      body: `
First, watch it without a debugger. Open Task Manager and start \`worldclock64.exe\`. Two of them appear, and after three seconds one is gone. We checked which: the process you started exits, and the clock belongs to the one it started.

Now the debugger. The entry point is \`14001B000\`:

- \`14001B000\` \`mov rax, 14001B123\`
- \`14001B00A\` \`jmp rax\`

Two lines of disguise, then a packer stub with the shape you know from **Find the OEP**: save registers, decrypt \`.text\`, restore, jump. (It is built in the style of PECompact, a compressor, but this one only encrypts.)

- \`14001B123\` \`push rbx\` / \`push rsi\` / \`push rdi\` / \`push rbp\`

The stack trick: step over the pushes, put a hardware access breakpoint on the top of the stack, run. We did: it stops at \`14001B1EB\`, right behind the first \`pop\`. Three more pops and:

- \`14001B1EE\` \`jmp rax\`, with \`rax\` = \`140019000\`

\`140019000\` is in a section called \`.shield\` and starts with \`pushfq\` and fifteen pushes. No compiler starts a program like that. This is the second protector, and the real work.

**Save your progress.** Dump here with Scylla, OEP \`140019000\`. Autosearch has little to go on (this code never calls through the import table), but the packer left the imports to Windows, so the header still says where the table is: IAT at \`140012D90\`, size \`220\`. Type them in, Get Imports, Dump, Fix Dump.

We ran that halfway dump: it works, and still starts twice. From now on you can debug the dump and never see the packer again. All addresses stay the same.
`,
    },
    {
      kind: 'read',
      title: 'Junk',
      tldr: 'Between every two real instructions sit a few that do nothing. Four fixed patterns. A script removes them, and that script will cost you later.',
      body: `
Right after the pushes:

- \`14001902B\` \`call 140019030\`
- \`140019030\` \`call 140019036\`
- \`140019035\` \`jmp 188C89225\`

A call to the next line, a call one byte further, a jump to nowhere. The disassembler is being lied to: there are bytes in between that never run, and it decodes them as if they did. Step it and see what really executes: \`call\`, \`call\`, a jump over one byte, \`add rsp, 10\`. Two calls pushed 16 bytes, the \`add\` takes them back. Nothing happened.

Four kinds, always the same bytes:

- \`E800000000E801000000E9EB01C74883C410\`: call, call, jump, fix the stack
- \`9C504831C07401E8589D\`: save flags and rax, \`xor rax, rax\`, \`jz\` over a junk byte, restore
- \`EB020F0B\`: a jump over two bytes
- \`9C4887C94887D2488D6424009D\`: save flags, swap rcx with itself, rdx with itself, restore

We counted them in memory, layer by layer, once each layer was decrypted: **32** in the first, **30** in the second, **37** in the third.

Fixed bytes mean a script can clear them. x64dbg has a script language (the Script tab: right-click → Load Script, then Run). One block per pattern:

\`\`\`
$start = rip
$end = mem.base(rip) + mem.size(rip)
$pos = $start
j1:
find $pos, "E800000000E801000000E9EB01C74883C410", $end - $pos
cmp $result, 0
je j1done
fill $result, 90, 12
$pos = $result + 12
jmp j1
j1done:
\`\`\`

\`find\` searches from an address, \`$result\` is where it hit (0 for nothing), \`fill\` writes NOPs. Numbers are hex: \`12\` is 18 bytes. The full script with all four patterns is \`deobf37.txt\`, with the mission's files. It searches memory from \`rip\` on, so run it again after each layer decrypts.

Use it to **read** the protector. Do not use it on the run you dump from. You will see why at the end.
`,
    },
    {
      kind: 'read',
      title: 'Trap: time',
      tldr: '`rdtsc` reads the CPU’s cycle counter. Two readings a few instructions apart: if more than FFFFFF cycles passed, somebody was stepping.',
      body: `
\`\`\`
14001909C  rdtsc                 ; cycle counter -> edx:eax
1400190A5  push rax              ; keep it
1400190BD  rdtsc                 ; again
1400190C6  sub rax, [rsp]        ; how long did that take?
1400190CB  cmp rax, FFFFFF
1400190D1  ja 14001932E          ; too long
\`\`\`

Running, those lines take a few hundred cycles. FFFFFF is about 16 million: a few milliseconds. A human pressing \`F7\` takes a billion.

And \`14001932E\` is where everything bad in this protector ends up:

- \`14001932E\` \`xor esp, esp\`
- \`140019330\` \`push rax\`

Stack pointer zero, then a push. An access violation with no stack left for anyone to report it.

We stopped on the second \`rdtsc\`, waited half a second, and let go: access violation at \`140019330\`, process dead.

The fix is not a patch. Do not stop between the two readings: run over the pair, breakpoint after the \`ja\`.
`,
    },
    {
      kind: 'read',
      title: 'Trap: your breakpoints',
      tldr: 'It looks for a `CC` on `GetProcAddress`, and it mixes the debug registers into a decryption key. Both kinds of breakpoint are watched.',
      body: `
**Software breakpoints.** The stub does not use the import table. It finds \`kernel32\` through the PEB, walks its export table by hand looking for \`GetProcAddress\`, and then:

- \`1400191B4\` \`cmp byte [rax], CC\`
- then \`je 14001932E\`

A breakpoint on an API is a \`CC\` written over its first byte. We wrote one on \`kernel32.GetProcAddress\` and ran: dead at \`140019330\`, without the breakpoint ever being hit.

**Hardware breakpoints.** The stub installs a vectored exception handler (\`1400192A7\`) and then crashes on purpose:

- \`140019271\` \`mov [rax], eax\`, with \`rax\` = 0

Windows hands the handler the full register state of the thread, the **CONTEXT**, and that includes the debug registers \`Dr0\` to \`Dr3\`: the addresses of your hardware breakpoints.

\`\`\`
1400192C3  mov rax, [rdx+48]     ; Dr0
1400192C7  or rax, [rdx+50]      ; Dr1
1400192CB  or rax, [rdx+58]      ; Dr2
1400192CF  or rax, [rdx+60]      ; Dr3
1400192D3  mov [rdx+80], rax     ; -> the program's rcx when it continues
\`\`\`

The handler sets a “detected” bit, and worse, hands the value on. Back in the stub it ends up in \`edi\`:

\`\`\`
14001928F  mov edx, 5EC0DE37     ; the key for layer 2
140019294  add edx, edi          ; ...plus your breakpoints
140019296  xor [rsi], dl         ; decrypt
\`\`\`

No hardware breakpoint: \`edi\` is 0 and layer 2 decrypts. One hardware breakpoint anywhere: wrong key, garbage, crash, and no check you could patch, because there is no compare.

We ran both. Clean: \`rdi\` = 0, and layer 2 starts with \`E8 00 00 00 00 E8 01\`, the junk you know. With a hardware breakpoint on \`1400192A2\`: it stops there with \`rdi\` = \`1400192A2\`, the flag is 1, and layer 2 starts \`06 12 F0 80\`.

A second exception, a division by zero at \`1400197A3\`, does it all again for layer 3’s road. After you are past \`1400197A9\`, nobody reads the debug registers any more.
`,
    },
    {
      kind: 'quiz',
      title: 'Which breakpoint, when',
      question: 'You need to stop at 1400192A2, between the first exception and layer 2. What do you use?',
      options: [
        'A hardware breakpoint. Software breakpoints are detected.',
        'A software breakpoint on 1400192A2, removed again once it has hit.',
        'A breakpoint on kernel32.GetProcAddress and step from there.',
      ],
      answer: 1,
      explain: 'Hardware breakpoints poison the key while the exceptions are still ahead. The `CC` check only looks at the first byte of `GetProcAddress`. A software breakpoint in already-decrypted stub code is safe at this point, as long as it is gone again before the end: the last trick adds up the stub’s own bytes.',
    },
    {
      kind: 'read',
      title: 'Trap: one instance',
      tldr: 'A named mutex tells the stub whether a copy is already running. If not, it starts one and quits. Under a debugger you are left holding a dead process.',
      body: `
Layer 2 first collects a table of API addresses with \`GetProcAddress\`. Read the names it asks for: \`CreateMutexA\`, \`CreateProcessA\`, \`Sleep\`, \`ExitProcess\`, \`OutputDebugStringA\`, \`VirtualProtect\`, \`SetUnhandledExceptionFilter\`, \`FindWindowA\`, \`GetWindowTextA\`, \`NtQueryInformationProcess\`. A shopping list like that tells you what is coming.

\`\`\`
140019569  lea r8, ["LenaShield37"]
140019570  call [rbx+A8]         ; CreateMutexA
140019576  call [rbx+B0]         ; GetLastError
14001957C  cmp eax, B7           ; ERROR_ALREADY_EXISTS?
140019581  je 14001960A          ; yes: a copy is running, go on
1400195F1  call [rbx+C0]         ; CreateProcessA: start myself again
1400195F7  mov ecx, BB8
1400195FC  call [rbx+C8]         ; Sleep
140019604  call [rbx+D0]         ; ExitProcess(0)
\`\`\`

A **mutex** with a name is visible to every process. First copy: the name is new, so it starts a second copy, sleeps (still holding the mutex) and exits. Second copy: the name exists, carry on.

Under a debugger the debugged copy is the first one. We ran it: the debugger gets “exit code 0” after the first exception, and a clock window shows up from a process that is not ours.

Two answers. Force the \`je\` at \`140019581\`. Or the lazy one, which uses the trick against itself: **start the program normally first, and leave it running.** Now the mutex exists, and the copy in your debugger takes the “go on” branch by itself.
`,
    },
    {
      kind: 'read',
      title: 'Trap: who is watching',
      tldr: 'Window titles, the debug port, and an exception only a debugger can ruin. The first two set bits in a flag byte that is judged at the end.',
      body: `
Layer 3 is the anti-debug collection. \`rbx\` points at the protector’s data the whole time, and \`[rbx+90]\` is its “detected” byte.

**Windows.** \`FindWindowA\` for the classes \`OLLYDBG\`, \`WinDbgFrameClass\` and \`ID\`: found → straight to \`14001932E\`. Then it walks every window on the desktop and reads the **title**: \`x64dbg\` or \`x32dbg\` anywhere in it → \`or\` 2 into the flag byte.

This one bites even when you are not debugging. We opened a window titled “x64dbg - File: worldclock64.exe”, attached nothing, and started the program normally: no clock. It refuses to run on a desktop where x64dbg is merely open.

**The debug port.** \`NtQueryInformationProcess\` with class 7. A debugged process has a debug port, and the answer is \`FFFFFFFFFFFFFFFF\` → \`or\` 4. We read exactly that value.

**The exception nobody may catch.**

\`\`\`
14001995F  call [rbx+E8]         ; SetUnhandledExceptionFilter(1400192F7)
14001997B  mov rsp, [rbx+48]
14001997F  ud2                   ; an invalid instruction, on purpose
140019981  ...                   ; the filter continues here
\`\`\`

An exception that no handler takes goes to the “unhandled exception filter”, and the stub’s filter simply continues the program at \`140019981\`. But Windows calls that filter only when **no debugger is attached**. With one, the exception comes to the debugger a second time, as a last chance, and then the process dies. We let it run: \`C000001D\` at \`14001997F\`, first chance, last chance, dead.

Do not let the \`ud2\` execute. Stop at \`14001997B\` and move RIP to \`140019981\`. Hardware breakpoints are fine here: the exceptions that read them are behind you.

**The verdict.**

- \`1400199F4\` \`cmp byte [rbx+90], 0\`
- \`1400199FB\` \`jne 14001932E\`

We stopped there. Debugger only: the byte was 4. With the titled window open too: 6. Write 0 into it. We also tried leaving it: dead at \`140019330\`.
`,
    },
    {
      kind: 'hex',
      title: 'Count it',
      intro: 'Four quick ones.',
      rounds: [
        { ask: 'The first junk pattern makes two calls. How many bytes must `add rsp` take back? (hex)', answer: '10', hint: 'Two return addresses of 8 bytes: 16.' },
        { ask: 'A title match ORs in 2, the debug port ORs in 4. The flag byte with both?', answer: '6', hint: '2 + 4.' },
        { ask: '`Sleep(BB8)`: how many milliseconds, in decimal?', answer: '3000', hint: 'B × 256 + B × 16 + 8.' },
        { ask: 'Back to the flag byte: title, debug port, and a hardware breakpoint caught as well (the handler ORs in 1)?', answer: '7', hint: '1 + 2 + 4.' },
      ],
      win: 'One byte, three informers.',
    },
    {
      kind: 'read',
      title: 'The last trick: it weighs itself',
      tldr: 'The key that decrypts the program is the sum of the protector’s own code as it stands in memory. Change one byte of the stub and both the code and the OEP come out wrong.',
      body: `
\`\`\`
140019A41  lea rsi, [140019000]  ; hash 1: the stub itself
140019A48  mov ecx, 2B3          ; 2B3 dwords
140019A50  lodsd
140019A51  add r12d, eax         ; add them all up
...
140019A5F  mov edx, r12d         ; key = hash 1
140019A65  mov eax, [rdi]
140019A67  xor eax, edx          ; decrypt a dword of .text
140019A6B  add r13d, eax         ; hash 2: the decrypted program
140019A6E  rol edx, 1
...
140019A7B  sub eax, r12d         ; hash 2 - hash 1 + a constant + base
140019A85  mov [14001A042], rax  ; = the OEP
\`\`\`

No compare, no jump. The stub adds up its own bytes **in memory**, uses the sum as the key for the program’s code, and computes the OEP from the result. Every software breakpoint still sitting in the stub is a \`CC\` in that sum. Every NOP your script wrote is in that sum.

We changed one byte: the \`pushfq\` at \`140019000\` (\`9C\`) into a \`nop\`, long after it had run. Result: the OEP came out as \`16C320DE0\`, the code at the real OEP read \`55 48 89 E9\` where \`55 48 89 E5\` belongs, and the program died with an access violation at \`140001AB3\`.

So: read the protector with the script in one session, and make your dump in another where the stub is untouched. Software breakpoints must be gone before \`140019A41\`.

Then the exit, on the last page of the section:

\`\`\`
14001A019  call [14001A04A]      ; VirtualProtect(140019000, 1000, PAGE_NOACCESS)
14001A03A  popfq
14001A03B  push [14001A042]      ; the OEP
14001A041  ret
\`\`\`

\`push\` + \`ret\` is a jump. And the \`VirtualProtect\` is an **anti-dump**: the first page of the stub becomes unreadable. We tried to read it at the OEP from outside: error 299, “only part of a ReadProcessMemory request was completed”. A simple dumper gives up there. Scylla’s dump got through in our run and the file worked. If your tool chokes, give the page its rights back first (x64dbg: Memory Map, right-click the line → Set Page Memory Rights).
`,
    },
    {
      kind: 'checklist',
      title: 'The route',
      intro: 'This is the run we made, start to finish, with nothing patched and the stub untouched. Tick it off as you go.',
      items: [
        'Start `worldclock64.exe` normally and leave it running. Close nothing: the mutex has to exist.',
        'Open the same file in x64dbg. No ScyllaHide, no script. Run: it stops on the access violation at `140019271`.',
        'Software breakpoint on `1400192A2`, pass the exception to the program (`Shift+F9`). It stops there. Remove the breakpoint.',
        'Software breakpoint on `140019527`, run, remove it. The copy outside did its job: no restart.',
        'Run: division by zero at `1400197A3`. Software breakpoint on `1400197A9`, `Shift+F9`, remove it.',
        'From here hardware breakpoints are safe. Set three: `14001997B`, `1400199F4`, `14001A03B`.',
        'Run to `14001997B`. Move RIP to `140019981` (Set New Origin Here): the `ud2` never runs.',
        'Run to `1400199F4`. Look at the byte at `rbx+90` (4, or 6 with x64dbg’s window) and set it to 0.',
        'Run to `14001A03B`. The qword at `14001A042` is `140001660`. Step twice: you are at the OEP, `push rbp`.',
        'Scylla: OEP `140001660`, IAT `140012D90`, size `220`. Get Imports, Dump, Fix Dump.',
        'Close everything and run the dump: one process, one clock.',
      ],
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Upload the fixed dump. The uploader checks the entry point, the code at the OEP, and the import directory.',
      accept: '.exe',
      check: checkWorldclockDump,
      hints: [
        'The OEP is `140001660`. If the code there starts `55 48 89 E9`, a byte of the stub was changed before the hashes ran.',
        'Type the IAT in: VA `140012D90`, size `220`. 60 functions.',
      ],
      win: 'We ran this dump with nothing else running: one process, and the clock belongs to it.',
    },
    {
      kind: 'chat',
      title: 'Ten tricks',
      lines: [
        { who: 'patchwork', text: 'one process in task manager. no mutex, no restart, no shield.' },
        { who: 'mov_eax', text: 'look at what we patched: nothing. one register moved, one byte zeroed, in memory. the rest was knowing when each kind of breakpoint is allowed. a protector like this is a list of assumptions about how you work.' },
        { who: 'kestrel', text: 'next one: the author did not pack anything. he just made the code itself unreadable.' },
      ],
    },
  ],
}
