// Act 2, mission "Code that changes itself", on selfmod64.exe.
// targets/solutions/test_selfmod64.py proves the file facts, the keygen, the unpacker and the unsealed copies
// on the real program; every debugger result quoted here was produced in headless x64dbg.
import unsealRef from '../../../targets/solutions/selfmod64_unseal.py?raw'
import { checkSelfmodUnsealed, selfmodSerial } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

// the starter is the reference with its three working parts cut out
const starter = unsealRef
  .replace(/for c in f\[STUB:STUB \+ STUB_LEN\]:\n {4}key = .*\n/, 'for c in f[STUB:STUB + STUB_LEN]:\n    pass                                  # TODO: one line, from the loop at 1400170A0\n')
  .replace(/ {4}f\[BLINK \+ i\] \^= .*\n/, '    pass                                  # TODO: one line, from the loop at 1400170E0\n')
  .replace(/f\[STUB \+ 0x4C:.*\nf\[STUB \+ 0x6C:.*\n/, '# TODO: switch the decryption off in the file, or the program scrambles your plain code at start\n')

export const selfmod: Mission = {
  id: 's01',
  title: 'Code that changes itself',
  target: 'BlinkSafe 1.0 (Blinksoft)',
  binary: 'selfmod64.exe',
  minutes: 60,
  xp: 500,
  skills: ['self-modifying code', 'hardware breakpoints', 'memory breakpoints', 'static unpacking'],
  brief: 'The serial check is encrypted in the file and only exists for the length of one call. The key is a checksum of the decryptor, so your breakpoints change it. And inside the check, one instruction rewrites another. Learn which breakpoints leave no trace.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Garbage at the address',
      lines: [
        { who: 'patchwork', text: 'BlinkSafe 1.0. `main` calls `140017000`, that calls `140016010`. i go look there: `test ebp, ebp`, `nop`, a `mov` from `gs`, `pop rcx`. that is not a serial check, that is noise. scroll up to the start of the section and x64dbg reads the same bytes as `sbb al, 8D`, `out CC, eax`, `fadd`. noise reads different depending on where the tool starts.' },
        { who: 'patchwork', text: 'so i put a breakpoint on it and run. never stops. access violation in the middle of nowhere.' },
        { who: 'mov_eax', text: 'it is encrypted in the file. gets decrypted just before the call, encrypted again right after. your breakpoint went into the ciphertext and got decrypted along with it.' },
        { who: 'patchwork', text: 'fine. breakpoint on the call instead, in the code that does the decrypting. that one stops. step in: still noise. different noise.' },
        { who: 'mov_eax', text: 'because the key is a checksum of that code. you changed a byte of it when you set the breakpoint.' },
        { who: 'kestrel', text: '@handle: your F2 key is a liar and today you find out how. get in without leaving a mark, keygen it, and give me a copy with the check in the clear.' },
      ],
    },
    {
      kind: 'read',
      title: 'What a breakpoint really is',
      tldr: 'F2 writes the byte CC into the program. Code that reads or rewrites itself sees that byte. A hardware breakpoint writes nothing.',
      body: `
When you press F2 in x64dbg, or type \`bp\`, the debugger does one thing: it saves the byte at that address and writes \`CC\` over it. \`CC\` is \`int3\`. The CPU runs into it, raises an exception, the debugger gets control, puts the old byte back and shows you the line as if nothing happened.

x64dbg hides the \`CC\` from you in the dump and the disassembly. The program is not fooled. It reads its own memory and there the \`CC\` is.

That is no problem as long as code is only executed. It becomes one the moment code is treated as **data**:

- **code that gets decrypted.** The decryptor takes each byte and XORs it with a key byte. It does that to your \`CC\` too. What comes out is neither the real instruction nor a breakpoint.
- **code that gets summed.** A checksum over a routine with a \`CC\` in it is a different checksum.

BlinkSafe does both. It has two unusual sections, you can see them in the section table:

- \`.blink\` at \`140016000\`, \`94\` bytes (hex, like every number in x64dbg: 148 in decimal), flagged readable, **writable** and executable. Code sections are normally not writable. This one has to be: the program rewrites it.
- \`.stub\` at \`140017000\`, \`105\` bytes (hex). The code that unlocks \`.blink\`, calls into it and locks it again.

The other kind of breakpoint is the **hardware breakpoint**. The CPU has four debug registers, DR0 to DR3. Put an address in one, and the CPU itself stops when that address is executed, read or written. Nothing is written into the program. Four at a time, no more: we tried a fifth and x64dbg refuses it.

In x64dbg: \`bph 140016010, x\` sets one on execute, \`bphc 140016010\` clears it.
`,
    },
    {
      kind: 'read',
      title: 'The lock',
      tldr: 'Sum your own code, use the sum as key, decrypt, call, encrypt again. The plain check exists between two calls and nowhere else.',
      body: `
\`.stub\` is in the clear, it has to be. This is its main routine, \`main\` calls it at \`14000107D\`:

${code(`
140017029  mov ecx, [...]                 ; start of .stub
140017032  mov edx, [...]                 ; its size, 105
140017038  call 140017080                 ; sum it
14001703D  mov r15d, eax                  ; the key
140017040  mov edx, [...]                 ; size of .blink, 94
140017046  mov rcx, rsi                   ; start of .blink
140017049  mov r8d, eax
14001704C  call 1400170C0                 ; decrypt
140017051  mov rcx, r14                   ; name
140017054  mov edx, ebx                   ; first half of the serial
140017056  mov r8d, edi                   ; second half
140017059  call 140016010                 ; the check
14001705E  mov edi, eax
...
14001706C  call 1400170C0                 ; the same routine again: encrypt
140017071  mov eax, edi
`)}

The sum, \`140017080\`:

${code(`
14001708A  mov eax, 5E1F0D00
...
1400170A0  rol eax, 3
1400170A3  movzx r9d, byte [rcx+r8]
1400170A8  add eax, r9d
1400170AB  add r8, 1
1400170AF  cmp rdx, r8
1400170B2  jne 1400170A0
`)}

The cipher, \`1400170C0\`. R8D is the key, RAX walks over \`.blink\`, R9 counts in steps of 8, R10B in steps of 3D:

${code(`
1400170E0  mov ecx, r9d
1400170E3  and cl, 18                     ; 0, 8, 16, 24, 0, 8, ...
1400170E6  mov r11d, r8d
1400170E9  shr r11d, cl                   ; one of the four key bytes
1400170EC  add r11b, r10b                 ; plus position * 3D
1400170EF  xor [rax], r11b
1400170F2  add rax, 1
1400170F6  add r10b, 3D
1400170FA  add r9, 8
1400170FE  cmp rdx, r9
140017101  jne 1400170E0
`)}

XOR with the same stream twice gives back what you started with, so one routine does both directions.

Read the first listing again with a breakpoint in mind. Any \`CC\` between \`140017000\` and \`140017104\` is inside the sum. And the sum is the key.
`,
    },
    {
      kind: 'checklist',
      title: 'Break it three ways',
      intro: 'Do each one from a fresh start of `selfmod64.exe` in x64dbg, command line `kestrel 11111111-22222222`, stopped at the entry point. Clear your breakpoints between runs. These are our results; yours must match.',
      items: [
        'Look first: go to `140016010`. Noise, the bytes there are `85 ED 90 2E 8C 2C 57 59`. Now go to `140016000`, where the section starts: `B8 FA E6 BC E5 1C 8D 8F`. Read from there, `140016010` has no line of its own any more. Same bytes, another starting point.',
        'Software breakpoint on the check: `bp 140016010`, run. It never stops there. The program dies with an access violation at an address that is not code.',
        'Software breakpoint on the call: `bp 140017059`, run. It stops. Look at R15D, the key: `F67DADC8`. Look at `140016000`: still noise. Run on: illegal instruction at `140016015`.',
        'No breakpoint in `.stub` at all, but F8: `bph 140017038, x`, run, `bphc 140017038`, then F8 once over the `call`. EAX is `07DDAE01`. Keep going and it dies in `.blink` as well.',
        'Now without a mark: `bph 14001703D, x`, run. EAX is `F67DAE00`. That is the real key, and the first time you see it.',
      ],
    },
    {
      kind: 'read',
      title: 'Why each one failed',
      tldr: 'One CC in the ciphertext, one CC in the sum, and one CC you did not know you set.',
      body: `
**The breakpoint on the check.** At \`140016010\` the file has the byte \`85\`. Decrypted that is \`55\`, \`push rbp\`. So the key stream at that position is \`85 xor 55 = D0\`. You replaced \`85\` with \`CC\`. The decryptor made \`CC xor D0 = 1C\` out of it. The CPU then ran a function whose first byte is wrong, and nothing was a breakpoint any more.

**The breakpoint on the call.** It sits at \`140017059\`, inside \`.stub\`. The sum read \`CC\` where \`E8\` belongs and came out as \`F67DADC8\` instead of \`F67DAE00\`. The breakpoint works, you stop exactly where you wanted. But all 94 bytes behind the call were decrypted with the wrong key.

**F8.** Step over is not a single step. To step over a \`call\`, x64dbg puts a breakpoint on the instruction after it and lets the program run. That instruction is \`14001703D\`, inside \`.stub\`, and the call you stepped over was the one that sums \`.stub\`. Key: \`07DDAE01\`.

The third one is the one that catches people who already know the first two.

**What works.** Hardware breakpoints, anywhere. And a habit: in code that checks itself, do not walk. Decide where you want to be, put a hardware breakpoint there, run.

Places worth having:

- \`14001703D\`: the key is in EAX
- \`140017059\`: \`.blink\` is plain, the call has not happened
- \`140016010\`: first instruction of the check
- \`140017071\`: everything is locked again, EDI holds the verdict
`,
    },
    {
      kind: 'hex',
      title: 'Three keys',
      intro: 'From your runs in the last step. Name `kestrel`.',
      rounds: [
        { ask: 'EAX at `14001703D`, reached with a hardware breakpoint. The real key?', answer: 'F67DAE00', hint: '`bph 14001703D, x`, run, read EAX.' },
        { ask: 'R15D when the software breakpoint at `140017059` stops?', answer: 'F67DADC8', hint: '`bp 140017059`, run. R15 got the key at `14001703D`.' },
        { ask: 'EAX after F8 over the `call` at `140017038`?', answer: '7DDAE01', hint: 'Get to `140017038` with a hardware breakpoint, clear it, press F8 once.' },
        { ask: 'How many hardware breakpoints can be set at the same time?', answer: '4', hint: 'DR0, DR1, DR2, DR3.' },
      ],
      win: 'Same program, same input, three keys. Two of them are yours.',
    },
    {
      kind: 'read',
      title: 'Finding the decryptor when nobody tells you',
      tldr: 'A memory breakpoint on write stops on the instruction that touches the bytes. That is how you find a decryptor you have no listing of.',
      body: `
Here you were handed the listing of \`.stub\`. In the wild you get a call into noise and no idea who makes it into code, or when.

Ask the other way around: **who writes to these bytes?**

${code(`
bpm 140016000, 0, w
`)}

A memory breakpoint. x64dbg takes access to the page away, the program's write faults, the debugger catches the fault and stops. No byte of the program is changed, so the sum is safe.

Run. It stops with "Memory breakpoint (write)", and you are at:

${code(`
1400170EF  xor [rax], r11b                ; RAX = 140016000
`)}

The first write to the first byte of the section. That instruction is the heart of the decryptor, and the loop around it tells you the cipher. Scroll up to see who called it and with which key.

When the section is plain, take a copy:

${code(`
savedata "C:\\ra\\blink.bin", 140016000, 94
`)}

Do it while stopped at \`140017059\` or \`140016010\`. A dump taken after \`140017071\` is ciphertext again: at that point the first bytes are back to \`B8 FA E6 BC E5\`.

Any writable folder works for the path. Ours wrote 148 bytes, identical to what the unpacker later in this mission produces.
`,
    },
    {
      kind: 'quiz',
      title: 'Which one is safe',
      question: 'You want to stop at `14001705E`, right after the check returns, with `.blink` still plain and the key untouched. Which way gets you there?',
      options: [
        '`bp 14001705E` before starting, then run',
        'Stop at `140017038` with a hardware breakpoint, then F8 down to it',
        '`bph 14001705E, x` before starting, then run',
        'Software breakpoint on `140016010`, then run to return',
      ],
      answer: 2,
      explain: 'The hardware breakpoint writes nothing: we stopped there with key `F67DAE00` and plain code. `bp 14001705E` puts a `CC` in `.stub` before the sum runs: key `F789AE00`, crash in `.blink`. The first F8 from `140017038` steps over the sum with a breakpoint behind it. A software breakpoint on `140016010` is decrypted into `1C`. One detail: a `CC` only hurts while the sum has not run yet. Stop at `140017059` with a hardware breakpoint and F8 over that call works, we tried. Knowing when the sum runs is the whole game.',
    },
    {
      kind: 'read',
      title: 'The check, and the instruction that is not what it says',
      tldr: 'A hash of the name, then two compares against a constant. The constant comes from a tiny function whose operand is overwritten just before it is called, and put back right after.',
      body: `
\`.blink\` in the clear, from your dump. It starts with a function of two instructions:

${code(`
140016000  B8 11 11 11 11    mov eax, 11111111
140016005  C3                ret
`)}

Then the check. RCX is the name, EDX and R8D the two halves of the serial.

${code(`
140016029  mov esi, 5AFEC0DE              ; h
14001602E  xor ecx, ecx                   ; n, the letter count
140016030  movzx r9d, r9b                 ; next letter
140016034  xor r9d, esi                   ; h xor letter
140016037  rol r9d, 5
14001603B  imul esi, r9d, 9E3779B1        ; h = that * 9E3779B1
140016042  add ecx, 1
140016045  movzx r9d, byte [rax+rcx]
14001604A  test r9b, r9b
14001604D  jne 140016030
14001604F  cmp ecx, 3                     ; under three letters: no
140016052  jae 140016058
...
140016058  mov eax, C0DEF00D
14001605D  rol eax, cl                    ; rotate by the letter count
14001605F  mov [140016001], eax           ; <-- writes into the instruction at 140016000
140016065  mov edi, r8d
140016068  mov ebx, edx
14001606A  call 140016000                 ; "mov eax, 11111111" ?
14001606F  mov dword [140016001], 11111111
140016079  xor ebx, eax                   ; first half xor k
14001607B  xor ebx, esi                   ;            xor h   -> must be 0
14001607D  rol esi, D
140016080  add esi, eax                   ; rol(h, 13) + k
140016082  xor edi, esi                   ; second half        -> must be 0
140016086  or edi, ebx
140016088  sete al
`)}

Look at \`14001605F\`. Its target is \`140016001\`: one byte into the \`mov eax, 11111111\` at the top. \`B8\` is the opcode, the four bytes behind it are the number. The check overwrites the number, calls the instruction, and at \`14001606F\` writes \`11111111\` back.

So the function at \`140016000\` returns \`11111111\` in every dump you will ever take of it, and never when it runs.

This is self-modifying code in the narrow sense: not a block being decrypted, one instruction editing another. A decompiler shows you \`k = 0x11111111\`. A keygen written from that gives serials the program refuses. We checked.

What it really returns: \`C0DEF00D\` rotated left by the number of letters.

To watch it live: \`bph 140016000, x\`. When it stops, the line reads \`mov eax, ...\` with the real number, and ECX is the letter count.
`,
    },
    {
      kind: 'hex',
      title: 'Catch it live',
      intro: 'Name `kestrel`, any serial. Hardware breakpoints only.',
      rounds: [
        { ask: 'Stopped at `140016000`: which number is in the `mov eax` now?', answer: '6F7806E0', hint: '`bph 140016000, x`, run. Read the instruction, or the dword at `140016001`.' },
        { ask: 'ECX at that stop?', answer: '7', hint: 'The letter count. The rotate at `14001605D` used CL.' },
        { ask: 'Stopped at `140016079`: the dword at `140016001`?', answer: '11111111', hint: '`bph 140016079, x`. The line before it put the decoy back.' },
        { ask: 'ESI at `140016079`, the hash of `kestrel`?', answer: 'C403D3B3', hint: 'Same stop. EAX is k, ESI is h, EBX is the first half you typed.' },
        { ask: 'So the first half of the serial for `kestrel`? (h xor k)', answer: 'AB7BD553', hint: 'C403D3B3 xor 6F7806E0.' },
      ],
      win: 'You read a constant that exists for the length of one call. A dump can not give you that. A stop at the right instruction can.',
    },
    {
      kind: 'serial',
      title: 'Keygen',
      intro: 'From the listing. Test in a plain console: `selfmod64.exe NAME SERIAL`.',
      names: ['offby1', 'mov_eax', 'nfo'],
      serialFor: selfmodSerial,
      ignoreCase: true,
      hints: [
        'For `kestrel` the serial is `AB7BD553-E9EE7F60`.',
        'Per letter: xor into h, rotate left 5, multiply by `9E3779B1`, cut to 32 bits. Start `5AFEC0DE`. Letters go in as typed.',
        'k is `C0DEF00D` rotated left by the letter count. First half `h xor k`, second half `rol(h, 13) + k`, cut to 32 bits.',
        'If the program refuses all of them, you used `11111111` for k.',
      ],
      win: 'Accepted by the sealed original. kestrel: “and the decompiler crowd is still typing 11111111.”',
    },
    {
      kind: 'read',
      title: 'Unpack it without running it',
      tldr: 'Everything the program needs to decrypt itself is in the file. So do it to the file, and you never have to dodge the sum again.',
      body: `
You have the cipher, and the key is a sum over bytes that sit in the file. Nothing about this needs a debugger. Do to the file what the program does to its memory:

- sum the \`0x105\` bytes of \`.stub\`: file offset \`11E00\`
- decrypt the \`0x94\` bytes of \`.blink\` with that key: file offset \`11C00\`
- switch the decryption off, or the program takes your plain code and "decrypts" it into noise

For the last point there are two places. Both calls to \`1400170C0\`, five bytes each at file offsets \`11E4C\` and \`11E6C\`. Or the routine itself: its first byte at \`11EC0\`.

Yes, both are in \`.stub\`, and yes, that changes the sum. It no longer matters: the sum is only a key, and nothing gets decrypted with it any more.

This is what unpacking is. The debugger route, dump at the right moment, works when you do not understand the packer. The static route works when you do, and it scales: one script, every build that uses the same scheme.

The starter has the file offsets and the structure. Three parts are yours:

${code(starter)}

The result is a normal program. Software breakpoints work in it everywhere, F8 works, and the check is readable in any disassembler. The decoy at \`140016000\` is still a decoy. Unpacking does not fix that.
`,
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Your unsealed `selfmod64.exe`: check in the clear, decryption off. Run it first: it must still take the right serial for `kestrel` and refuse `11111111-22222222`.',
      accept: '.exe',
      check: checkSelfmodUnsealed,
      hints: [
        'The sum: `key = (rol(key, 3) + c) & 0xFFFFFFFF` for each byte of `.stub`. It must print `F67DAE00`.',
        'The cipher, for byte i: xor with `((key >> (8 * (i & 3))) + i * 0x3D) & 0xFF`.',
        'Switching it off: five `90` at `STUB + 0x4C` and at `STUB + 0x6C`. Or one `C3` at `STUB + 0xC0`.',
      ],
      win: 'The check sits in the file in the clear and the program runs. patchwork set a breakpoint on `140016010` with F2. It stopped. patchwork says thanks.',
    },
    {
      kind: 'read',
      title: 'What you have now',
      tldr: 'Software breakpoints are writes. Hardware and memory breakpoints are not. And a constant in a dump is only a claim.',
      body: `
- a software breakpoint is a \`CC\` in the program's memory, and step over sets one without asking
- encrypted code turns a \`CC\` into garbage; summed code turns it into a wrong key
- \`bph\` writes nothing, and there are four of them
- \`bpm\` on write finds the code that produces other code
- a dump is one moment. Code that edits itself can look innocent at every moment you are likely to pick
- when the key comes from the file, unpack the file

This program does it once, with one layer and a sum you can read in seven instructions. Packers do the same thing to the whole program, in several layers. That comes right after the next mission: find the original entry point, dump, rebuild the imports.
`,
    },
  ],
}
