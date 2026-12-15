// Act 2: inline patching inside polymorphic code. Proof: targets/solutions/test_buttonsmith64.py, run in the lab VM:
// keys from the keygen, the half-right key that ends the program, the changed byte, both loops and the wipe watched from a
// debugger, the missed breakpoint at the OEP, the patches in memory, and the inline written by the protector's own loop
// (targets/tools/buttonsmith_inline.py). The x64dbg way of turning the loop around (assembling over it) is described from
// the loop's arithmetic, which the tests check; the clicks in x64dbg's window were not replayed.
import { buttonsmithKey, checkButtonsmith } from '@/lib/checks'
import type { Mission } from '../types'

export const s10: Mission = {
  id: 's10',
  title: 'Polymorphic',
  target: 'ButtonSmith 64',
  binary: 'buttonsmith64.exe',
  minutes: 60,
  xp: 600,
  skills: ['polymorphic decryptors', 'inline patching', 'exception as a jump', 'CRC', 'keygen'],
  brief: 'A stub that decrypts itself in two layers, wipes itself and reaches the program through a crash. Make its own decryptor write your patch.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'No dump',
      lines: [
        { who: 'kestrel', text: '**ButtonSmith 64**. three of six styles locked. no serial box: it wants a key file we do not have.' },
        { who: 'patchwork', text: 'it is my new protector on top. the loop that decrypts the stub is generated from a seed. new seed, new loop, new bytes. no signature to search for.' },
        { who: 'mov_eax', text: 'and no dump this time. the release is the protected file with a few bytes changed. the fun part: those bytes get decrypted by the stub before they run, so you do not write code. you write what becomes code.' },
      ],
    },
    {
      kind: 'read',
      title: 'What it does',
      tldr: 'Trial: Glass, Neon and Chrome are locked. A registered user has a `buttonsmith.key` next to the exe.',
      body: `
Run \`buttonsmith64.exe\` in its own folder. Title **ButtonSmith 64 - Trial**. Pick “Rounded”, press **Make**: “Made the button "Click me" in the Rounded style.” Pick “Neon”: **“This style is locked in the trial version. Please register ButtonSmith 64 to use all six styles.”** About says “Trial version”.

The entry point is \`140019000\`, in the last section, \`.lena\`. Packed. Change any byte of the file with a hex editor and it answers **“Protection error: this file has been changed or damaged.”** and does not start. So it also checks itself, like SpyGuard in **It checks itself**.

The plan: understand the stub, find the OEP, crack the program in memory, then make the patch stick.
`,
    },
    {
      kind: 'read',
      title: 'The first loop',
      tldr: 'A generated loop decrypts the rest of the stub, 1581 bytes, with the loop counter mixed into every byte. Software breakpoints inside that area destroy it.',
      body: `
At the entry point:

\`\`\`
140019000  cld
140019001  lea rsi, [14001902B]
140019008  mov rdi, rsi
14001900B  mov ecx, 1581
140019010  lodsb                ; al = next byte
140019011  xor al, C1
140019013  nop
140019014  sub al, C0
140019016  stc
140019017  xor al, DE
140019019  sub al, 4A
14001901B  cmc
14001901C  xor al, cl
14001901E  clc
14001901F  rol al, 3
140019022  ror al, 1
140019025  cmc
140019026  not al
140019028  stosb                ; write it back
140019029  loop 140019010
\`\`\`

\`lodsb\` reads a byte, eight operations change it, \`stosb\` writes it back to the same place. \`ecx\` counts down from \`1581\`: everything from \`14001902B\` to the end of the section.

\`nop\`, \`stc\`, \`cmc\` and \`clc\` do nothing for the result. They are **junk**, there to make two builds look different. A different seed gives other operations, other constants, other junk. This is what **polymorphic** means: the same job, never the same bytes. You cannot recognise it. You have to read the one in front of you.

One operation matters more than the rest: \`xor al, cl\`. The low byte of the **counter** goes into every byte, so the same plain byte encrypts differently at every address.

Now try a normal breakpoint (\`F2\`) at \`14001902B\`, the first address after the loop. \`F2\` writes an \`int3\` (\`CC\`) into the code. The loop decrypts that \`CC\` along with everything else into some other byte: your breakpoint is gone and the real instruction is destroyed. Never set a software breakpoint in code that is still going to be decrypted. Use a **hardware** breakpoint (it lives in the CPU’s debug registers and touches no byte). With one on execution at \`14001902B\` you stop on decrypted code:

- \`14001902B\` \`sub rsp, 28\`
- \`14001902F\` \`call 1400190F0\`: the main part of the stub
`,
    },
    {
      kind: 'read',
      title: 'The second loop, the wipe, the crash',
      tldr: 'A second loop decrypts the end of the stub. That end installs an exception handler, zeroes the whole stub and jumps into the zeros. The handler turns the crash into the jump to the OEP.',
      body: `
The \`call 1400190F0\` does the work you know from **Rebuild the imports**: decrypt \`.text\`, fill the import table, check the file. Then, from \`140019038\`:

- \`140019038\` \`lea rsi, [140019060]\`
- \`140019042\` \`mov ecx, 8D\`
- a second loop, with a different set of operations, over the next 8D bytes

Those bytes were already decrypted once by the first loop, and are now decrypted **again**. We put a hardware write breakpoint on \`1400190A6\`: it is written twice, first by the loop ending at \`140019029\`, then by the one ending at \`14001905E\`.

What comes out:

- \`140019064\` \`lea rdx, [1400190AB]\` → \`AddVectoredExceptionHandler(1, handler)\`
- \`14001907C\` a loop that writes zeros from \`140019000\` up to \`140019060\`: both loops are gone
- \`140019091\` a loop that writes zeros from \`1400190F0\` to the end: the stub is gone
- \`1400190A6\` \`jmp 14001902B\`: into the zeros

\`00 00\` is \`add [rax], al\`, and \`rax\` is 0: an **access violation**. Windows calls the handler at \`1400190AB\`. It checks that the crash is an access violation inside \`.lena\`, then:

- \`1400190D6\` \`lea rdx, [1400017F0]\`
- \`1400190DD\` \`mov [rax+F8], rdx\`: the saved RIP in the thread’s context
- \`1400190E4\` \`mov eax, FFFFFFFF\`: “continue”

Windows resumes the thread with the changed context. The program is now running at \`1400017F0\`, **the OEP**, and nothing in the code ever jumped there. An exception used as a jump. In x64dbg, pass the exception to the program with \`Shift+F9\`.

**One trap, measured.** A hardware breakpoint on execution exactly at \`1400017F0\` did not fire in our own small debugger: the program just ran. The same breakpoint one instruction later, at \`1400017F1\`, fired every time. The CPU marks the context of a faulting instruction with the **resume flag**, which means “skip instruction breakpoints for the next instruction”, and the handler changed only RIP. If your breakpoint at the OEP is ignored, that is why. Put it on the second instruction, or use a memory breakpoint on the \`.text\` section.

At the OEP we looked at the stub: from \`140019000\` to \`14001905F\` and from \`1400190F0\` on, all zeros. Only the bytes from \`140019060\` are left: the wipe and the handler.
`,
    },
    {
      kind: 'read',
      title: 'The two locks',
      tldr: 'A “registered” flag that starts at 0, and a second check that ends the program without a word when the flag is 1 and the key is not right.',
      body: `
At the OEP the program is all there. Find “This style is locked” in the string references. Above the one place that uses it:

- \`140001648\` \`call 1400011B0\`
- \`14000164D\` \`test al, al\`
- \`14000164F\` \`je 140001708\`: 0 → locked

\`1400011B0\` is called from four places: title, styles, About, start-up. Inside:

- \`1400011C7\` \`mov byte [rbp+37], 0\`: start unregistered
- \`140001235\` \`call 140001730\`: check name and code from the key file
- \`14000123C\` \`je 140001242\`
- \`14000123E\` \`mov byte [rbp+37], 1\`: good key
- \`140001242\` \`movzx eax, byte [rbp+37]\`

Classic. Make it start at 1: the \`00\` at \`1400011CA\` becomes \`01\`. One byte, and all four callers are happy.

We did that in memory and let it run. **No window. No message. The process is just gone.**

Breakpoint on \`ExitProcess\` and walk back up the stack. In the start-up code:

- \`14000101C\` \`call 1400011B0\`: registered?
- \`140001023\` \`je 14000102A\`: no → go on as a trial
- \`140001025\` \`call 140001260\`: yes → **check again**, differently

\`140001260\` reads the key file once more and compares a part of the code that the first check never looked at. Wrong, or no key at all: \`ExitProcess(0)\`. A trial user never runs this. Only someone the program believes is registered does. It is a trap built for exactly your patch.

Second patch: \`140001023\` \`74\` → \`EB\`. Both in memory at the OEP: title **ButtonSmith 64**, Neon works, About says “Registered version. Thank you!”
`,
    },
    {
      kind: 'quiz',
      title: 'Where does the inline go',
      question: 'The usual inline: bend the stub’s jump to the OEP so it runs your patch code first. Why is that a bad place here?',
      options: [
        'The jump at 1400190A6 goes through two different decryption loops, and then never really runs: it lands in wiped code and the handler does the jumping.',
        'The jump is protected by the CRC and the other bytes are not.',
        'A `jmp` cannot be patched while a vectored exception handler is installed.',
      ],
      answer: 0,
      explain: 'Whatever you write there in the file is changed twice before it runs, and the real jump to the OEP is a number inside the exception handler. There is a much better place.',
    },
    {
      kind: 'read',
      title: 'Let the stub do it',
      tldr: 'Put the inline at 140019038, where the second loop starts. The program is unpacked by then, and that address is decrypted only once.',
      body: `
Look at the order of things:

- the first loop decrypts the stub
- \`call 1400190F0\`: the program is decrypted, imports filled, the file checked
- \`140019038\`: the second loop, then the wipe, the crash, the handler → OEP

When the stub reaches \`140019038\`, the program is complete in memory. Everything after that only exists to hide the way to the OEP. So we do not need any of it. At \`140019038\`, instead of the second loop:

\`\`\`
140019038  mov byte [1400011CA], 1     ; C6 05 8B 81 FE FF 01
14001903F  mov byte [140001023], EB    ; C6 05 DD 7F FE FF EB
140019046  jmp 1400017F0               ; E9 A5 87 FE FF
\`\`\`

19 bytes. Patch, patch, jump to the OEP. No second loop, no wipe, no exception. (\`.text\` is still writable at that moment: the stub itself just wrote all of it.)

We ran this first in memory: stop at \`140019038\` with a hardware breakpoint, assemble the three lines over the loop, run. Registered.

And \`140019038\` is decrypted by the **first loop only**. So the task is: which 19 bytes must be in the file so that the first loop turns them into these 19?
`,
    },
    {
      kind: 'hex',
      title: 'Backwards, by hand',
      intro: 'Decrypting is: `xor C1`, `sub C0`, `xor DE`, `sub 4A`, `xor cl`, `rol 3`, `ror 1`, `not`. Encrypting is every step undone, last one first: `not`, `rol 1`, `ror 3`, `xor cl`, `add 4A`, `xor DE`, `add C0`, `xor C1`. Do the first byte of the inline, `C6`, yourself. Hex answers.',
      rounds: [
        { ask: 'The counter starts at `1581` for the byte at `14001902B` and drops by one per byte. What is `cl` when the loop reaches `140019038`?', answer: '74', hint: '38 − 2B = D bytes later. 1581 − D = 1574. `cl` is the low byte.' },
        { ask: '`not` of `C6`?', answer: '39', hint: 'FF − C6.' },
        { ask: '`rol 1` of `39` (rotate left one bit)?', answer: '72', hint: '0011 1001 → 0111 0010.' },
        { ask: '`ror 3` of `72` (rotate right three bits)?', answer: '4e', hint: '0111 0010 → the low three bits 010 move to the top: 0100 1110.' },
        { ask: 'Then `xor 74` (3A), `add 4A` (84), `xor DE` (5A), `add C0` (1A, the carry drops out), and `xor C1`. The byte for the file?', answer: 'db', hint: '1A xor C1.' },
      ],
      win: '`DB` in the file becomes `C6` in memory. Eighteen more, each with its own `cl`. Time for a machine.',
    },
    {
      kind: 'read',
      title: 'Two ways to get the bytes',
      tldr: 'Turn the loop around in the debugger and let it encrypt your code in place, or do the same arithmetic in a script.',
      body: `
**In the debugger.** The loop is right there, with the right counter for every address. Make it run backwards:

- restart, you are at the entry point, nothing has run
- assemble the eight opposite operations over \`140019011\` to \`140019027\`: \`not al\`, \`rol al, 1\`, \`ror al, 3\`, \`xor al, cl\`, \`add al, 4A\`, \`xor al, DE\`, \`add al, C0\`, \`xor al, C1\`, and fill the rest with \`nop\` so that \`stosb\` and \`loop\` stay where they are
- assemble the three plain lines of the inline at \`140019038\`
- hardware breakpoint at \`14001902B\`, run

The loop has now **encrypted** everything. The stub is garbage, and at \`140019038\` stand the 19 bytes you need. Copy them out, restart, paste them into the fresh code, patch the file.

**In a script.** The same arithmetic, and it brings the file’s checksum up to date as well (next step):

\`\`\`python
# usage: python buttonsmith_inline.py buttonsmith64.exe out.exe
# Makes the protector write an inline patch for us: the bytes we put in the file are the ones its own
# first loop decrypts into our code. Then the CRC at the end of the file is brought up to date.
import struct, sys, zlib

START, COUNT = 0x14001902B, 0x1581            # lea rsi, [14001902B] / mov ecx, 1581
LENA_VA, LENA_RAW = 0x140019000, None         # the stub's section; its file offset is read from the header

def loop1(x, cl):
    """the eight operations of the first loop, in the order the stub runs them"""
    x ^= 0xC1
    x = (x - 0xC0) & 0xFF
    x ^= 0xDE
    x = (x - 0x4A) & 0xFF
    x ^= cl
    x = ((x << 3) | (x >> 5)) & 0xFF          # rol al, 3
    x = ((x >> 1) | (x << 7)) & 0xFF          # ror al, 1
    return x ^ 0xFF                           # not al

def encrypt(va, plain):
    """the file bytes that the loop turns into the wanted bytes at address va"""
    out = bytearray()
    for i, want in enumerate(plain):
        cl = (COUNT - (va + i - START)) & 0xFF            # what the counter's low byte is when the loop gets here
        out.append(next(x for x in range(256) if loop1(x, cl) == want))
    return bytes(out)

def mov_byte(at, target, value):              # mov byte [target], value   (C6 05 distance value, 7 bytes)
    return b'\\xC6\\x05' + struct.pack('<i', target - (at + 7)) + bytes([value])

f = bytearray(open(sys.argv[1], 'rb').read())
pe = struct.unpack_from('<I', f, 0x3C)[0]
last = pe + 24 + struct.unpack_from('<H', f, pe + 20)[0] + 40 * (struct.unpack_from('<H', f, pe + 6)[0] - 1)
assert 0x140000000 + struct.unpack_from('<I', f, last + 12)[0] == LENA_VA
LENA_RAW = struct.unpack_from('<I', f, last + 20)[0]

AT = 0x140019038                              # where the second loop was: the program is unpacked when we get here
inline = mov_byte(AT, 0x1400011CA, 0x01)      # start registered
inline += mov_byte(AT + 7, 0x140001023, 0xEB) # skip the double check
inline += b'\\xE9' + struct.pack('<i', 0x1400017F0 - (AT + 19))   # jmp OEP
o = LENA_RAW + AT - LENA_VA
f[o:o + len(inline)] = encrypt(AT, inline)
print('inline  ', inline.hex(' ').upper())
print('in file ', bytes(f[o:o + len(inline)]).hex(' ').upper())

f[-4:] = struct.pack('<I', zlib.crc32(bytes(f[:-4])))   # the stub compares the file's CRC32 with its last four bytes
open(sys.argv[2], 'wb').write(f)
\`\`\`

The script does not invert anything. For every position it tries all 256 values and keeps the one the loop turns into the wanted byte. Slow and lazy and always right, and when the next build has another loop you only retype \`loop1\`.

It printed:

\`\`\`
inline   C6 05 8B 81 FE FF 01 C6 05 DD 7F FE FF EB E9 A5 87 FE FF
in file  DB 48 E6 67 A5 E6 44 B2 43 72 CB AC ED F3 72 62 1B B2 F3
\`\`\`

\`.lena\` starts at file offset \`12C00\`, so these 19 bytes go to file offset \`12C38\`.
`,
    },
    {
      kind: 'read',
      title: 'The protector’s own check',
      tldr: 'With only the 19 bytes the stub says “Protection error”. It compares the CRC32 of the file with the file’s last four bytes. Two fixes.',
      body: `
We ran the file with only the 19 bytes: **“Protection error: this file has been changed or damaged.”**

A file check has to open the file, so break on \`CreateFileA\` until the first argument is the program’s own path. Back in the stub, after the read and a long loop with the constant \`EDB88320\`:

- \`140019701\` \`xor edx, [r14+rax-4]\`: the computed value, XOR the file’s last four bytes
- \`140019706\` \`cmp edx, FFFFFFFF\`
- \`140019709\` \`je 1400197D8\`: equal → go on
- below: the “Protection error” box

The expected CRC is simply the **last four bytes of the file**, and the CRC is taken over everything before them.

**Fix one: feed it.** Compute the CRC32 of the patched file without its last four bytes and write it there. That is the last line of the script. 23 bytes differ from the original, no check is touched. We ran it: registered.

**Fix two: patch the jump.** \`je\` (\`0F 84 C9 00 00 00\`) becomes \`nop\` + \`jmp\` (\`90 E9 C9 00 00 00\`: a near \`jmp\` is one byte shorter, so the \`nop\` goes in front and the distance stays). But \`140019709\` is inside the stub too. It has to be encrypted like the inline: \`1D AE A9 F6 F5 F4\` at file offset \`13309\`. 25 bytes differ. We ran that as well: registered.

And the key file? Still not there, and nobody asks.
`,
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Upload the inlined `buttonsmith64.exe`. The uploader runs the first loop over your bytes the way the stub does, follows the code that comes out, and checks the CRC like the stub.',
      accept: '.exe,.key,.txt',
      check: checkButtonsmith,
      hints: [
        'File offset `12C38`: `DB 48 E6 67 A5 E6 44 B2 43 72 CB AC ED F3 72 62 1B B2 F3`.',
        'Then either the new CRC32 of everything but the last four bytes into the last four bytes, or `1D AE A9 F6 F5 F4` at file offset `13309`.',
        '`python buttonsmith_inline.py buttonsmith64.exe out.exe` does both the 19 bytes and the CRC.',
      ],
      win: 'The protector decrypted your patch and ran it for you.',
    },
    {
      kind: 'serial',
      title: 'And a real key',
      intro: 'The crew wants a keygen as well. The key file is `buttonsmith.key` next to the exe: a `[Key]` section with `Name=` and `Code=`. The code is `BS64-XXXXXXXX-YYYY`. The first check (`140001730`) only compares up to the X part. The double check (`140001260`) compares the Y part. Both are computed from the name in upper case.',
      names: ['kestrel', 'mov_eax', 'patchwork'],
      serialFor: buttonsmithKey,
      ignoreCase: true,
      hints: [
        'X: start with `811C9DC5`. For every character: XOR it in, then multiply by `01000193`, kept to 32 bits. Eight hex digits.',
        'Y: start with `35`. For every character: multiply by 31 and add the character. The low 16 bits, four hex digits.',
        '`Lena` gives `BS64-55277257-76A1`. With `BS64-55277257-0000` the program believes the first half and the double check ends it without a window.',
      ],
      win: 'Real keys. We ran the untouched program with these and it came up registered.',
    },
    {
      kind: 'chat',
      title: 'Seed 36',
      lines: [
        { who: 'patchwork', text: 'new build tomorrow, new seed. your 19 bytes are worthless then.' },
        { who: 'mov_eax', text: 'eight lines of the script change. the idea does not. the decryptor is a machine that turns bytes into code, and it does not care whose bytes.' },
        { who: 'kestrel', text: 'released. next one runs code before the entry point even starts.' },
      ],
    },
  ],
}
