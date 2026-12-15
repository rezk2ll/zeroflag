// Act 2: obfuscation and algorithm hiding. Proof: targets/solutions/test_hideme64.py, run in the lab VM:
// keyfiles (good, other machine, other code bytes, short, no marker), the 152 pieces of obfuscation counted and removed in the
// file, the trap (the cleaned file dies, and with the trap removed it runs and never registers), the checksum (one byte
// changed, then balanced), a debugger that never stops / stops 0.3 s / only holds a hardware breakpoint, and the attach
// route with the endless loop. x64dbg's own steps (script tab, references, Attach) come from the remake and were not replayed.
import { checkHidemeKey } from '@/lib/checks'
import type { Mission } from '../types'

export const s13: Mission = {
  id: 's13',
  title: 'Hide and seek',
  target: 'HideMe 64',
  binary: 'hideme64.exe',
  extras: ['deobf40.txt'],
  minutes: 60,
  xp: 650,
  skills: ['obfuscation', 'self-modifying code', 'algorithm hiding', 'attaching', 'keyfile with code', 'keygen'],
  brief: 'Not packed. The code is all there and you still cannot read it, and the registration routine removes itself the moment it smells a debugger. The key it wants is a file with seven bytes of code in it.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Nothing to click',
      lines: [
        { who: 'kestrel', text: '**HideMe 64**. one window, one word: UNREGISTERED. no menu, no box, no button.' },
        { who: 'patchwork', text: 'the strings are right there in the file. “Thank you for registering!”, “license.key”. i made a license.key. nothing.' },
        { who: 'mov_eax', text: 'bait. nothing in the code touches those strings. the real ones are encrypted and only exist for the moment they are used. this author is not hiding the program from windows. he is hiding it from you.' },
      ],
    },
    {
      kind: 'read',
      title: 'Bytes that never run',
      tldr: 'Short jumps over two junk bytes. The CPU skips them. The disassembler does not, and swallows the real instructions.',
      body: `
Open it in x64dbg and look at \`14000161C\`:

\`\`\`
14000161C  jmp 140001620
14000161E  add dword [rbx+rdx*2+2750474], EB568481
140001629  add al, [rcx-137CB77C]
\`\`\`

Nobody writes code like that. Now read the **bytes**, following the flow like the CPU does:

\`\`\`
14000161C  EB 02       jmp +2
14000161E  81 84       never executed
140001620  53          push rbx          <- real
140001621  74 04       je +4
140001623  75 02       jne +2            one of the two always jumps
140001625  81 84       never executed
140001627  56          push rsi          <- real
\`\`\`

\`81 84\` is the start of an eleven-byte \`add\`. A disassembler that reads straight down takes those two bytes plus the next nine as one instruction, and the real \`push rbx\` vanishes inside it. The CPU never sees the junk: it jumps over it.

Three shapes in this program:

- \`EB 02 81 84\`: a jump over the two junk bytes
- \`74 04 75 02 81 84\`: \`je\` and \`jne\` back to back. One of them always goes. Together they are a jump that does not look like one.
- \`EB 01 E8\`: a jump over one byte, and that byte is \`E8\`, the opcode of \`call\`. The registration code is full of these: at \`1400017B6\` the bytes are \`EB 01 E8 53\`, and the \`push rbx\` hides inside a call that never happens.

It costs the author nothing at run time and costs you every listing.
`,
    },
    {
      kind: 'read',
      title: 'Clean it, and the trap',
      tldr: 'Three fixed patterns: a script NOPs them, 152 in all. Then the program crashes, because it was reading its own junk bytes as a number.',
      body: `
Fixed byte patterns, so a script like the one from **Layers** does the work: \`deobf40.txt\`, with the mission's files:

\`\`\`
find $pos, "740475028184", $end - $pos     // je / jne over 81 84: 6 NOPs
find $pos, "EB028184", $end - $pos         // jmp over 81 84: 4 NOPs
find $pos, "EB01E8", $end - $pos           // jmp over E8: 3 NOPs
\`\`\`

We did the same replacement on the file, from the entry point to the end of the code: **152** pieces. After that the listing reads like normal code.

And the program is dead. We ran the cleaned file: no window at all.

Look at the entry point, \`1400015F0\`, which the script did not touch:

\`\`\`
1400015F0  mov eax, [1400016C3]        ; four bytes of CODE, read as a number
1400015F6  mov ecx, eax
1400015F8  sub ecx, C0318481
1400015FE  mov edx, ecx
140001600  shl edx, 3
140001603  mov r8d, edx
140001606  add [140001613], r8d        ; added to the distance of the jmp below
140001612  jmp ...                     ; on to the C runtime
\`\`\`

At \`1400016C3\` sit the bytes \`81 84 31 C0\`: two junk bytes and an \`xor eax, eax\`. As a number: \`C0318481\`. Minus \`C0318481\` is zero, times eight is zero, and adding zero to the jump changes nothing.

After the script those four bytes are \`90 90 31 C0\`. The subtraction is no longer zero, and the jump is thrown thousands of bytes off, into the middle of some other routine.

The obfuscation is not just noise: the program **depends** on it being there. An anti-deobfuscation trap.

Once you see it, the trap is easy: the \`add\` at \`140001606\` is seven bytes (\`44 01 05 06 00 00 00\`). NOP it. We ran the cleaned file with that fix: the window is back.

Keep that cleaned copy for **reading**. It will never register, and the next step shows why.
`,
    },
    {
      kind: 'quiz',
      title: 'Why it broke',
      question: 'The script only removed bytes that are never executed. Why did the program change its behaviour?',
      options: [
        'NOPs take time to execute, and the timing check noticed.',
        'The code reads some of its own bytes as data. Never executed does not mean never used.',
        'x64dbg scripts leave breakpoints behind.',
      ],
      answer: 1,
      explain: 'Code is bytes, and bytes can be read as well as run. The entry point used four of them as a number, and a checksum further on adds up more than a thousand. Anything that reads the code will notice an edit, whether or not the edited bytes ever execute.',
    },
    {
      kind: 'read',
      title: 'The call that is not there',
      tldr: 'No useful strings, so follow the APIs: `CreateFileA` leads to the registration routine. Its one caller is replaced by jumps when the program thinks it is watched.',
      body: `
The import list gives it away: \`CreateFileA\`, \`GetFileSize\`, \`ReadFile\`, \`GetComputerNameA\`, \`GetVolumeInformationA\`. A **keyfile**, tied to the machine. And \`GetThreadContext\`, \`AddVectoredExceptionHandler\`: trouble.

In the cleaned copy, look for the calls to \`CreateFileA\`. One of them sits in a routine that starts at \`1400017B6\`, and that routine has exactly one caller:

\`\`\`
140001773  xor byte [rax], 31          ; a loop that wipes the code from 14000161C to 140001755
...
140001799  xor ecx, ecx                ; 31 C9
14000179B  jmp 14000179D               ; EB 00: a jump over zero bytes
14000179D  call 1400017B6              ; E8 14 00 00 00: the registration
\`\`\`

A jump over nothing looks like more junk. It is a switch. Start the original under the debugger, stop here, and the same bytes read:

\`\`\`
14000179B  jmp 1400017A2               ; EB 05
14000179D  jmp 1400017A2               ; EB 03 90 90 90: this was the call
\`\`\`

The registration call is gone. Not skipped by a compare you could flip: **overwritten**. The program runs on, stays UNREGISTERED, and never executes a single instruction of its check. You cannot trace a routine that is never called. This is **algorithm hiding**.

Who throws the switch? The code at \`14000161C\`, early in the program, in three ways:

**A checksum.** It adds up every byte from \`14000161C\` to \`140001AA5\` and wants the low byte of the sum to be \`AA\`. If not, the \`00\` at \`14000179C\` becomes \`05\`. A software breakpoint in that range is a \`CC\` in the sum. So is every NOP of your script. That is why the cleaned copy never registers: we ran it with a good keyfile, and the bytes read \`EB 05\`.

**Time.** The program’s TLS callback reads \`rdtsc\` before the entry point. The code here reads it again and compares the difference with \`2000000\` (33.5 million cycles, about a hundredth of a second). Too long: the call is replaced by \`EB 03 90 90 90\`.

**Hardware breakpoints.** \`GetThreadContext\`, look at the debug registers: anything set, same result.

All three measured:

- a debugger attached from the start that never stops the program: 162,180 cycles. Still registers.
- stopped at the entry point for 0.3 seconds, breakpoint removed again: 1,356,918,910 cycles. Call gone.
- one hardware breakpoint on an address that is never even reached: call gone.
- one never-executed byte changed (\`81\` → \`80\` at \`14000161E\`): \`EB 05\`. With its neighbour raised by one as well (\`84\` → \`85\`) the sum is \`AA\` again and it registers. A checksum that is a plain sum can be balanced, as in **It checks itself**.
`,
    },
    {
      kind: 'read',
      title: 'Attach late',
      tldr: 'Every check runs once, at start-up. So let the program start alone, park it in an endless loop just before the call, and attach then.',
      body: `
You could fight the three checks one by one. Or notice that they all run **once, early**. A debugger that arrives after them is never seen.

The parking spot: \`140001799\`, \`xor ecx, ecx\`, right before the switch. Two bytes, \`31 C9\`. Replace them in the file with \`EB FE\`: a jump to itself. File offset \`B99\`.

Run that copy **without** a debugger. The window comes up, UNREGISTERED, and the main thread spins in your loop. Timing was fine and no debug registers were set. We looked at the bytes of the spinning process from outside:

\`\`\`
140001799  EB FE             ; your loop
14000179B  EB 05             ; the checksum saw your two bytes
14000179D  E8 14 00 00 00    ; the call is still there
\`\`\`

The checksum noticed the patch and flipped its switch. The timing check found nothing, so the call itself survived. You are now exactly in front of it.

Attach (x64dbg: File → Attach), and put back what belongs there: \`31 C9\` at \`140001799\`, and \`EB 00\` at \`14000179B\`. From here on software breakpoints are safe: nothing checks any more. Step into the call and read the registration routine at your leisure.

We did it with a keyfile in place: attached, wrote \`31 C9 EB 00\`, detached. The window changed to “REGISTERED to: OFFBY1”.

The endless loop is an old trick and still one of the best: when a program is hostile at start-up, do not be there at start-up.
`,
    },
    {
      kind: 'read',
      title: 'A keyfile with code in it',
      tldr: 'Name, a marker, four bytes of this computer, and seven bytes that the program jumps into. Those seven must repair the program.',
      body: `
Inside \`1400017B6\`, in order:

**It breaks itself.** It installs a vectored exception handler, then writes \`C3 CC\` (\`ret\`, \`int3\`) over two bytes of its own code at \`140001A61\`. They were \`56 59\`: \`push rsi\` / \`pop rcx\`, the first two instructions of the path that sets the “REGISTERED” text.

**It reads the file.** \`hideme64.key\`, next to the exe (the name is decrypted for the moment of the call and wiped again). Under 12 bytes: over.

**The marker.** Every byte XOR \`3D\`, looking for the first that comes out as \`CC\`. So the file needs an \`F1\`. Everything before it is the name.

**The name.** Byte number i is XORed with \`5A + i\`.

**The machine.** After the marker: two bytes that must equal the 2nd and 3rd character of the computer name (\`GetComputerNameA\`), then two that must equal the 3rd and 4th byte of the volume serial number of drive C: (\`GetVolumeInformationA\`). A keyfile works on one PC. We changed one of each: UNREGISTERED.

**The code.**

\`\`\`
140001A33  cmp edx, 3C1            ; the next 7 bytes, added up
140001A41  lea rbx, [140001A61]    ; rbx -> the two bytes it destroyed
140001A5F  jmp rax                 ; rax -> those 7 bytes, in the keyfile buffer
140001A61  push rsi / pop rcx      ; (C3 CC right now)
140001A63  call 140001250          ; sets "REGISTERED to: " + name
\`\`\`

It **jumps into the keyfile**. Seven bytes of yours run as code, with \`rbx\` pointing at the damage. The only useful thing they can do is repair it and go there:

\`\`\`
66 C7 03 56 59     mov word [rbx], 5956
FF E3              jmp rbx
\`\`\`

Seven bytes. Add them up: \`3C1\`. The second algorithm hiding: the registered path does not exist in the program. Part of it is only in the key.

And if the seven bytes are wrong? We ran two sets with the right sum: one beginning with \`ud2\`, one that only does \`jmp rbx\` (into the \`C3\`). Both times the exception handler caught the fall and the program carried on, UNREGISTERED, as if nothing happened.
`,
    },
    {
      kind: 'hex',
      title: 'Build one by hand',
      intro: 'A keyfile for the name `OFFBY1`. Hex answers.',
      rounds: [
        { ask: 'The marker: which byte gives `CC` when XORed with `3D`?', answer: 'f1', hint: 'CC xor 3D.' },
        { ask: 'First name byte: `O` is `4F`. XOR with `5A`?', answer: '15', hint: '4F xor 5A.' },
        { ask: 'Second: `F` is `46`, and the key is now `5B`.', answer: '1d', hint: '46 xor 5B.' },
        { ask: 'The seven code bytes `66 C7 03 56 59 FF E3` add up to?', answer: '3c1', hint: '66 + C7 = 12D, + 03 + 56 + 59 = 1DF, + FF = 2DE, + E3.' },
        { ask: 'How many bytes of this keyfile depend on the computer name?', answer: '2', hint: 'Its 2nd and 3rd character.' },
        { ask: 'The two bytes of the endless loop you park the program in?', answer: 'ebfe', hint: 'A short jump, distance −2.' },
      ],
      win: '`15 1D 1A 1F 07 6E F1`, four bytes of your machine, `66 C7 03 56 59 FF E3`. Eighteen bytes.',
    },
    {
      kind: 'read',
      title: 'The keygen',
      tldr: 'The same two API calls the program makes, and thirty lines of Python.',
      body: `
\`\`\`python
# usage: python hideme_keyfile.py "your name" [hideme64.key]
# Writes a keyfile for HideMe 64, for THIS computer. Put it next to hideme64.exe.
import ctypes, sys

k = ctypes.windll.kernel32
name = sys.argv[1].encode('ascii')
assert 1 <= len(name) <= 40

pc = ctypes.create_string_buffer(64); n = ctypes.c_ulong(64)
k.GetComputerNameA(pc, ctypes.byref(n))                   # the same two calls the program makes
serial = ctypes.c_ulong(0)
k.GetVolumeInformationA(b'C:\\\\', None, 0, ctypes.byref(serial), None, None, None, 0)

key = bytes(c ^ ((0x5A + i) & 0xFF) for i, c in enumerate(name))   # the name: byte i xor (5A + i)
key += bytes([0xCC ^ 0x3D])                               # F1: the marker the program searches for
key += pc.value[1:3]                                      # computer name, 2nd and 3rd character
key += bytes([(serial.value >> 16) & 0xFF, serial.value >> 24])    # volume serial of C:, 3rd and 4th byte
key += bytes.fromhex('66 C7 03 56 59 FF E3')              # mov word [rbx], 5956 / jmp rbx   (sum 3C1)

out = sys.argv[2] if len(sys.argv) > 2 else 'hideme64.key'
open(out, 'wb').write(key)
print('%s: %d bytes for "%s" on %s' % (out, len(key), name.decode(), pc.value.decode()))
\`\`\`

We ran it in the lab and started the untouched program with the result next to it: “REGISTERED to: OFFBY1”. No patch, no debugger, no loader.

By hand: \`vol C:\` in a command prompt prints the serial as \`XXXX-YYYY\`. The two bytes the keyfile wants are the \`XXXX\` half, written low byte first: a serial of, say, \`6EE1-1234\` gives \`E1 6E\`.
`,
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Make a `hideme64.key` for your own name and your own PC and upload it. The uploader cannot know your computer, so it checks the shape (name, marker, lengths, the seven bytes) and your own machine checks the rest: put the file next to `hideme64.exe` and run it.',
      accept: '.key,.bin,.txt',
      check: checkHidemeKey,
      hints: [
        'Name bytes: character i XOR (5A + i). Then `F1`.',
        'Then 2 bytes of the computer name (2nd and 3rd character) and 2 bytes of the C: serial.',
        'Last: `66 C7 03 56 59 FF E3`.',
      ],
      win: 'If the window says REGISTERED to you on your own machine, you are done.',
    },
    {
      kind: 'chat',
      title: 'Showing up late',
      lines: [
        { who: 'patchwork', text: 'REGISTERED to: patchwork. on my box only. made my own key, did not touch a byte of the exe.' },
        { who: 'mov_eax', text: 'that is this act so far in one target. the code lied to the disassembler, the program lied to the debugger, and the last piece of the algorithm was never in the binary at all. you got in by reading what it imports and by showing up late.' },
        { who: 'kestrel', text: 'two more from Blinksoft, then the tools change. the work stays the same: find out what it assumes about you, and stop being that.' },
      ],
    },
  ],
}
