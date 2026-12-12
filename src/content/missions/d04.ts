// Act 3: scripting. Target whisper64.exe (source targets/src/whisper64.c, strings from targets/whisper_gen.py): a console
// program whose 22 strings are all encrypted. Proof: targets/solutions/test_whisper64.py in the lab VM (the program's five
// behaviours; the Ghidra script below run headless through PyGhidra, all 22 strings right, three call sites reported as
// not constant; both debugger techniques replayed with our own debugger). The two x64dbg scripts were then run in
// x64dbg itself in the VM: tests/fixtures/whisper/x64dbg_log.txt and x64dbg_all.txt are its Log tab. The first script
// was entered command by command, the second loaded as a file (scriptload, scriptrun). Every script and every output
// line below is checked against those files by tests/act3.test.ts. Not replayed: the clicks (Script Manager, Script tab).
import { checkWhisperStrings } from '@/lib/checks'
import type { Mission } from '../types'

export const d04: Mission = {
  id: 'd04',
  title: 'Script the tools',
  target: 'Whisper 64',
  binary: 'whisper64.exe',
  extras: ['whisper_strings.py', 'whisper_log.txt', 'whisper_all.txt'],
  minutes: 45,
  xp: 500,
  skills: ['Ghidra scripting', 'x64dbg scripts', 'string decryption', 'logging breakpoints'],
  brief: 'Not one readable string in the file. Twenty-two encrypted ones and a single routine that decrypts them. You get all of them three ways: a Ghidra script that redoes the cipher, a breakpoint that listens, and a debugger script that makes the program do the work.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Nothing to read',
      lines: [
        { who: 'patchwork', text: 'Whisper 64, Blinksoft’s notes thing. console program, asks for a password. i went looking for the “Wrong password” string like every time. there are no strings. none.' },
        { who: 'mov_eax', text: 'they encrypted all of them. everything on screen comes out of one function. malware does the same, so does every protector. you could decrypt them by hand, one by one.' },
        { who: 'kestrel', text: 'or you write twenty lines once and never do it by hand again. the tools are programmable. today you program them.' },
      ],
    },
    {
      kind: 'read',
      title: 'One function, twenty callers',
      tldr: 'Whatever gets printed was returned by FUN_1400011c0(number). That function is the whole string protection.',
      body: `
Run it once: a banner, \`Password: \`, and “Wrong password.” for anything you type. Load it into Ghidra. **Search → For Strings** shows compiler leftovers and nothing of that.

So go from the output. \`puts\` is imported; its references lead to code like this (real decompiler output):

\`\`\`c
  pcVar1 = (char *)FUN_1400011c0(8);
  puts(pcVar1);
  pcVar1 = (char *)FUN_1400011c0(9);
  puts(pcVar1);
\`\`\`

A number goes in, text comes out. \`FUN_1400011c0\` has 20 callers. The function:

\`\`\`c
  uVar4 = DAT_140014330 & 7;
  lVar7 = (longlong)param_1;
  uVar3 = *(ushort *)(&DAT_14000e280 + lVar7 * 4);
  bVar1 = (&DAT_14000e282)[lVar7 * 4];
  bVar2 = (&DAT_14000e283)[lVar7 * 4];
  uVar8 = 1;
  if (1 < bVar1) {
    uVar8 = (ulonglong)bVar1;
  }
  cVar6 = -bVar2;
  uVar9 = 0;
  DAT_140014330 = DAT_140014330 + 1;
  do {
    bVar5 = (&DAT_14000e010)[uVar3 + uVar9] ^ bVar2 ^ 0xa5;
    (&DAT_140014030)[uVar9 + uVar4 * 0x60] = (bVar5 << 3 | bVar5 >> 5) + cVar6;
    uVar9 = uVar9 + 1;
    cVar6 = cVar6 + -5;
  } while (uVar8 != uVar9);
\`\`\`

Read it with what **Name things** taught you:

- \`14000E280\` is a table of 4-byte records, indexed by the number: a 2-byte **offset**, a 1-byte **length**, a 1-byte **key**
- \`14000E010\` is one blob with all the encrypted text; the offset points into it
- each byte: XOR with the key and with \`A5\`, rotate left 3 (\`x << 3 | x >> 5\` on a byte is a rotate), then subtract the key and 5 times the position (\`cVar6\` starts at minus the key and loses 5 each round)
- the result goes into one of 8 buffers of 60 hex bytes, taken in turn (\`DAT_140014330 & 7\`), so the last few results stay alive

Ghidra calls the function \`void\` while every caller uses its result: the buffer address is in \`rax\` at the end, and the decompiler did not see it as a return value. You know by now what to do with a decompiler’s opinion.

Every string has its own key, so no single XOR over the blob shows anything. That is the point of the scheme, and it is also all there is to it.
`,
    },
    {
      kind: 'hex',
      title: 'One character by hand',
      intro: 'String number 3. Its table record (at file offset `D680 + 3 × 4`) is `5D 00 0A 8E`. Hex answers.',
      rounds: [
        { ask: 'The key of string 3?', answer: '8e', hint: 'Offset 5D, length 0A, then the key.' },
        { ask: 'The first encrypted byte is `F0`. `F0 XOR 8E XOR A5`?', answer: 'db', hint: 'F0 XOR 8E = 7E. 7E XOR A5.' },
        { ask: 'Rotate `DB` left by 3.', answer: 'de', hint: 'DB is 1101 1011. The three top bits come back in at the bottom: 1101 1110.' },
        { ask: 'Minus the key (position 0, so nothing else). Which byte?', answer: '50', hint: 'DE − 8E.' },
      ],
      win: '`50` is “P”. The string is “Password: ”. One character took you four steps, and there are 618 bytes in the blob.',
    },
    {
      kind: 'read',
      title: 'Way one: a Ghidra script',
      tldr: 'Find every call of the decryptor, read the number in front of it, decrypt, write the text as a comment next to the call.',
      body: `
A Ghidra script is a Python file that runs inside Ghidra with the program at its fingertips. The functions you need are few:

- \`getReferencesTo(address)\`: everything that points there (here: the calls)
- \`getInstructionBefore(address)\`, and on an instruction \`getMnemonicString()\`, \`getScalar(n)\`: read the code
- \`getBytes(address, count)\`: read the file’s bytes (signed, Java style: mask with \`& 0xFF\`)
- \`setEOLComment(address, text)\`: write into the listing

The argument is in \`ecx\` (first argument, x64 convention), and the compiler loads it right before the call: \`MOV ECX, 8\` then \`CALL\`. So the script looks one instruction back.

\`whisper_strings.py\`:

\`\`\`python
# Ghidra script: decrypts every string of whisper64.exe.
# Finds each call of the decryptor, reads the number it is called with, decrypts that string from the table
# and writes it next to the call as a comment. Run it from the Script Manager, or without the window:
#   python -c "import pyghidra; pyghidra.run_script('whisper64.exe', 'whisper_strings.py')"
# @category ZeroFlag
# @runtime PyGhidra
DECRYPT, TABLE, BLOB, COUNT = 0x1400011C0, 0x14000E280, 0x14000E010, 22
def at(va): return toAddr('%X' % va)                                    # a 64-bit number does not fit toAddr(int)

def decrypt(number):
    entry = getBytes(at(TABLE + 4 * number), 4)                      # offset (2 bytes), length, key
    offset, length, key = (entry[0] & 0xFF) | (entry[1] & 0xFF) << 8, entry[2] & 0xFF, entry[3] & 0xFF
    text = ''
    for i, e in enumerate(getBytes(at(BLOB + offset), length)):
        v = (e & 0xFF) ^ key ^ 0xA5
        v = (v << 3 | v >> 5) & 0xFF                                     # rol 3
        text += chr((v - key - i * 5) & 0xFF)
    return text

seen = set()
for ref in getReferencesTo(at(DECRYPT)):
    if not ref.getReferenceType().isCall(): continue
    call = ref.getFromAddress()
    before = getInstructionBefore(call)                                  # we want:  MOV ECX, number
    constant = before.getScalar(1)                                       # None when the second operand is no number
    if before.getMnemonicString() == 'MOV' and before.getDefaultOperandRepresentation(0) == 'ECX' and constant is not None:
        number = int(constant.getValue()); seen.add(number)
        setEOLComment(call, '"%s"' % decrypt(number))
        print('%s  %2d  "%s"' % (call, number, decrypt(number)))
    else:
        print('%s   ?  the number is not a constant here: %s' % (call, before))
for number in range(COUNT):
    if number not in seen: print('no constant call  %2d  "%s"' % (number, decrypt(number)))
\`\`\`

**Window → Script Manager**, create a new script (PyGhidra), paste, run. Or without the window, the one line from its header. Some of what it prints:

\`\`\`
140001022   ?  the number is not a constant here: MOV ECX,EBX
14000109d   7  "--crew-diag"
140001156   6  "tuesday-is-patch-day"
1400012e1   ?  the number is not a constant here: MOVZX ECX,byte ptr [0x14000e2d8]
no constant call  20  "BLINK-INTERNAL-7731"
no constant call  21  "support@blinksoft.example"
\`\`\`

17 call sites get their string written next to them in the listing. Three call sites pass no constant: one is the banner loop (\`MOV ECX,EBX\`, a loop counter), two read the number from a small table in memory. A script that only trusted call sites would have missed five strings. The last loop walks the table itself and prints what no constant call asked for: numbers 0, 1, 2 and the two that sat behind the table, 20 and 21.

How many records? The blob is \`26A\` bytes, and record 21 says offset \`251\`, length \`19\`: \`251 + 19 = 26A\`. It ends exactly where the blob ends. 22 records.
`,
    },
    {
      kind: 'quiz',
      title: 'One instruction back',
      question: 'The script takes the number from the instruction right before the call. When does that go wrong without any warning?',
      options: [
        'Never. The argument register is always loaded right before the call.',
        'When some other instruction sits between the load and the call, or when a jump lands between them: then the instruction before the call is not the one that set the number, or not the only one.',
        'When the program is 32-bit.',
      ],
      answer: 1,
      explain: 'Our script is safe because it refuses everything that is not exactly `MOV ECX, constant` and tells you so: a loud “I do not know” beats a quiet wrong string. Optimised code loads arguments early, reuses registers, and merges branches before a shared call. The grown-up version asks the decompiler for the argument’s value at the call (constant propagation is its job), or emulates the block. Same idea, better eyes.',
    },
    {
      kind: 'read',
      title: 'Way two: listen',
      tldr: 'A breakpoint on the decryptor’s ret that never stops and logs rax. Three lines of x64dbg script. It only hears what runs.',
      body: `
You do not need to understand a cipher to read its output. The decryptor ends at \`14000125A\` with a \`ret\`, and at that moment \`rax\` points at the finished text. x64dbg breakpoints can log and can be told never to pause. \`whisper_log.txt\`:

\`\`\`
// whisper_log.txt - x64dbg script: log every string Whisper 64 decrypts while it runs.
// A breakpoint on the ret of the decryptor that never stops: it only writes the result (rax) to the Log tab.
bp 14000125A
SetBreakpointLog 14000125A, "decrypted: {s:rax}"
SetBreakpointCondition 14000125A, 0
run
\`\`\`

Type the lines into the command bar one by one, or load the file in the **Script** tab and run it. \`{s:rax}\` prints the string that rax points to; a break condition of \`0\` means “never pause”. The **Log** tab, from our run:

\`\`\`
decrypted: "Whisper 64 - Blinksoft secure notes"
decrypted: "build 4.2.117 (retail)"
decrypted: "------------------------------------"
decrypted: "debugger found, bye"
\`\`\`

(x64dbg stops at the TLS callback and the entry breakpoint first; press run again.)

Four strings. Three lines of banner, and then the program noticed the debugger, said so, and left. That is the price of listening: you get what **this run** decrypts, and this run was a lie. You could hide the debugger (**Debugger detected**) and hear the password prompt next. You would still never hear the expiry message, the diagnostics, or the two strings behind the table.

Dynamic sees what happens. Static sees what can happen.
`,
    },
    {
      kind: 'read',
      title: 'Way three: make it work for you',
      tldr: 'Stop the program anywhere, point RIP at the decryptor, put a number in rcx, run to the ret. Twenty-two times, in a script.',
      body: `
The decryptor is a pure function: number in, text out, and it touches nothing but its own tables. So you can call it yourself. In a stopped process that means: set \`rip\` to its first instruction, set \`rcx\` to the number, let it run to its \`ret\`, read \`rax\`. Never execute the \`ret\`: just set \`rip\` again for the next number. The function’s pushes and pops balance, so restoring \`rsp\` each time keeps the stack where it was.

\`whisper_all.txt\`:

\`\`\`
// whisper_all.txt - x64dbg script: make Whisper 64 decrypt all 22 of its strings, without running its main.
// Load the program, let it stop once (TLS callback or entry breakpoint), then run this from the Script tab.
bc
bp 14000125A
var i
var stack
mov i, 0
mov stack, csp
again:
mov cip, 1400011C0
mov csp, stack
mov rcx, i
run
log "{d:i}  {s:rax}"
inc i
cmp i, 16
jb again
ret
\`\`\`

x64dbg script is small: one command per line, \`var\` declares a variable, numbers are hex (\`16\` is 22), \`cip\` and \`csp\` are RIP and RSP, labels end in a colon, \`run\` waits until the program pauses again. \`bc\` first, because the never-pausing breakpoint from way two would let \`run\` go on forever.

From our Log tab (x64dbg doubles backslashes when it prints):

\`\`\`
5  "Access granted. Opening the vault..."
6  "tuesday-is-patch-day"
7  "--crew-diag"
19  "usage: whisper64.exe [options]"
20  "BLINK-INTERNAL-7731"
21  "support@blinksoft.example"
\`\`\`

All 22, and \`main\` never ran, so no debugger check, no password, no date. And you did not need one line of the cipher: two addresses, the first instruction and the \`ret\`.

When the vendor changes the cipher next month, way one needs a rewrite. Way three needs two new addresses.
`,
    },
    {
      kind: 'quiz',
      title: 'Pick the tool',
      question: 'A sample decrypts its strings with a routine that also reads a key from a server it contacted earlier. Which way gets you the strings?',
      options: [
        'Way one: redo the cipher in a Ghidra script.',
        'Way two or three, on a run that got the key, since the key only exists in a live process. Way one works again once you have dumped that key.',
        'None. Without the server the strings are gone.',
      ],
      answer: 1,
      explain: 'Static scripts need every input in the file. The moment an input only exists at run time (a key from the network, a value derived from the machine, a table built at startup), you take it from a live process. Then the choice is between listening and calling, and calling only works when the routine is free of side effects. The usual job is a mix: dump the missing input dynamically, then decrypt everything statically and write it into the database, where it stays.',
    },
    {
      kind: 'hex',
      title: 'What did it say',
      intro: 'From your output. Text answers, typed exactly (lower case is fine).',
      rounds: [
        { ask: 'String 6: the password.', answer: 'tuesday-is-patch-day', hint: 'Called at `140001156`, right before the compare.' },
        { ask: 'String 7 is compared with the first command-line argument. The hidden switch?', answer: '--crew-diag', hint: 'Called at `14000109d`.' },
        { ask: 'String 20 is reached through the table only. What is it?', answer: 'blink-internal-7731', hint: 'It is in the “no constant call” lines.' },
      ],
      win: 'Try them: the password opens the vault, the switch prints where the licence server lives. Nobody was meant to find either.',
    },
    {
      kind: 'upload',
      title: 'Hand in the strings',
      intro: 'Save what your script printed (any of the three ways, or your own) as a text file and drop it here. All 22 strings must be in it. Layout does not matter.',
      accept: '.txt,.log',
      check: checkWhisperStrings,
      hints: [
        'Ghidra: copy the console. x64dbg: `LogRedirect "C:\\strings.txt"` in the command bar before you run the script, `LogRedirectStop` after.',
        'Only four strings? That is the listening breakpoint on a debugged run. Use way one or three.',
        '17 strings? Your script trusts call sites only. Walk the table: 22 records of 4 bytes at `14000E280`.',
      ],
      win: 'All 22. The file has no secrets left.',
    },
    {
      kind: 'chat',
      title: 'Twenty lines',
      lines: [
        { who: 'patchwork', text: 'the support address, the licence server, the internal build id. all of it sitting in a file they thought said nothing.' },
        { who: 'mov_eax', text: 'encrypting strings buys them an afternoon, against somebody who scripts. keep the three ways apart in your head: redo it, listen to it, drive it. everything from here on is one of those.' },
        { who: 'kestrel', text: 'next one drives a program from outside without a debugger at all. Frida.' },
      ],
    },
  ],
}
