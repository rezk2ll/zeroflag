// Act 4, mission "Why keygens died", on rsalic64.exe.
// Every address, value and licence in this text is proven by targets/solutions/test_rsalic64.py and by
// walks through x64dbg; tests/missions.test.ts pins the ones the app checks.
import crewKey from '../../../targets/solutions/rsalic64_crewkey.py?raw'
import vendorKey from '../../../targets/solutions/rsalic64_vendor.py?raw'
import starter from '../../../targets/solutions/rsalic64_patch_starter.py?raw'
import { checkRsaPatch, rsaLicence } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

export const rsalic: Mission = {
  id: 'm01',
  title: 'Why keygens died',
  target: 'BlinkNote Pro 4.0 (Blinksoft)',
  binary: 'rsalic64.exe',
  minutes: 45,
  xp: 500,
  skills: ['RSA licences', 'spotting crypto', 'key replacement'],
  brief: 'The licence is signed with a key that is not in the program. You can read every instruction of the check and still not make a key. So swap the lock.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'No algorithm to steal',
      lines: [
        { who: 'kestrel', text: '**BlinkNote Pro 4.0**. licence is 256 hex digits now. i bought one, for my own name, so we have something to look at.' },
        { who: 'patchwork', text: 'i traced the check. it does maths on the licence with huge numbers and compares the result with my name. fine. so i run the maths backwards and get a licence for any name. right?' },
        { who: 'mov_eax', text: 'wrong. that maths is RSA. forwards takes the number in the exe. backwards takes a second number that never left Blinksoft.' },
        { who: 'patchwork', text: 'so no keygen.' },
        { who: 'mov_eax', text: 'no keygen for **their** key. but the program only trusts that key because 128 bytes in the file say so. we put our own 128 bytes there. then we are Blinksoft.' },
      ],
    },
    {
      kind: 'read',
      title: 'A lock with two keys',
      tldr: 'One number signs, another checks. The program ships only the one that checks.',
      body: `
Every check you cracked so far had the whole recipe inside the program. The program computed the right serial, or something you could turn around, and you copied it. A keygen is that recipe, lifted out.

RSA breaks the recipe in two. Pick two primes, keep them secret, publish their product:

${code(`
p = 61, q = 53            secret
N = p * q = 3233          public
e = 17                    public
d = 2753                  secret. It is the inverse of e modulo (p-1)*(q-1) = 3120
`)}

To **sign** a message m, you need d: \`s = m^d mod N\`. To **check** a signature, e is enough: \`s^e mod N\` must give m back.

${code(`
sign:    65^2753 mod 3233 = 588
check:  588^17   mod 3233 = 65
`)}

Try both lines in Python: \`pow(65, 2753, 3233)\` and \`pow(588, 17, 3233)\`.

The program gets N and e. With those it can check any licence and make none. To get d you need p and q, and to get those you have to factor N. For 3233 that takes a second. For a real N with 300 digits, nobody has done it.

That is why well-made software stopped being keygennable. The check is public and it does not help you.
`,
    },
    {
      kind: 'checklist',
      title: 'Set up',
      intro: `
From this act on, the targets are console programs. They take name and key on the command line, or ask for them if you give none. In x64dbg you set the command line in the **command bar**, the input line at the bottom of the window.

Timing matters. Set it at the **first stop after loading** (the Log tab says \`System breakpoint reached!\`). One stop later, at the entry point, the program has already taken its copy of the command line. After every restart (\`Ctrl+F2\`) set it again.

If your x64dbg is set up to skip the system breakpoint, the first stop is already too late. Then start the target with its arguments in one go: \`init "C:\\ra\\rsalic64.exe", "kestrel 1111…"\`. That works with any setting, in every mission.

Two more things you will use in every mission from here: the **Log tab** (\`Alt+L\`), and the command \`log "{x:rax}"\`, which prints a value there. \`{x:…}\` prints hex, \`{p:…}\` prints a full pointer, \`dword:[addr]\` and \`qword:[addr]\` read memory.

A wrong licence for this one is 256 hex digits, so make it easy: 256 times the digit 1.
`,
      items: [
        'I downloaded **rsalic64.exe** (link at the top of this page) into my work folder',
        'I ran it once with a name and 256 ones as the licence: it prints `Invalid licence.` (in Python: `print("1" * 256)` gives you the string to paste)',
        'I opened it in x64dbg and, at the first stop, set the command line: `setcommandline "rsalic64.exe kestrel 1111…"` with all 256 ones',
      ],
    },
    {
      kind: 'read',
      title: 'Spot the crypto',
      tldr: 'A loop over the bits of 10001h, one function called to square and to multiply, and a 128-byte blob. That is RSA.',
      body: `
Walk in from \`Invalid licence.\`: reference at \`14000113B\`, call at \`140001132\`, check at \`140001190\`. The check wants a name of 3 to 32 characters and a licence of exactly 256 hex digits, and turns those digits into one big number: 32 pieces of 32 bits on the stack.

Then the part that matters:

${code(`
14000130B  lea  rdx, [rbp+A0]          ; the licence as a number
140001312  mov  rcx, rsi               ; where the result goes
140001315  call 140001350
14000131A  lea  rdx, [rbp+20]          ; a block built from your name
14000131E  mov  r8d, 80
140001324  mov  rcx, rsi
140001327  call 140002500              ; memcmp(result, block, 80h)
14000132F  test eax, eax
140001331  sete r14b                   ; right if they are equal
`)}

Inside \`140001350\`:

${code(`
140001390  mov  dword [rbp-60], 1      ; acc = 1
140001397  mov  r14d, 1F               ; bit counter: 31 down to 0
1400013A1  mov  r15d, 10001
1400013B6  mov  rcx, rbx
1400013B9  mov  rdx, rbx
1400013BC  mov  r8, rbx
1400013BF  call 140001430              ; acc = acc * acc
1400013C4  bt   r15d, r14d             ; is this bit of 10001h set?
1400013C8  jae  1400013B0
1400013CA  mov  rcx, rbx
1400013CD  mov  rdx, rbx
1400013D0  mov  r8, rdi
1400013D3  call 140001430              ; yes: acc = acc * licence
`)}

Square every round, multiply when the bit is set. That loop is **square-and-multiply**, the standard way to raise a number to a power. The power is \`10001\` hex, which is 65537: the public exponent that nearly every RSA key in the world uses. See that constant next to big-number code and you can stop guessing.

And inside \`140001430\`, the multiply:

${code(`
14000146B  mov  eax, 3FF               ; 1023: it walks 1024 bits
140001470  lea  r9, [14000F0A0]        ; the number everything is reduced by
`)}

\`14000F0A0\` is 128 bytes of noise in the data section. 128 bytes are 1024 bits. That is N.

So the check is \`licence^65537 mod N == block(name)\`. RSA-1024, textbook.
`,
    },
    {
      kind: 'quiz',
      title: 'Read the tell',
      question: 'You are in a program you have never seen. Which find tells you fastest that a licence check is RSA?',
      options: [
        'A call to `memcmp`',
        'The constant `10001h` used bit by bit in a loop that calls one big-number function to square and to multiply',
        'A serial that contains hex digits',
        'A function with many `xor` instructions',
      ],
      answer: 1,
      explain: '65537 as an exponent, driven through square-and-multiply, is RSA’s fingerprint. The second find to look for is the modulus: a block of random-looking bytes whose size is a round number of bits.',
    },
    {
      kind: 'hex',
      title: 'Watch the compare',
      intro: 'Run to `140001327` with the name `kestrel` and 256 ones. RCX points to the result, RDX to the block for your name. Type `log "{x:qword:[rdx]}"` in the command bar to read 8 bytes as one number. Answers in hex.',
      win: 'The block ends in your name, and the result is garbage. A right licence makes the two buffers equal.',
      rounds: [
        { ask: 'How many bytes does `memcmp` compare? (R8D)', answer: '80', hint: 'Read R8 in the register pane. 80 hex is 128.' },
        { ask: 'What are the lowest 8 bytes of the block? (`qword:[rdx]`)', answer: '6B65737472656C', hint: 'Read it as text: 6B 65 73 74 72 65 6C is `kestrel`.' },
        { ask: 'And the lowest 8 bytes of the result, for the licence of 256 ones? (`qword:[rcx]`)', answer: '9F56FD6C85384E66', hint: '`log "{x:qword:[rcx]}"`.' },
        { ask: 'What are the lowest 8 bytes of N? (`qword:[14000F0A0]`)', answer: 'B766FCCA0A0EE35D', hint: '`log "{x:qword:[14000F0A0]}"`. In the dump the same bytes read 5D E3 0E 0A CA FC 66 B7: lowest byte first.' },
      ],
    },
    {
      kind: 'read',
      title: 'Check a real licence yourself',
      tldr: 'With N from the file and the licence kestrel bought, three lines of Python do what the program does.',
      body: `
Here is what you can pull out of the program, plus the one genuine licence the crew owns:

${code(vendorKey)}

Save it as \`rsalic64_vendor.py\` and do the check by hand:

${code(`
from rsalic64_vendor import N, E, KESTREL
print('%0256X' % pow(KESTREL, E, N))
`)}

It prints

${code(`
0001FFFFFFFF … FFFFFFFF006B65737472656C
`)}

\`00 01\`, a long run of \`FF\`, one \`00\`, then the name. That is the block the program builds at \`[rbp+20]\`. The padding is there so the message is as long as N and has only one possible form.

Now you have done the program's whole check outside the program. You hold N, e, a message and its valid signature. Everything except d.
`,
    },
    {
      kind: 'read',
      title: 'Why there is no keygen',
      tldr: 'Signing needs d, d needs the two primes, and the primes are 512 bits each.',
      body: `
A licence for \`patchwork\` is \`block("patchwork")^d mod N\`. You have the block and N. You do not have d.

Check the cheap ways out, because a lazy vendor leaves them open:

${code(`
from rsalic64_vendor import N
print(N.bit_length())                               # 1024
print(pow(2, N - 1, N) == 1)                        # False: N is not a prime
print(all(N % p for p in range(2, 1000000)))        # True: no factor below a million
`)}

No luck here: N is the product of two primes of 512 bits each. The public record for factoring a number of this kind stands below 1024 bits. A 512-bit RSA number fell in 1999, which is why 512-bit keys in old software are fair game today and this one is not.

And you cannot bend a licence you have. Change one bit of kestrel's licence and the result of the power is noise, as you saw with 256 ones.

So what is left?

- **Patch the compare.** Works, and you know how since Act 1. Every later check that uses the key has to be found and patched too.
- **Steal d.** Sometimes it leaks: a build server, a careless update, a key generator the vendor shipped by mistake.
- **Replace N.** The program trusts whoever knows the d that belongs to its N. Change N to one whose d you own, and every check in the program works for you, untouched.

The third one was the answer of the scene: a patch that swaps the key, and a keygen that signs with the new one.
`,
    },
    {
      kind: 'quiz',
      title: 'Swap, not skip',
      question: 'The program checks the licence at start-up, again when you save, and again in the export dialog. All three call the same RSA code. Why is replacing N the cleaner crack?',
      options: [
        'Because it makes the program faster',
        'Because one change of 128 bytes makes all three checks accept licences you can sign, with no check removed',
        'Because the program cannot notice a patch in its data section',
        'Because N is the private key',
      ],
      answer: 1,
      explain: 'The program does what it always did. It just trusts a different key now. All its checks keep running and all of them pass. A program can still notice the change, by checksumming its own key. That is the subject of a later mission.',
    },
    {
      kind: 'read',
      title: 'The crew key',
      tldr: 'Dump the vendor’s 128 bytes, write the crew’s N in their place, keep the byte order.',
      body: `
mov_eax made a key pair for the crew. Save this as \`rsalic64_crewkey.py\`:

${code(crewKey)}

Now the swap. First get the vendor's N out as the program stores it. In x64dbg, with the program loaded:

${code(`
savedata "C:\\ra\\n.bin", 14000F0A0, 80
`)}

That writes the 128 bytes to a file. The order matters: the program keeps the number **lowest byte first**. The first byte in the file, \`5D\`, is the last byte of N as you would write it.

A starter for the patcher:

${code(starter)}

One line is missing. When it is right, the script prints \`modulus replaced at file offset D8A0\`.

Test it at once: the patched program must now refuse kestrel's genuine licence. It no longer knows Blinksoft.
`,
    },
    {
      kind: 'upload',
      title: 'Hand in the patched program',
      intro: 'Drop your `rsalic64_crew.exe` here. patchwork reads the 128 bytes at the key and checks that the rest of the check is as it was.',
      accept: '.exe',
      check: checkRsaPatch,
      hints: [
        'The crew’s N must be written lowest byte first: `CREW_N.to_bytes(128, "little")`.',
        'If the check says the key is still Blinksoft’s: you uploaded the original, or the script wrote the old bytes back.',
        'Only the 128 bytes at file offset `D8A0` change. Leave the code alone: the point of this crack is that no check is removed.',
      ],
      win: 'The program now answers to the crew key. Every licence check in it is intact, and every one of them is ours.',
    },
    {
      kind: 'read',
      title: 'Sign',
      tldr: 'Build the block for a name, raise it to d modulo N. That is the keygen.',
      body: `
The keygen for a patched program is the signing half of RSA:

${code(`
from rsalic64_crewkey import D, N

def block(name):
    data = name.encode()
    return int.from_bytes(b'\\x00\\x01' + b'\\xff' * (125 - len(data)) + b'\\x00' + data, 'big')

def licence(name):
    return '%0256X' % pow(block(name), D, N)
`)}

The block is 128 bytes: \`00 01\`, then \`FF\` until 125 bytes minus the name are filled, one \`00\`, the name.

Test: the licence for \`abc\` starts with \`A0C3A52AD5D1EDA8\` and ends with \`E85A761E\`, and your patched program accepts it. The original refuses it.
`,
    },
    {
      kind: 'serial',
      title: 'Licences for the crew',
      intro: 'Sign a licence for each name with the crew key: 256 hex digits each.',
      names: ['kestrel', 'mov_eax', 'patchwork'],
      serialFor: rsaLicence,
      ignoreCase: true,
      hints: [
        'kestrel’s licence from Blinksoft does not count here: the patched program no longer accepts it. Sign a new one.',
        'The licence for kestrel starts with `0E69D77C07F444DA` and ends with `D4C03D4C`.',
        'Print with `%0256X`: a licence with leading zeros must still be 256 digits long.',
      ],
      win: 'Three licences, signed by OFFBY1, accepted by a program that thinks it is checking Blinksoft’s signature.',
    },
    {
      kind: 'read',
      title: 'What you can do now',
      tldr: 'Recognise public-key licensing, prove there is no keygen, and replace the key.',
      body: `
Keep the order of work. It is the same on every public-key target:

- **Recognise it.** Big-number code, the exponent 65537, a blob the size of a key. For elliptic curves the tell is different, the situation is the same: curve constants in place of a modulus, and a private number that is not in the file.
- **Try the cheap breaks.** Key too short, a factor that falls out, the same key used by an older version that leaked. Minutes of work, and now and then it pays.
- **Then decide: patch the check or own the key.** Owning the key is cleaner when the program checks in many places.

And know what vendors did about it, because you meet all three in this act:

- **Guard the key.** The program checksums its own N, often from several places. Swap the key and the guards fire.
- **Hide the check.** The RSA code and the compare run inside a virtual machine, so finding the 128 bytes is the hard part.
- **Tie the licence to more than a name.** Hardware numbers, a server that signs each activation.

Key replacement does not break RSA. It walks around it, because the program has to keep its trust somewhere you can reach.
`,
    },
  ],
}
