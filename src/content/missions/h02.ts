// Act 5: the other side of the table. Target greets64.exe (source targets/src/greets64.c). The student completes
// protector_skeleton.py; targets/tools/protector.py is the finished one. Proof: targets/solutions/test_protector.py in
// the lab VM, 54 runs, output in tests/fixtures/protector/runs.txt: six key/step pairs protect and run; the code
// section left read-only crashes with C0000005; TLS callbacks left in crash for five of ten keys; crew_attack.py
// recovers key and step of every file from its bytes and its output runs with the original code.
import { checkProtected } from '@/lib/checks'
import type { Mission } from '../types'

export const h02: Mission = {
  id: 'h02',
  title: 'Write the protector',
  target: 'Greets 64',
  binary: 'greets64.exe',
  extras: ['protector_skeleton.py', 'crew_attack.py'],
  minutes: 180,
  xp: 1500,
  skills: ['PE headers by hand', 'adding a section', 'writing a stub', 'TLS callbacks', 'known-plaintext attacks'],
  brief: 'You have taken apart a dozen protectors. Now write one: encrypt a program’s code, bolt on thirty bytes that undo it at start, keep the thing running. Then hand it to the crew and watch how long it lasts.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Ripped',
      lines: [
        { who: 'patchwork', text: 'RIPTIDE put out our greets tool with their name in it. they did not even crack it. the member code is sitting in the exe, eight letters, any hex editor shows it.' },
        { who: 'kestrel', text: 'then it gets a shell before the next drop. not the big packer. the rookie writes it.' },
        { who: 'mov_eax', text: 'thirty bytes of stub and four changes to the file. you know all of it from the other side. when you are done i will attack it, and you will watch.' },
      ],
    },
    {
      kind: 'read',
      title: 'The job',
      tldr: 'Four things: scramble the code on disk, make sure nothing runs before you, undo the scrambling in memory, hand control back.',
      body: `
\`greets64.exe CODE\`:

\`\`\`
Greets 64 - OFFBY1 internal
greets fly out to: kestrel, mov_eax, patchwork, and everyone who still reads the nfo.
\`\`\`

Any other code:

\`\`\`
Greets 64 - OFFBY1 internal
members only.
\`\`\`

The check compares the eight characters with a 64-bit constant. At file offset 48Eh, the eight characters from 490h:

\`\`\`
48 b9 30 46 46 42 59 31 2d 4b     mov rcx, "0FFBY1-K"
\`\`\`

The numbers you need from its headers:

- code section \`.text\`: RVA 1000, CB16h bytes, at file offset 400h, flags 60000020h (code, execute, read)
- entry point: RVA 1480
- seven sections, the last one ends before RVA 18000. The file is 73216 bytes, already a multiple of 200h
- section alignment 1000h in memory, 200h in the file
- image base 140000000, and it does not move: this build has ASLR off

A protector for it does four things:

- XORs every byte of the code with a key that changes from byte to byte: byte i gets \`KEY + i * STEP\`
- adds a section with a stub and points the entry point at it
- the stub XORs the code again in memory, which undoes it
- the stub jumps to the old entry point, and the program never knows
`,
    },
    {
      kind: 'read',
      title: 'Thirty bytes',
      tldr: 'The whole stub. It uses only RDX, RCX and RAX, and it works wherever it is put, because both of its addresses are distances.',
      body: `
\`\`\`
48 8D 15 xx xx xx xx    lea rdx, [code]       ; where the code starts
B9 xx xx xx xx          mov ecx, size         ; how many bytes
B0 kk                   mov al, KEY
30 02            again: xor [rdx], al         ; undo one byte
04 ss                   add al, STEP          ; next key byte
48 FF C2                inc rdx
FF C9                   dec ecx
75 F5                   jnz again
E9 xx xx xx xx          jmp old entry point
\`\`\`

Two of the fields are distances, the way the CPU counts them: from the end of the instruction to the target. \`lea\` is 7 bytes long and sits at the start of the stub. \`jmp\` is the last 5 of 30 bytes.

\`75 F5\` is a jump back by 11: the five instructions of the loop are 2 + 2 + 3 + 2 + 2 bytes.
`,
    },
    {
      kind: 'read',
      title: 'The skeleton',
      tldr: 'The header parsing is written. Four TODOs are yours. Each one stops the script until you fill it in.',
      body: `
\`\`\`python
# usage: python protector_skeleton.py greets64.exe protected.exe [KEY STEP]      (KEY and STEP in hex, one byte each)
# A protector with four holes in it. The header parsing is done; the four TODOs are yours.
# No libraries: a PE file is a header and some tables.
import struct, sys

src, dst = sys.argv[1], sys.argv[2]
KEY, STEP = (int(sys.argv[3], 16), int(sys.argv[4], 16)) if len(sys.argv) > 4 else (0xA7, 0x1D)
b = bytearray(open(src, 'rb').read())
u16 = lambda o: struct.unpack_from('<H', b, o)[0]
u32 = lambda o: struct.unpack_from('<I', b, o)[0]
u64 = lambda o: struct.unpack_from('<Q', b, o)[0]

# ---- the headers
pe = u32(0x3C)                              # "PE\\0\\0"
count = u16(pe + 6)                         # number of sections
opt = pe + 24                               # optional header
table = opt + u16(pe + 20)                  # section table: 40 bytes per section
base, section_align, file_align = u64(opt + 24), u32(opt + 32), u32(opt + 36)
oep = u32(opt + 16)                         # entry point (RVA)
sections = [dict(hdr=table + 40 * i, vsize=u32(table + 40 * i + 8), rva=u32(table + 40 * i + 12),
                 rawsize=u32(table + 40 * i + 16), raw=u32(table + 40 * i + 20)) for i in range(count)]
text, last = sections[0], sections[-1]
offset_of = lambda rva: next(s['raw'] + rva - s['rva'] for s in sections if s['rva'] <= rva < s['rva'] + s['rawsize'])
align = lambda value, to: (value + to - 1) // to * to

# ---- TODO 1: encrypt the code. byte i is XORed with (KEY + i * STEP) mod 256
size = min(text['vsize'], text['rawsize'])
raise SystemExit('TODO 1: encrypt b[text[\\'raw\\']] .. + size')

# ---- TODO 2: the stub is going to write into the code section. Is it allowed to? (flags: text['hdr'] + 36)
raise SystemExit('TODO 2: section flags')

# ---- TODO 3: nothing may run before the stub. Something does. (data directory 9)
raise SystemExit('TODO 3: what runs before the entry point?')

# ---- TODO 4: the stub, in a section of its own, and the entry point on it
stub_rva = align(last['rva'] + last['vsize'], section_align)
stub_raw = align(len(b), file_align)
raise SystemExit('TODO 4: the two distances in the stub, marked TODO')
stub = bytes([0x48, 0x8D, 0x15]) + struct.pack('<i', TODO)                              # lea rdx, [code]    distance from the end of this instruction
stub += bytes([0xB9]) + struct.pack('<I', size)                                        # mov ecx, size
stub += bytes([0xB0, KEY])                                                             # mov al, KEY
stub += bytes([0x30, 0x02])                                                            # again: xor [rdx], al
stub += bytes([0x04, STEP])                                                            # add al, STEP
stub += bytes([0x48, 0xFF, 0xC2])                                                      # inc rdx
stub += bytes([0xFF, 0xC9])                                                            # dec ecx
stub += bytes([0x75, 0xF5])                                                            # jnz again
stub += bytes([0xE9]) + struct.pack('<i', TODO)                                       # jmp old entry point   same rule
assert table + 40 * (count + 1) <= u32(opt + 60), 'no room in the headers for one more section'
b += bytes(stub_raw - len(b)) + stub + bytes(file_align - len(stub))
struct.pack_into('<8sIIIIIIHHI', b, table + 40 * count, b'.crew', len(stub), stub_rva, file_align, stub_raw, 0, 0, 0, 0, 0x60000020)
struct.pack_into('<H', b, pe + 6, count + 1)                                           # one more section
struct.pack_into('<I', b, opt + 56, align(stub_rva + len(stub), section_align))        # SizeOfImage
struct.pack_into('<I', b, opt + 16, stub_rva)                                          # entry point = the stub

open(dst, 'wb').write(b)
print('%s: code %X..%X encrypted with key %02X step %02X, stub at %X, old entry point %X' %
      (dst, base + text['rva'], base + text['rva'] + size, KEY, STEP, base + stub_rva, base + oep))
\`\`\`

As it comes:

\`\`\`
TODO 1: encrypt b[text['raw']] .. + size
\`\`\`

TODO 1 is one loop. TODO 4 is two subtractions. TODO 2 and 3 are one line each, and they are the two that every first protector gets wrong.
`,
    },
    {
      kind: 'quiz',
      title: 'TODO 2',
      question: 'The code section’s flags are 60000020h: code, execute, read. Your stub runs. What happens at its first xor [rdx], al?',
      options: [
        'Nothing special. The stub is code, and code may change code',
        'Access violation: the page is not writable, and the stub writes to it',
        'Windows makes the page writable the first time someone writes to it',
        'The XOR is skipped',
      ],
      answer: 1,
      explain: 'Windows maps each section with the rights in its header. No write flag, no writing. We ran it: the same protected file with the flag taken out again ends with exit code C0000005 before it prints a line. Flag 80000000h is “writable”.',
    },
    {
      kind: 'read',
      title: 'TODO 3: who runs before you',
      tldr: 'TLS callbacks. Windows calls them before the entry point, and this program has two, in the code you just encrypted.',
      body: `
You met them in act 2 as an anti-debug trick: functions listed in the TLS directory that Windows calls before the entry point. The compiler put two in this exe, for its own housekeeping, at 140001500 and 140001580. Both are in \`.text\`.

With your protector they are encrypted on disk, and they run before your stub has decrypted anything. So the CPU executes noise. What noise depends on the key. We protected the file ten times with ten keys and left the callbacks in:

\`\`\`
key A7 step 1D: exit code 00000000, greets printed
key 51 step 0F: exit code C0000005, printed 0 lines
key 00 step 01: exit code 00000000, greets printed
key FF step FF: exit code 00000000, greets printed
key 3C step 80: exit code C0000005, printed 0 lines
key 12 step 07: exit code 00000000, greets printed
key C3 step 00: exit code C0000096, printed 0 lines
key CC step 00: exit code C000001D, printed 0 lines
key 90 step 33: exit code 00000000, greets printed
key E8 step 01: exit code C0000005, printed 0 lines
\`\`\`

Five crash, with three different exit codes. Five print the greets as if nothing happened. That is the worst kind of bug: test it with one key, ship it, and it falls over for the next one.

Where they are: data directory 9 in the optional header points to the TLS directory. At +18h of that directory is a pointer (a full address, not an RVA) to a list of callback addresses that ends with a zero. Put a zero in the first slot and the list is empty.

The crew’s big packer keeps the addresses and calls them itself after decrypting. This program does not need them to run, so you may drop them.
`,
    },
    {
      kind: 'upload',
      title: 'Ship it',
      intro: 'Fill in the four TODOs, run your protector on \`greets64.exe\` with a key and step of your choice, check that the result still runs, and drop it here. The crew looks at it.',
      accept: '.exe',
      check: checkProtected,
      hints: [
        'TODO 1: \`for i in range(size): b[text[\'raw\'] + i] ^= (KEY + i * STEP) & 0xFF\`. TODO 2: OR the dword at \`text[\'hdr\'] + 36\` with 0x80000000.',
        'TODO 3: \`tls_rva = u32(opt + 112 + 9 * 8)\`, then \`callbacks = u64(offset_of(tls_rva) + 24)\`, then write a zero qword at \`offset_of(callbacks - base)\`.',
        'TODO 4: \`text[\'rva\'] - (stub_rva + 7)\` and \`oep - (stub_rva + 30)\`.',
      ],
      win: 'Entry in the new section, stub intact, code unreadable on disk and whole again after the loop. It ships.',
    },
    {
      kind: 'read',
      title: 'What you built',
      tldr: 'The member code is gone from the file and the program runs. The texts are still readable: you encrypted code, not data.',
      body: `
The finished protector on the same file:

\`\`\`
p_A7_1D.exe: code 140001000..14000DB16 encrypted with key A7 step 1D, stub at 140018000, old entry point 140001480
\`\`\`

\`\`\`
Greets 64 - OFFBY1 internal
greets fly out to: kestrel, mov_eax, patchwork, and everyone who still reads the nfo.
\`\`\`

Search the protected file for \`0FFBY1-K\`: not there. Search it for \`greets fly\`: still there, at the same offset as before. Texts live in \`.rdata\`, and you only touched \`.text\`. A hex editor can still swap the names. Encrypting data is the same loop over a second range, with one catch: the import table is in there too, and Windows reads it before your stub runs. That is why real packers take the imports over as well, and why you spent a mission rebuilding them.
`,
    },
    {
      kind: 'chat',
      title: 'Your turn to watch',
      lines: [
        { who: 'mov_eax', text: 'nice. it runs. give me the file. not the script, not the key.' },
        { who: 'patchwork', text: 'he is not even opening a debugger.' },
        { who: 'mov_eax', text: 'i do not need your stub either. compiled code is full of zero bytes. zero XOR key is key. your file is telling me the key in every pile of 256.' },
      ],
    },
    {
      kind: 'read',
      title: 'Forty lines against sixty',
      tldr: 'Sort the encrypted bytes by position mod 256. The most common byte in each pile is the key byte for that position. No stub, no run, no key needed.',
      body: `
\`\`\`python
# usage: python crew_attack.py protected.exe unpacked.exe
# Takes a rolling-XOR protector apart without running the file and without reading its stub.
# Compiled code is full of zero bytes, and zero XOR key = key. So: sort the encrypted bytes of the code section
# by position mod 256, and in each of the 256 piles the most common byte is the key byte for that position.
import struct, sys
from collections import Counter

b = bytearray(open(sys.argv[1], 'rb').read())
u16 = lambda o: struct.unpack_from('<H', b, o)[0]
u32 = lambda o: struct.unpack_from('<I', b, o)[0]
pe = u32(0x3C); opt = pe + 24; table = opt + u16(pe + 20); count = u16(pe + 6)
vsize, rva, rawsize, raw = struct.unpack_from('<IIII', b, table + 8)             # the first section: the code
size = min(vsize, rawsize)

piles = [Counter(b[raw + i] for i in range(start, size, 256)) for start in range(256)]
guess = [pile.most_common(1)[0][0] for pile in piles]                            # key byte for position i mod 256
# the key bytes of this kind of protector climb by a fixed step. Take the step most piles agree on, then the start
step = Counter((guess[i + 1] - guess[i]) & 0xFF for i in range(255)).most_common(1)[0][0]
key = Counter((guess[i] - i * step) & 0xFF for i in range(256)).most_common(1)[0][0]
agree = sum(1 for i in range(256) if guess[i] == (key + i * step) & 0xFF)
print('key %02X step %02X (%d of 256 piles agree)' % (key, step, agree))

for i in range(size):
    b[raw + i] ^= (key + i * step) & 0xFF

# the old entry point: the stub has to jump there. Look in the section the entry point is in for a jmp into the code
entry = u32(opt + 16)
for n in range(count):
    s_vsize, s_rva, s_rawsize, s_raw = struct.unpack_from('<IIII', b, table + 40 * n + 8)
    if s_rva <= entry < s_rva + max(s_vsize, 1):
        for o in range(s_raw, s_raw + s_rawsize - 4):
            target = s_rva + (o - s_raw) + 5 + struct.unpack_from('<i', b, o + 1)[0]
            if b[o] == 0xE9 and rva <= target < rva + size:
                struct.pack_into('<I', b, opt + 16, target)
                print('entry point back to %X' % (0x140000000 + target))
open(sys.argv[2], 'wb').write(b)
print('wrote', sys.argv[2])
\`\`\`

On the file from the last step:

\`\`\`
key A7 step 1D (249 of 256 piles agree)
entry point back to 140001480
wrote u.exe
\`\`\`

249 of the 256 piles gave the right key byte on the first guess. The other seven were outvoted, because the key bytes of a rolling XOR climb in a straight line and a line needs only two points. The output file has the original code, byte for byte, and runs.

Does a fancier key help? Step 0, one key byte for everything:

\`\`\`
key 5A step 00 (249 of 256 piles agree)
entry point back to 140001480
wrote u.exe
\`\`\`

Same result. It would be the same for any key and step you pick for the upload: we ran seven pairs. The weakness is not the key. The key repeats every 256 bytes, the data under it is predictable, and everything needed to undo it ships in the file.
`,
    },
    {
      kind: 'hex',
      title: 'Read the attack',
      intro: 'From the runs above.',
      rounds: [
        { ask: 'How many of the 256 piles guessed their key byte right at once? Decimal.', answer: '249', hint: 'First line of the attack’s output.' },
        { ask: 'Where does the attack put the entry point back to? Address.', answer: '140001480', hint: 'Second line.' },
        { ask: 'Exit code of the run with the code section read-only?', answer: 'c0000005', hint: 'The quiz said it.' },
        { ask: 'Of the ten keys with TLS callbacks left in, how many crashed? Decimal.', answer: '5', hint: 'Count the lines that do not say “greets printed”.' },
      ],
      win: 'You read your own post-mortem.',
    },
    {
      kind: 'quiz',
      title: 'What would have held',
      question: 'Which change takes the key out of the attacker’s reach, instead of just making it longer?',
      options: [
        'A 16-byte key instead of key and step',
        'XOR twice with two different keys',
        'A key that is not in the file at all: made at run time from a licence and the machine',
        'Hiding the stub in the middle of the code section',
      ],
      answer: 2,
      explain: 'Anything in the file can be read out of the file, and a short repeating key can even be guessed from the encrypted bytes. The protection of act 4 and of Glasshouse keeps its keys outside: licence numbers mixed with the machine. Then the attacker needs a real licence and a real machine, or has to fake both. You know what that costs. You just did it.',
    },
    {
      kind: 'chat',
      title: 'Both sides now',
      lines: [
        { who: 'kestrel', text: 'so. an afternoon to write, ten seconds to break. that is the honest ratio for a first protector.' },
        { who: 'mov_eax', text: 'and now you know why the real ones look the way they do. imports taken over because data cannot simply be encrypted. keys from outside because keys inside get read. guards because stubs get patched. a vm because code that runs can be dumped. every layer is an answer to an attack somebody like me made.' },
        { who: 'patchwork', text: 'the greets tool ships with yours anyway. RIPTIDE cannot count zeros.' },
      ],
    },
  ],
}
