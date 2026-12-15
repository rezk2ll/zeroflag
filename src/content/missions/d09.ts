// Act 3: time travel debugging. Target courier64.exe (source targets/src/courier64.c): a console program that makes a
// fresh key on every run, seals a note with it, prints the result and wipes the key.
// Proof, in the lab VM (Windows 10 19041): one run recorded with the tttracer.exe that ships in Windows
// (tests/fixtures/courier/record.txt), the trace replayed in cdb from the WinDbg 1.2606 package with the commands
// shown below, the log kept as tests/fixtures/courier/ttd_walk1.txt and ttd_walk2.txt. The key read out of the trace
// opens the line that run printed (tests/act3.test.ts does the arithmetic). Positions and heap addresses are those of
// that one recording; every other recording has its own.
import { checkCourier } from '@/lib/checks'
import type { Mission } from '../types'

export const d09: Mission = {
  id: 'd09',
  title: 'Go back in time',
  target: 'Courier 64',
  binary: 'courier64.exe',
  minutes: 50,
  xp: 600,
  skills: ['Time Travel Debugging', 'WinDbg', 'reverse execution', 'memory queries', 'recovering wiped keys'],
  brief: 'It makes a new key every run, seals a note with it, prints the result and burns the key. The line on your screen can only be opened with a key that no longer exists. So you record the run, and walk backwards from the printed line to the moment the key was still alive.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Burned',
      lines: [
        { who: 'patchwork', text: 'Courier 64. no input, no check. it prints 92 hex characters and “Sealed. Key destroyed.” ran it twice, two different lines. there is a note in there.' },
        { who: 'mov_eax', text: 'key from the clock, used once, zeroed, freed. set a breakpoint and run it again and you are looking at another key for another line. the run you care about is over.' },
        { who: 'kestrel', text: 'so do not let it be over. record it. a recorded run can be played forwards, backwards, and asked questions no live process can answer.' },
      ],
    },
    {
      kind: 'read',
      title: 'Why a debugger is not enough',
      tldr: 'A debugger only moves forwards, and this program is different every time. Whatever you learn in one run is about that run only.',
      body: `
In Ghidra the program is five small functions:

- \`140001000\` makes the key: 16 bytes on the heap, mixed from \`QueryPerformanceCounter\`, the process id and \`GetTickCount64\`
- \`1400010A0\` unscrambles the note onto the heap
- \`140001100\` seals: XORs the note in place with a stream that comes out of the key
- \`140001150\` wipes a buffer with zeros
- \`main\` at \`140001170\` prints the sealed note as hex, wipes and frees the key and the note

For this toy you could break on the seal function and read everything. Fine. Now think about the real version of this problem: a sample that ran **once** on a machine and encrypted something, a crash that shows up one start in fifty, a check that depends on the exact millisecond. “Run it again and stop earlier” gives you a different run.

**Time Travel Debugging** removes “again”. A recorder follows the process and writes down everything needed to replay it instruction for instruction: every value read from memory, every answer from the system. The trace file IS that run. Same clock values, same heap addresses, same key, every time you open it.
`,
    },
    {
      kind: 'read',
      title: 'Record',
      tldr: 'One command in an administrator prompt. The result is a .run file you open in WinDbg like a crash dump, except it contains the whole run.',
      body: `
Windows ships a recorder: \`tttracer.exe\` in System32. In an **administrator** prompt:

\`\`\`
tttracer.exe -noUI -out C:\\traces courier64.exe
\`\`\`

On our Windows 10 machine (our \`-out\` pointed at another folder):

\`\`\`
Launching 'C:\\zf\\public\\bin\\courier64.exe  '
courier64.exe(x64) (PID:5816): Process exited with exit code 0 after 32ms
  Full trace dumped to C:\\Users\\analyst\\ttd_c\\courier6401.run
\`\`\`

The program runs (ten or more times slower than normal, you will not notice here), prints its sealed line in your console, and \`courier6401.run\` appears. Ours was 40 MB for 32 milliseconds of program. **Copy the sealed line from the console now.** That is the line you are going to open.

The other ways in: WinDbg from the Microsoft Store has “Record with Time Travel Debugging” in its launch dialog, and there is a standalone \`TTD.exe\`.

Open the trace: WinDbg, File, Open trace file. Everything below is typed in its command window. We used \`cdb.exe\` from the same package, which is the same engine without the windows.
`,
    },
    {
      kind: 'read',
      title: 'Moving in time',
      tldr: 'Every moment of the run has a position like 76:D69. You can jump to any of them, and every go/step command has a twin that runs backwards.',
      body: `
- \`!tt 0\` jumps to the start of the trace, \`!tt 100\` to the end, \`!tt 76:D69\` to an exact position
- \`g\` runs forwards to the next breakpoint. \`g-\` runs **backwards** to the previous one
- \`p-\` and \`t-\` step backwards: over and into
- breakpoints of every kind work in both directions, including memory breakpoints

Go to the end and look around:

\`\`\`
0:000> !tt 100
Setting position to the end of the trace
Setting position: 524:E2
Time Travel Position: 524:E2 [Unindexed] Index
ntdll!NtTerminateProcess+0x12:
00007ff9\`de98d5e2 0f05            syscall
\`\`\`

The process is in the middle of dying. The key is long gone: we looked at its 16 bytes at this position and found

\`\`\`
0:000> db 1e0b06c0 L10
00000000\`1e0b06c0  00 00 00 00 00 00 00 00-00 00 00 00 00 00 00 00  ................
\`\`\`

This is all a crash dump would give you. A trace has every moment before it too.
`,
    },
    {
      kind: 'read',
      title: 'Backwards from the screen',
      tldr: 'The sealed line was printed by puts. Break on puts and run backwards: the second stop is the moment your line went out.',
      body: `
Start from what you can see: the output.

\`\`\`
0:000> bp ucrtbase!puts
0:000> g-
Breakpoint 0 hit
Time Travel Position: 80:42 [Unindexed] Index
ucrtbase!puts:
00007ff9\`dc593d50 48894c2408      mov     qword ptr [rsp+8],rcx ss:00000000\`013ffdf0={KERNEL32!GetProcessHeap (00007ff9\`dd186190)}
0:000> da @rcx
00000001\`4000e04a  "Sealed. Key destroyed."
0:000> g-
Breakpoint 0 hit
Time Travel Position: 76:D69 [Unindexed] Index
ucrtbase!puts:
00007ff9\`dc593d50 48894c2408      mov     qword ptr [rsp+8],rcx ss:00000000\`013ffdf0=000000014000e02e
0:000> da @rcx
00000000\`013ffe10  "28ed872531fda1f4a0690ff02349c2fa"
00000000\`013ffe30  "bb46349391318cdc551188d2e541ae1d"
00000000\`013ffe50  "a92270f797ac0703ce5997c9f531"
\`\`\`

Running backwards from the end, the **last** call comes first: the goodbye message. One more \`g-\` and \`rcx\` points at the sealed line, the same 92 characters the console showed. Position \`76:D69\`.

You can also ask for all calls at once. The trace is a database:

\`\`\`
0:000> dx -g @$cursession.TTD.Calls("ucrtbase!puts").Select(c => new { When = c.TimeStart, Text = c.Parameters[0] })
=========================================
=          = When      = Text           =
=========================================
= [0x0]    - 64:43     - 0x14000e02e    =
= [0x1]    - 76:D69    - 0x13ffe10      =
= [0x2]    - 80:42     - 0x14000e04a    =
=========================================
\`\`\`

Three calls to \`puts\`, each with its position and its argument. Click a position in WinDbg (or \`!tt\` it) and you are there.

Who called? The stack, and the code before the return address (\`ub 1400011f7 L18\`; the four lines that matter):

\`\`\`
0:000> k 2
Child-SP          RetAddr               Call Site
00000000\`013ffde8 00000001\`400011f7     ucrtbase!puts
00000000\`013ffdf0 00000001\`40001358     courier64+0x11f7
\`\`\`

\`\`\`
00000001\`400011a8 4889c1          mov     rcx,rax
00000001\`400011ab ba2e000000      mov     edx,2Eh
00000001\`400011b0 4989f8          mov     r8,rdi
00000001\`400011b3 e848ffffff      call    courier64+0x1100 (00000001\`40001100)
\`\`\`

\`main\` called \`140001100\` with three arguments just before it made the hex. The third one, \`r8\`, came from \`rdi\`. By Ghidra that function is the seal, and the third argument is the key.
`,
    },
    {
      kind: 'read',
      title: 'The key, alive',
      tldr: 'Breakpoint on the seal function, run backwards once. You stand at its first instruction with the key pointer in r8 and the key still in memory.',
      body: `
\`\`\`
0:000> bc *
0:000> bp 140001100
0:000> g-
Breakpoint 0 hit
Time Travel Position: 72:1E8 [Unindexed] Index
courier64+0x1100:
00000001\`40001100 55              push    rbp
0:000> r rcx, rdx, r8
rcx=000000001e0ac6f0 rdx=000000000000002e r8=000000001e0b06c0
0:000> da @rcx
00000000\`1e0ac6f0  "drop: locker 44, north station. "
00000000\`1e0ac710  "burn this note"
0:000> db @r8 L10
00000000\`1e0b06c0  1b cd 47 89 e8 e8 b1 89-5d 19 c4 bc 32 73 60 57  ..G.....]...2s\`W
\`\`\`

Position \`72:1E8\`. Two things on the screen:

- \`da @rcx\`: the note in clear, a moment before it is sealed
- \`db @r8 L10\`: the sixteen key bytes of **this** run

That key opens the line that was printed a little later, at \`76:D69\`. Nothing was patched and no breakpoint was guessed in advance. The run was already over when you decided where to look.

You do not even need to know the function. Clear the breakpoints (\`bc *\`) and go back to the \`puts\` stop (\`!tt 76:D69\`): there the note’s address is in \`rsi\`. Ask “who wrote this byte last?” by putting a write breakpoint on it and running backwards:

\`\`\`
0:000> ba w1 @rsi
0:000> g-
Breakpoint 0 hit
Time Travel Position: 72:1F8 [Unindexed] Index
courier64+0x1136:
00000001\`40001136 4931c0          xor     r8,rax
0:000> ub @rip L2
courier64+0x112e:
00000001\`4000112e 41c1ea18        shr     r10d,18h
00000001\`40001132 46301409        xor     byte ptr [rcx+r9],r10b
\`\`\`

It lands inside the seal function, right behind the \`xor byte ptr [rcx+r9], r10b\` that sealed the first byte. That one move, memory breakpoint plus \`g-\`, is the reason people use TTD. In a live debugger “who wrote this” means restart, guess, and hope. Here it is one command.
`,
    },
    {
      kind: 'hex',
      title: 'Read the trace',
      intro: 'From the output above. Hex answers unless it says otherwise.',
      rounds: [
        { ask: 'First byte of the key in our recording?', answer: '1b', hint: 'The first byte `db @r8 L10` shows.' },
        { ask: 'The seal call returns to `1400011B8`. Which address does the `call` instruction itself have?', answer: '1400011b3', hint: 'The last line of the disassembly before the return address.' },
        { ask: 'The second argument of the seal call, `rdx`, is the length of the note. In decimal?', answer: '46', hint: '`rdx=2e`.' },
        { ask: 'A sealed line has two hex characters per byte. How many characters? Decimal.', answer: '92', hint: '46 × 2.' },
      ],
      win: 'Same numbers in your own trace, except the key, the heap addresses and the positions. Those belong to one run only.',
    },
    {
      kind: 'read',
      title: 'Ask the trace',
      tldr: 'One query lists every write to the key’s 16 bytes over the whole run: where it was born, where it died, and what the wipe destroyed.',
      body: `
Breakpoints find one moment. Queries find all of them. Go back to the seal function’s first instruction (\`!tt 72:1E8\`), where the key address is in \`r8\` (by \`72:1F8\` the seal has already reused \`r8\`):

\`\`\`
0:000> dx -g @$cursession.TTD.Memory(@r8, @r8 + 0x10, "w").Select(m => new { When = m.TimeStart, By = m.IP, Wrote = m.Value, Was = m.OverwrittenValue, Size = m.Size })
================================================================================
=           = When      = By                = Wrote         = Was     = Size   =
================================================================================
= [0x0]     - 71:A5     - 0x140001085       - 0x1b          - 0x0     - 0x1    =
= [0x1]     - 71:B4     - 0x140001085       - 0xcd          - 0x0     - 0x1    =
= [0xf]     - 71:186    - 0x140001085       - 0x57          - 0x0     - 0x1    =
= [0x10]    - 7E:1B     - 0x140001160       - 0x0           - 0x1b    - 0x1    =
= [0x11]    - 7E:1F     - 0x140001160       - 0x0           - 0xcd    - 0x1    =
= [0x20]    - 309:A2    - 0x7ff9de937f15    - 0x1e0b06c0    - 0x0     - 0x8    =
\`\`\`

(We cut the middle rows: 16 of each kind.)

Read the columns:

- rows 0 to F, written by \`140001085\`: the key being made, byte by byte, inside the function at \`140001000\`. Position \`71:…\`
- rows 10 to 1F, written by \`140001160\`: the wipe, inside \`140001150\`. Position \`7E:…\`. It **wrote** zero
- and the column \`Was\`: the value each write destroyed. \`1b\`, \`cd\`… The wipe’s own record is the key

A wipe erases memory. It cannot erase the fact that it happened, and a recording keeps what was there before. The last row is code in ntdll: the heap doing its bookkeeping in the freed block.

The same works for calls (\`TTD.Calls\`, as above) and for any address range and any mix of read, write and execute (\`"r"\`, \`"w"\`, \`"e"\`, \`"rw"\`). When you have a trace, stop single-stepping and start asking.
`,
    },
    {
      kind: 'quiz',
      title: 'What the trace holds',
      question: 'You open the same trace file tomorrow on another machine. What will the key at position `72:1E8` be?',
      options: [
        'A new one: the key depends on the clock.',
        'The same sixteen bytes. The clock values the program read are part of the recording, so the replay cannot come out differently.',
        'Zeros: the program wiped it.',
      ],
      answer: 1,
      explain: 'Replay does not run the program against the real world again. Every input the process took (time, process id, heap addresses, file contents) is in the trace, and the replay feeds them back. That is why a trace is evidence: you can mail it to someone and they will see exactly your run, bug and key included. It is also why you should think before sharing one: it contains everything the process had in memory.',
    },
    {
      kind: 'upload',
      title: 'Open your own line',
      intro: 'Record your own run and recover its key. Make a text file with two lines: the sealed line your run printed, and the 16 key bytes in hex (spaces and the dash from `db` are fine). The site opens your line with your key.',
      accept: '.txt,.log',
      check: checkCourier,
      hints: [
        'Recording needs an administrator prompt. `tttracer.exe -noUI -out C:\\traces courier64.exe`, then open the `.run` file in WinDbg.',
        '`!tt 100`, `bp 140001100`, `g-`, `db @r8 L10`. The program has no ASLR, so the address is the same for you.',
        'Key does not fit? The line and the key must be from the same run. The line in your console from the recording, not from a later start.',
        'No way to record on your machine? Use our run: the sealed line and the key are both on this page.',
      ],
      win: 'Opened. “drop: locker 44, north station. burn this note”',
    },
    {
      kind: 'quiz',
      title: 'When to record',
      question: 'Which job is TTD the wrong tool for?',
      options: [
        'A crash that happens once in fifty starts.',
        'Finding who overwrote a pointer some time before the crash.',
        'A program that runs for two hours under heavy load before the interesting part: the recording slows it by ten times or more and the trace grows by gigabytes.',
      ],
      answer: 2,
      explain: 'The price of total recall is speed and disk. Record small windows: start the recorder late, or attach to a running process just before the part you care about. And it records user mode of one process, on Windows. Inside those limits, anything that is hard because it is rare, timing-dependent or self-destroying becomes an ordinary evening.',
    },
    {
      kind: 'chat',
      title: 'Locker 44',
      lines: [
        { who: 'patchwork', text: 'the wipe function is the one that told me the key. that is almost rude.' },
        { who: 'mov_eax', text: 'every anti-forensics trick assumes time only goes one way. clear the buffer, free it, exit. in a trace all of that is just more rows.' },
        { who: 'kestrel', text: 'north station, then. and after that: Blinksoft shipped a patch for something. i want to know what they were so quiet about.' },
      ],
    },
  ],
}
