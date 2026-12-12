// Act 5: vulnerability research. Target sprite64.exe (source targets/src/sprite64.c), sample file hero.bspr.
// Two bugs: no colours = division by zero; and the pixel count is checked as 16 bits but read as the full product,
// which lets a file write past a 1024-byte buffer into a function pointer. Proof: targets/solutions/test_sprite.py in
// the lab VM, 1516 runs, output in tests/fixtures/sprite/runs.txt: the fuzzer's 1500 runs (47 crashes, 2 kinds), the
// kept crash files crash again, the proof file prints the debug overlay with a token that is in no file, and three
// near misses. src/lib/checks.ts models the parser for the upload; tests run it on the files the real program got.
import { checkSpritePoc } from '@/lib/checks'
import type { Mission } from '../types'

export const h04: Mission = {
  id: 'h04',
  title: 'Find the bug',
  target: 'Sprite 64',
  binary: 'sprite64.exe',
  extras: ['hero.bspr', 'sprite_fuzz.py'],
  minutes: 90,
  xp: 900,
  skills: ['mapping a file format', 'fuzzing', 'crash triage', 'integer truncation', 'buffer overflow', 'proving control'],
  brief: 'No serial, no packer, no licence. A small viewer that opens files from strangers. Somewhere in it is a mistake that lets the file decide what the program does next. Find it, understand it, and prove it with one file.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'The last job',
      lines: [
        { who: 'kestrel', text: 'Blinksoft ships a sprite viewer with the Glasshouse mod kit. artists use an overlay in it that shows the token for their asset server. release builds have the overlay switched off.' },
        { who: 'patchwork', text: 'switched off how. i looked for a flag to patch. there is a mode byte in the file, 2 would be the overlay, and the loader turns anything above 1 into 0.' },
        { who: 'mov_eax', text: 'you could patch that compare, and you would have a viewer that works on your machine. i want a file that works on theirs. the program stays as it is, and the input makes it do what it was told never to do. that is vulnerability research, and it is the best paid of all the jobs these hands can do.' },
      ],
    },
    {
      kind: 'read',
      title: 'Know the format before you break it',
      tldr: 'Every field a file can set is a question the program has to answer correctly. List the fields, then list the checks. The bug is where the two lists do not match.',
      body: `
\`sprite64.exe hero.bspr\`:

\`\`\`
Sprite 64 - Blinksoft asset viewer
16x16, 4 colours

      ####
    ########
   ##########
  ### #### ###
  ############
  ############
   ## #### ##
    ########
     ##  ##
    ##    ##
   ##      ##

  @@@@@: @@@@
\`\`\`

The loader is one function, 1400010D0. Read it in Ghidra and write down what it takes from the file:

- 4 bytes: \`BSPR\`
- 2 bytes: width. 2 bytes: height
- 1 byte: mode. 0 draws with the palette, 1 draws blocks
- 1 byte: number of colours, then that many palette characters
- the pixels, one byte each, width times height of them

Everything goes into one structure at 140014028: width, height, colour count, 16 palette bytes, 1024 pixel bytes, and behind them a pointer to the function that will draw. \`main\` calls that pointer at 1400010C0.

And what it checks. We fed it the edge of each one:

\`\`\`
first byte changed: exit code 1, Not a sprite file.
17 colours: exit code 1, Too many colours.
33 x 32 = 1056 pixels: exit code 1, Sprite too large.
32 x 32 = 1024 pixels: exit code 0, drawn, 32 lines
\`\`\`

Magic, colour count, size. Each check has an edge, and edges are where parsers break. Before reading on for hours, let a machine throw a few thousand broken files at it.
`,
    },
    {
      kind: 'read',
      title: 'Fuzz it',
      tldr: 'One good file, a few random bytes damaged, run, look at the exit code. Sort the crashes by kind and keep one file of each.',
      body: `
\`\`\`python
# usage: python sprite_fuzz.py sprite64.exe hero.bspr [RUNS] [SEED]
# A dumb fuzzer, on purpose: take one good file, damage a few bytes, run the program, look only at how it ended.
# Crashes are sorted by exit code, the first file of each kind is kept, with the bytes that differ from the seed.
import ctypes, os, random, subprocess, sys

target, seed_path = sys.argv[1], sys.argv[2]
runs = int(sys.argv[3]) if len(sys.argv) > 3 else 1500
rng = random.Random(int(sys.argv[4]) if len(sys.argv) > 4 else 1)
seed = open(seed_path, 'rb').read()
ctypes.windll.kernel32.SetErrorMode(0x8003)          # crashes end the program quietly, with the exception as exit code
INTERESTING = [0x00, 0x01, 0x10, 0x20, 0x40, 0x7F, 0x80, 0xFF]
HEADER = 14                                           # this format's header: magic, sizes, mode, colours, palette
NAMES = {0xC0000005: 'access violation', 0xC0000094: 'division by zero', 0xC00000FD: 'stack overflow', 0xC0000409: 'stack check failed'}

buckets = {}
for run in range(1, runs + 1):
    data = bytearray(seed)
    for _ in range(rng.choice((1, 1, 2, 3))):
        where = rng.randrange(HEADER) if rng.random() < 0.5 else rng.randrange(len(data))     # half of the damage goes to the header
        data[where] = rng.choice(INTERESTING) if rng.random() < 0.5 else rng.randrange(256)
    open('fuzz_case.bspr', 'wb').write(data)
    try:
        code = subprocess.run([target, 'fuzz_case.bspr'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10).returncode & 0xFFFFFFFF
    except subprocess.TimeoutExpired:
        code = 0xFFFFFFFF                             # a hang is a finding too
    if code < 0x80000000: continue                    # ended by itself: not interesting
    if code not in buckets:
        buckets[code] = [0, run, bytes(data)]
        open('crash_%08X.bspr' % code, 'wb').write(data)
    buckets[code][0] += 1
os.remove('fuzz_case.bspr')

print('%d runs, %d crashes, %d kinds' % (runs, sum(b[0] for b in buckets.values()), len(buckets)))
for code in sorted(buckets):
    count, first, data = buckets[code]
    print('%08X %s: %d of the runs, first in run %d, kept as crash_%08X.bspr' % (code, NAMES.get(code, 'hang' if code == 0xFFFFFFFF else '?'), count, first, code))
    for i in range(len(seed)):
        if data[i] != seed[i]: print('    offset %02X: %02X -> %02X' % (i, seed[i], data[i]))
\`\`\`

In a VM, 1500 runs, random seed 1 so that you get the same files:

\`\`\`
1500 runs, 47 crashes, 2 kinds
C0000005 access violation: 46 of the runs, first in run 25, kept as crash_C0000005.bspr
    offset 05: 00 -> 80
    offset 0D: 3A -> 13
    offset FC: 00 -> 80
C0000094 division by zero: 1 of the runs, first in run 293, kept as crash_C0000094.bspr
    offset 09: 04 -> 00
\`\`\`

Forty-seven crashes sound like forty-seven bugs. They are two. That is what the sorting is for: one finding per kind of crash, with the smallest difference from the good file that still triggers it.

The second kind is one byte: offset 09, the colour count, set to 0. We made that file by hand as well:

\`\`\`
exit code C0000094
\`\`\`

The first kind changed three bytes, and two of them are noise. Offset 05 is the high byte of the width:

\`\`\`
crash_C0000005.bspr: width 32784, height 16, product 524544, low 16 bits 256
\`\`\`

A sprite of 32784 by 16 pixels passed a check that refuses 33 by 32.
`,
    },
    {
      kind: 'quiz',
      title: 'Triage',
      question: 'Two crashes. Which one do you spend the afternoon on, and why?',
      options: [
        'The division by zero: it is the simpler bug',
        'The access violation: the program touched memory it should not, with sizes that came from the file',
        'Neither. A crash is a crash',
        'The division by zero: it happens less often, so it is rarer',
      ],
      answer: 1,
      explain: 'Dividing by zero stops the program at one fixed instruction. Nothing was written anywhere, so all an attacker gets is a closed window. An access violation driven by numbers from the file means the file reaches memory it should not, and that can sometimes be turned into a write. Both get reported. Only one can become control.',
    },
    {
      kind: 'read',
      title: 'Root cause',
      tldr: 'The size is checked as a 16-bit number and used as the full product. 4112 times 16 is 65792. In 16 bits that is 256.',
      body: `
The check and the read, from the loader:

\`\`\`
140001160  movzx ecx, word ptr [140014028]     ; width
140001167  movzx r8d, word ptr [14001402A]     ; height
14000116F  mov eax, r8d
140001172  imul eax, ecx                       ; width * height
140001175  movzx edx, ax                       ; ...keep the low 16 bits
14000117D  cmp edx, 0x400                      ; more than 1024?
140001183  ja  1400011BF                       ; then "Sprite too large."
\`\`\`

\`movzx edx, ax\` is the whole bug. In the source somebody stored the product in a 16-bit variable. A product of 65536 or more loses its top and can look small.

A few lines further down the pixels are read, and this time nothing is cut off:

\`\`\`
1400011A5  imul r8, rcx                        ; width * height again, 64 bits
1400011A9  lea rcx, [14001403D]                ; the pixel buffer
1400011B0  mov edx, 1
1400011B8  call fread                          ; fread(pixels, 1, width * height, file)
\`\`\`

So the check sees 256 and the read asks for 65792 bytes into a buffer of 1024. \`fread\` stops when the file ends, and nobody looks at how much it read. The length of the overflow is therefore exactly as long as the attacker makes the file.

The fuzzer’s crash did not even use that. Its file has 256 pixel bytes, so nothing was written past the buffer. The viewer died afterwards, drawing a sprite it believed to be 524544 pixels big out of a 1024-byte buffer. A crash while reading pointed at a bug in writing. Crashes are only where you start looking.
`,
    },
    {
      kind: 'hex',
      title: 'Do the arithmetic',
      intro: 'Width 1010h, height 10h.',
      rounds: [
        { ask: 'Width times height, in hex?', answer: '10100', hint: '1010h * 10h: shift one hex digit.' },
        { ask: 'What is left of it in 16 bits? Hex.', answer: '100', hint: 'Drop everything above four hex digits.' },
        { ask: 'Is 100h more than 400h? (0 = no, 1 = yes)', answer: '0', hint: 'The check passes.' },
        { ask: 'Distance from the pixel buffer at 14001403D to the pointer at 140014440, in decimal?', answer: '1027', hint: '140014440 - 14001403D = 403h.' },
      ],
      win: 'That is the recipe: a size that lies, and 1027 bytes of run-up.',
    },
    {
      kind: 'read',
      title: 'From crash to control',
      tldr: 'Behind the buffer sits a function pointer that main calls after loading. The table of drawing functions has a third entry no file is allowed to pick. Its address fits in eight bytes of your file.',
      body: `
What lies behind the 1024 pixels. The loader picks the drawing function like this:

\`\`\`
140001185  movzx eax, byte ptr [rbp + 6]       ; the mode byte from the file
14000118B  cmp al, 2
14000118D  cmovae eax, edx                     ; 2 or more becomes 0
140001193  lea rdx, [14000E0E0]                ; table of three functions
14000119A  mov rax, qword ptr [rdx + rax*8]
14000119E  mov qword ptr [140014440], rax      ; the pointer main will call
\`\`\`

The table at 14000E0E0 holds 1400011D0, 140001250 and 1400012E0. Mode 0, mode 1, and a third one the \`cmovae\` makes unreachable. That third function is the overlay.

Look at the order. The pointer is stored at 14000119E. The pixels are read after it, at 1400011B8. Whatever the file writes past the buffer lands on a pointer that has already been set and will not be set again.

The distances: pixels start at 14001403D, the pointer is at 140014440. That is 1027 bytes, not 1024. A pointer wants an address that is a multiple of 8, so the compiler left three bytes of padding after the pixels.

And the address to put there does not change from run to run. This build has ASLR switched off (bit 40h of DllCharacteristics in the header is clear), so the overlay is at 1400012E0 on every machine.

The file, then:

- \`BSPR\`, width \`10 10\`, height \`10 00\`, mode 0, a colour count from 1 to 16 and that many palette bytes
- 1027 bytes of anything
- \`E0 12 00 40 01 00 00 00\`
`,
    },
    {
      kind: 'quiz',
      title: 'Three bytes',
      question: 'You send 1024 filler bytes and then the address. What happens?',
      options: [
        'The same thing: three bytes do not matter',
        'The first three bytes of your address fall into the padding. The pointer gets what is left of it, and the call goes to an address that does not exist',
        'The viewer refuses the file',
        'The overlay appears, but with the wrong size',
      ],
      answer: 1,
      explain: 'We ran it: exit code C0000005, no overlay. Getting the offset nearly right is where most first proofs die. Measure the distance in the disassembly, do not assume it from the size of the buffer.',
    },
    {
      kind: 'upload',
      title: 'Prove it',
      intro: 'Build the file and drop it here. The site runs the loader’s logic on it and tells you which function the viewer would call. Then run it on the real program.',
      accept: '.bspr,.bin',
      check: checkSpritePoc,
      hints: [
        'Header: \`42 53 50 52  10 10  10 00  00  01\`, then one palette byte, then the pixel data.',
        'Pixel data: 1027 bytes of filler, then the address 1400012E0 as eight bytes, lowest first.',
        'Python: \`open("poc.bspr","wb").write(b"BSPR" + bytes([0x10,0x10, 0x10,0x00, 0, 1]) + b"#" + b"A"*1027 + (0x1400012E0).to_bytes(8,"little"))\`',
      ],
      win: 'The viewer would call 1400012E0. Now give it to the real one.',
    },
    {
      kind: 'read',
      title: 'What the real program says',
      tldr: 'One line that no release build was supposed to print, and a clean exit. Plus three files that miss, and why.',
      body: `
Our proof file on the real viewer:

\`\`\`
exit code 0
Sprite 64 - Blinksoft asset viewer
4112x16, 4 colours
[dev overlay] 4112x16, asset server token: BSPR-TKN-4471-OFFBY1
\`\`\`

The token is in no file. It is decoded by the overlay function when it runs, and the only way into that function in a release build is the pointer you just overwrote. Exit code 0: the program does not even notice.

Three near misses, also run:

\`\`\`
1024 filler bytes, then the address: exit code C0000005, no overlay
1027 filler bytes, then 41 41 41 41 41 41 41 41: exit code C0000005, no overlay
1027 filler bytes, then the address, width 20h height 20h: exit code 0, no overlay
\`\`\`

The first is the padding. The second is the classic first test, a pointer of all 41h: it proves that you control the call, by crashing at an address you chose. The third has the right bytes and an honest size, 32 by 32 = 1024. The read stops at 1024 bytes, so the extra bytes in the file are never read.

What to send to the people who own the code, if this were a report:

- “Where” : loader at 1400010D0, the 16-bit truncation at 140001175
- “What” : a file with width times height above 65535 passes the size check and overflows the 1024-byte pixel buffer by as many bytes as the file supplies
- “Impact” : the function pointer 1027 bytes behind the buffer is under the file’s control. Shown with a file that calls the debug overlay
- “Also” : a colour count of 0 divides by zero
- “Fix” : compare the full product with the buffer size, refuse 0 colours, and check how much \`fread\` returned
`,
    },
    {
      kind: 'chat',
      title: 'Zero flag set',
      lines: [
        { who: 'patchwork', text: 'token works on the asset server. and i did not change one byte of their exe.' },
        { who: 'mov_eax', text: 'look back at where you started. the first week you could not tell a jump from a call. you NOPed a nag screen and it felt like magic.' },
        { who: 'mov_eax', text: 'since then: serials, keygens, unpacking, anti-debug, virtual machines, drivers, a decompiler, hooks, an emulator, a solver, time travel. you broke a protection built like the ones on real games, wrote a protector, took a sample apart, and made a program run code its authors locked away. with a file.' },
        { who: 'kestrel', text: 'crack, protect, analyse, find bugs. four jobs, and you can start in any of them. the crew will take the first one. the other three have offices and pay slips, if you ever want that.' },
        { who: 'kestrel', text: 'the name of this place is the flag the CPU sets when two things turn out equal. you compared yourself with the job and the result was zero. welcome to OFFBY1.' },
      ],
    },
  ],
}
