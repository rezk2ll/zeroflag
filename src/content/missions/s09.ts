// Act 2: integrity checks. Every layer and every way past it was run on the real target in the lab VM by
// targets/solutions/test_spyguard64.py: the trial, the doubled FPU routine, Error 0x2A, Error 0x1F, the silent grey-out,
// five patches, a loader, the re-seal (targets/tools/spyguard_reseal.py) and the forged file (targets/tools/crcforge.py).
import { checkSpyguard } from '@/lib/checks'
import type { Mission } from '../types'

export const s09: Mission = {
  id: 's09',
  title: 'It checks itself',
  target: 'SpyGuard 64',
  binary: 'spyguard64.exe',
  extras: ['loader64.exe'],
  minutes: 60,
  xp: 550,
  skills: ['integrity checks', 'CRC32', 'x87 FPU', 'loader vs patcher', 'checksum forging'],
  brief: 'Change one byte of this file and it refuses to start. Get past that and it breaks itself quietly a second later. Four ways through, the last one without touching a single check.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Damaged',
      lines: [
        { who: 'kestrel', text: '**SpyGuard 64**. 14-day trial, no serial box anywhere. so the job is the trial itself.' },
        { who: 'patchwork', text: 'i did it already. two bytes. saved the file, started it: “Error 0x1F: SpyGuard 64 is damaged. Please reinstall it.”' },
        { who: 'mov_eax', text: 'it reads its own file from disk and checksums it. and when you kill that check, wait before you call it done. there is a second one, and that one does not say anything.' },
      ],
    },
    {
      kind: 'read',
      title: 'The trial, without waiting',
      tldr: 'The first-run day sits in `spyguard.ini`. Lower the number and the program thinks days have passed.',
      body: `
Run \`spyguard64.exe\` in a folder of its own. A nag: **“Thank you for trying SpyGuard 64! Your trial subscription ends in 14 days.”** Then a window with three buttons. **Help** → **About** says “Subscription service: 14 days left”.

Next to the exe there is now \`spyguard.ini\`:

\`\`\`
[Trial]
FirstDay=155565
\`\`\`

That is the day of the first start, counted in days since 1 January 1601 (how Windows counts time). Your number will be different. Leave your clock alone: subtract 2 from the number and save. Now two days have passed for SpyGuard, and both the nag and the About box say **12 days**. Subtract 20: “Your SpyGuard 64 trial subscription has expired.” and it quits.

Set it to 2 days used while you work. A 12 (hex \`C\`) in a register is easy to spot. A 0 could be anything.
`,
    },
    {
      kind: 'read',
      title: 'It hangs on you',
      tldr: 'Under a debugger, opening the About box freezes the program: `IsDebuggerPresent`, then `Sleep` in an endless loop.',
      body: `
The About line is built from the string “Subscription service: %d days left”. Find it in x64dbg’s string references and you are in the routine that fills the About box, at \`140002140\`. Breakpoint there, open About, step with \`F8\`:

- \`140002158\` \`call 140002250\`

and the program is gone. No crash, no message. It hangs for ever. Restart and step **into** that call:

- \`14000225B\` \`call [IsDebuggerPresent]\`
- \`140002261\` \`test eax, eax\`
- \`140002263\` \`je 140002279\`: no debugger → return
- \`140002270\` \`mov ecx, 64\`
- \`140002275\` \`call rsi\`: \`Sleep(100)\`
- \`140002277\` \`jmp 140002270\`: for ever

An author’s trick. A normal user never sees it. You have the answers from **Debugger detected**: hide the debugger (ScyllaHide, or \`hide\` in the command bar), or fill the \`call\` at \`140002158\` with NOPs for this session. That patch is for you only and does not go into the release.
`,
    },
    {
      kind: 'read',
      title: 'Counted twice',
      tldr: 'Two copies of the same routine compute the days left. The About box compares the answers and calls the file damaged when they differ.',
      body: `
Right after the trick:

- \`14000215D\` \`call 140001030\`: days left → \`eax\` = C
- \`140002162\` \`mov edi, eax\`
- \`140002164\` \`call 140001060\`: days left, again → \`eax\` = C
- \`140002169\` \`test edi, edi\` / \`jle\`: none left → expired
- \`14000216D\` \`test eax, eax\` / \`jle\`: none left by the second count → expired
- \`140002171\` \`cmp edi, eax\`
- \`140002173\` \`jne 14000220C\`: the two differ → **“Error 0x2A: SpyGuard 64 is damaged.”**

The second routine is the first one copied to another address. Patch one and leave the other, and the program has proof of tampering. We did that with 2 days used: the nag says 14 days, and About ends in Error 0x2A.

The start-up code uses the first routine as well:

- \`14000117B\` \`call 140001030\`
- \`140001180\` \`test eax, eax\`
- \`140001182\` \`jle 14000135F\`: expired → message, quit
- \`140001188\` \`cmp dword [140015048], 0\`: subscribed? (nothing ever sets it)
- \`14000118F\` \`jne 1400011C0\`: yes → skip the nag
- \`1400011BA\` \`call [MessageBoxA]\`: the nag
- \`1400011C0\` \`call 1400013A0\`: remember this call
`,
    },
    {
      kind: 'read',
      title: 'Inside: the FPU',
      tldr: 'The days are computed on the x87 floating point stack. One two-byte instruction does the subtraction.',
      body: `
Step into \`140001030\`:

- \`140001034\` \`call 140001090\`: days used, as a floating point number
- \`14000103F\` \`fld qword [rsp+28]\`: push it. ST0 = 2.0
- \`140001043\` \`fld qword [140015000]\`: push 14.0. ST0 = 14.0, ST1 = 2.0
- \`140001049\` \`fsubrp st1, st0\`: ST1 = ST0 − ST1 = 12.0, then pop
- \`14000104B\` \`call 140001000\`: ST0 → whole number in \`eax\`

Instructions that start with **f** belong to the **x87 FPU**, the processor’s old floating point unit. Compilers use SSE for floating point today, and you still meet x87 in Delphi programs, in old code, and in protections that like it because fewer people read it.

It has eight registers that work as a **stack**:

- \`ST0\` is the top, \`ST1\` the one under it, down to \`ST7\`
- \`fld\` pushes a number: the old ST0 becomes ST1
- instructions ending in **p** pop when they are done: ST1 becomes ST0
- you load the numbers first and give the operation after: “14, 2, subtract”

The ones you meet most: \`fld\` / \`fild\` (push a float / an integer), \`fadd\` \`fsub\` \`fmul\` \`fdiv\` (with **r**: operands swapped, with **p**: and pop), \`fstp\` (store ST0 somewhere and pop), \`fistp\` (store as integer and pop). In x64dbg the registers pane has an x87 part further down. Watch it while you step.

So \`fsubrp st1, st0\`, bytes \`DE E1\`, is the whole trial: 14 minus used. Two same-size replacements:

- \`faddp st1, st0\` (\`DE C1\`): 14 **plus** used. Never expires, and the number grows.
- \`fstp st1\` (\`DD D9\`): store ST0 (the 14.0) into ST1 and pop. Always 14.

Both keep the FPU stack exactly as deep as before. A \`mov eax, E\` over the following \`call\` would work for the result and leave one value behind on the FPU stack every time. After eight calls the stack is full and the next \`fld\` produces garbage.

The same instruction sits at \`140001079\` in the twin. And the nag: \`14000118F\` \`75 2F\` → \`EB 2F\`.
`,
    },
    {
      kind: 'hex',
      title: 'Sums for later',
      intro: 'The first two answers in decimal. Then: how much does each patch change the **sum of all bytes** in the code? Decimal, with a minus sign where needed. You will need these numbers.',
      rounds: [
        { ask: '14-day trial, 2 days used. What does the original `fsubrp` leave in ST0?', answer: '12', hint: 'ST0 − ST1 with ST0 = 14 and ST1 = 2.' },
        { ask: 'With `faddp` in both routines and 5 days used, what does About say?', answer: '19', hint: '14 + 5. We ran it: “19 days left”.' },
        { ask: '`DE E1` → `DD D9`: change of the byte sum?', answer: '-9', hint: 'DD − DE = −1, D9 − E1 = −8.' },
        { ask: '`75 2F` → `EB 2F`: change of the byte sum?', answer: '118', hint: 'EB − 75 = 76 hex.' },
        { ask: 'Both FPU patches and the nag patch together?', answer: '100', hint: '−9 − 9 + 118.' },
        { ask: 'To cancel that, a byte `84` somewhere in the code must become which byte? (hex)', answer: '20', hint: '84 hex is 132. 132 − 100 = 32.' },
      ],
      win: 'Three patches, plus 100 on the byte sum. Keep that.',
    },
    {
      kind: 'read',
      title: 'The loud check',
      tldr: 'Save the three patches and the file reports itself damaged: a CRC32 over the whole file, compared with a value stored inside it.',
      body: `
Patch \`140001049\`, \`140001079\` and \`14000118F\`, save the file (\`Ctrl+P\` → Patch File), set \`FirstDay\` back by 20, start it:

**“Error 0x1F: SpyGuard 64 is damaged. Please reinstall it.”** and it quits.

Break on \`MessageBoxA\` in the patched file and look where the call came from: \`14000151F\`, inside the routine at \`1400013A0\`. That is the \`call\` right behind the nag. It:

- opens its **own file** (\`GetModuleFileNameA\`, \`CreateFileA\`, \`ReadFile\`)
- runs every byte through a loop with the constant \`EDB88320\`
- \`1400014C1\` \`xor r8d, [140015010]\` and \`1400014CC\` \`jne 1400014ED\` → Error 0x1F

\`EDB88320\` is the fingerprint of **CRC32**. Search a binary for that constant (or for the 1 KB table built from it) and you have found its checksum code. A CRC is 32 bits computed from all the data: change any byte and it comes out different.

The expected value is stored in the file itself, in \`.data\` at \`140015010\` (file offset \`13410\`), right behind the marker text \`LENACRC1\`. A value inside the file it protects: while reading, the routine looks for the marker and counts the four bytes after it as zeros.

This check is thorough. We changed one letter of “This program cannot be run in DOS mode” in the file header, a text nothing ever reads: Error 0x1F.

The obvious fix is the oldest one: \`1400014CC\` \`75 1F\` → \`90 90\`.
`,
    },
    {
      kind: 'read',
      title: 'The silent check',
      tldr: 'With the CRC patched it starts clean. A second and a half later all three buttons go grey, with no message. A second checksum on a timer.',
      body: `
Four patches now. No nag, no error, 14 days. Ship it?

Leave the window open for two seconds. **Scan now, Update and Quarantine go grey.** No box, no sound. A user thinks the program is broken, and a cracker who only tests the start never sees it. This is the nastiest kind of check, and it is why you test a release by using it.

Two ways to find something that makes no noise:

**Who greys the buttons?** A button is disabled with \`EnableWindow(button, FALSE)\`. Break on \`EnableWindow\`, run, wait. It stops with \`edx\` = 0, and the caller is at \`140001751\`.

**Who reads the file?** A program that checks its file has to open it. Break on \`CreateFileA\`: once at start-up for the CRC, and once more a second and a half later, from the same small file-reading routine at \`140001780\`.

Both lead here, in the window procedure:

- \`1400016A1\` \`cmp edx, 113\`: a timer message
- \`1400016EA\` \`call [KillTimer]\`: it only fires once
- \`1400016F0\` \`call 140002280\`: check the file again
- \`1400016F5\` \`test eax, eax\`
- \`1400016F7\` \`jne 14000175B\`: fine → leave the buttons alone
- below: \`EnableWindow(button, FALSE)\` for every button

\`140002280\` adds up all bytes of \`.text\` as they are in the file, a plain **byte sum**, and compares it with a second stored value at \`140015014\`, next to the CRC. Fifth patch: \`1400016F7\` \`75 62\` → \`EB 62\`.

Five patches: no nag, no error, 14 days, working buttons, however old the trial. That is **way one**, the patcher’s way.
`,
    },
    {
      kind: 'quiz',
      title: 'Why did the loader have it easy',
      question: 'A loader with only the three trial patches works: no Error 0x1F, no grey buttons. Why do the two checks stay quiet?',
      options: [
        'A loader runs the program with higher privileges, so the checks are skipped.',
        'Both checks read the file on disk, and the loader never changes the file. Only memory is patched.',
        'The loader removes the timer before it fires.',
      ],
      answer: 1,
      explain: 'The file is the vendor’s, byte for byte, so its CRC and its byte sum are the expected ones. A check that checksums the code in memory would catch a loader too. Then the loader has to patch that check as well, or wait until it has run.',
    },
    {
      kind: 'read',
      title: 'Way two: a loader',
      tldr: 'Three patches in memory, file untouched. Hold the program on its entry point so the patches are in before the first instruction.',
      body: `
\`loader.ini\` next to \`loader64.exe\` and the **original** \`spyguard64.exe\`:

\`\`\`
[Loader]
Target=spyguard64.exe
Hold=140002470
HoldBytes=55 48 89 E5 48
Address1=140001049
Expect1=DE E1
Patch1=DD D9
Address2=140001079
Expect2=DE E1
Patch2=DD D9
Address3=14000118F
Expect3=75 2F
Patch3=EB 2F
\`\`\`

This program is not packed, so there is no stub to hold. \`140002470\` is its own entry point: the loader starts it suspended, parks it there, patches, lets go. The days are asked for in the first milliseconds of start-up, so this is a race again. In our five runs without \`Hold\` the loader happened to win all five. In **Phone home** it lost all five. Do not ship a coin toss.

We ran the ini above with the trial 20 days over: no nag, no error, 14 days, buttons work.

Three patches, and you never had to find either check. The price: a second program next to the exe, for ever.
`,
    },
    {
      kind: 'read',
      title: 'Way three: re-seal it',
      tldr: 'The expected checksums are in the file. Patch what you want, then compute both values again and write them in.',
      body: `
A check that compares against a value stored in the same file is a lock with the key taped to the door. You do not need to patch the compare. Give it the answer it wants.

After the three trial patches, recompute both stored values:

\`\`\`python
import struct, sys, zlib

f = bytearray(open(sys.argv[1], 'rb').read())
seal = f.index(b'LENACRC1') + 8                           # the stored CRC, and right after it the stored sum
pe = struct.unpack_from('<I', f, 0x3C)[0]
text = pe + 24 + struct.unpack_from('<H', f, pe + 20)[0]  # the first section header is .text
size, raw = struct.unpack_from('<II', f, text + 16)       # SizeOfRawData, PointerToRawData
struct.pack_into('<I', f, seal + 4, sum(f[raw:raw + size]) & 0xFFFFFFFF)
f[seal:seal + 4] = bytes(4)                               # the check counts its own four bytes as zero
struct.pack_into('<I', f, seal, zlib.crc32(f))
open(sys.argv[1], 'wb').write(f)
print('sealed: crc %08X, sum %08X' % struct.unpack_from('<II', f, seal))
\`\`\`

The order matters: the sum first, because the stored sum is itself part of what the CRC covers.

We ran it on the file with three patches. It printed \`sealed: crc D93227A6, sum 005A8E83\` (the original has \`7F99C1D2\` and \`005A8E1F\`: the sum went up by 64 hex, your 100). The file starts clean and the buttons stay on.

This is why a serious protection never stores a bare checksum. It stores a **signature**: the checksum encrypted with a private key that is not in the file. Then you can still compute the new checksum, and you cannot seal it.
`,
    },
    {
      kind: 'read',
      title: 'Way four: forge it',
      tldr: 'Leave the checks and the stored values alone. Change five spare bytes so that both checksums come out exactly as before.',
      body: `
The last way touches no check and no stored value. Both checksums still run, still compare, and still say “unchanged”, on a file you changed.

**The byte sum** is easy. Your three patches add 100. Take 100 away somewhere that never runs. Compilers pad the gap between two functions with filler, and right behind the \`ret\` at \`140001054\` there is an 11-byte one: \`66 2E 0F 1F 84 00 00 00 00 00 90\`. The \`84\` is at \`140001059\`. Make it \`20\`. Sum balanced.

We ran that file: the silent check is satisfied, and the CRC of course is not. Error 0x1F.

**The CRC** looks impossible and is not. CRC32 is not cryptography. It is arithmetic that can be run **backwards**: for any file and any four bytes of it you are free to choose, you can compute what those four bytes must be to make the CRC come out as any value you like. Take the CRC state just before your four bytes (computed forwards), take the state it must have just after them (computed backwards from the wanted result), and the four bytes are the difference.

\`\`\`python
# usage: python crcforge.py file.exe OFFSET WANTED_CRC
# Overwrites four bytes at OFFSET (hex) so that the CRC32 of the whole file becomes WANTED_CRC (hex).
import sys, zlib

T = []
for n in range(256):
    c = n
    for _ in range(8): c = (c >> 1) ^ (0xEDB88320 if c & 1 else 0)
    T.append(c)
TOP = {T[i] >> 24: i for i in range(256)}                 # every table entry has a different top byte

def back(state, byte):
    """the CRC state before this byte was fed in"""
    i = TOP[state >> 24]
    return ((state ^ T[i]) << 8 | (i ^ byte)) & 0xFFFFFFFF

def forge(data, pos, want):
    a = zlib.crc32(data[:pos]) ^ 0xFFFFFFFF               # state when the four bytes are reached
    b = want ^ 0xFFFFFFFF                                 # state the CRC must end in
    for byte in reversed(data[pos + 4:]): b = back(b, byte)   # ...walked backwards to just after them
    for _ in range(4): b = back(b, 0)
    return (a ^ b).to_bytes(4, 'little')

if __name__ == '__main__':
    path, pos, want = sys.argv[1], int(sys.argv[2], 16), int(sys.argv[3], 16)
    f = bytearray(open(path, 'rb').read())
    seal = f.find(b'LENACRC1')
    if seal >= 0: keep = bytes(f[seal + 8:seal + 12]); f[seal + 8:seal + 12] = bytes(4)   # SpyGuard counts its stored CRC as zero
    f[pos:pos + 4] = forge(bytes(f), pos, want)
    assert zlib.crc32(f) == want
    if seal >= 0: f[seal + 8:seal + 12] = keep
    open(path, 'wb').write(f)
    print('bytes at %X are now %s' % (pos, f[pos:pos + 4].hex(' ').upper()))
\`\`\`

The four bytes must sit **outside** \`.text\`, or they would upset the sum you just balanced. The DOS message in the header is perfect: file offset \`60\` is in the middle of “This program cannot be run in DOS mode”.

\`python crcforge.py spyguard64.exe 60 7F99C1D2\`

It printed \`bytes at 60 are now A0 84 AF 78\`. Ten bytes differ from the vendor’s file: five of patch, one to balance, four forged. Both checks run and pass. Trial 20 days over: no nag, 14 days, buttons on.

Any check built on CRC, Adler or a plain sum falls to this. A cryptographic hash (SHA-256) does not: nobody can run that backwards. Then you are back to way one or way three, and that is what the vendor wanted to force.
`,
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Upload a `spyguard64.exe` that never expires, shows no nag, starts without Error 0x1F and keeps its buttons. Any of the four ways: five patches, a `loader.ini`, a re-sealed file, or a forged one. The uploader computes both checksums of your file the way the program does.',
      accept: '.exe,.ini,.txt',
      check: checkSpyguard,
      hints: [
        'Trial: `DD D9` at `140001049` and at `140001079`. Nag: `EB 2F` at `14000118F`.',
        'Then the checks, if you patch the file: `90 90` at `1400014CC` and `EB 62` at `1400016F7`. Or run the re-seal script on the file with three patches.',
        'Forged: `140001059` becomes `20`, then `python crcforge.py spyguard64.exe 60 7F99C1D2`.',
      ],
      win: 'Run it and leave the window open for five seconds. Buttons still there. That is the test that matters.',
    },
    {
      kind: 'chat',
      title: 'Four ways',
      lines: [
        { who: 'patchwork', text: 'left it open for a minute this time. buttons stay. released.' },
        { who: 'mov_eax', text: 'patch the check, avoid the check, feed the check, fool the check. every integrity scheme you meet from here is one of those four with more layers. the forged one is my favourite. the program checks itself twice and tells you it is fine.' },
        { who: 'kestrel', text: 'these checks read the file. the ones in act 4 read memory, and they checksum each other. you have the idea now.' },
      ],
    },
  ],
}
