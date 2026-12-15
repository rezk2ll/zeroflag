// Act 3: tracing. Target maze64.exe (source targets/src/maze64.c, handlers from targets/maze_gen.py): a console
// program that runs 64 handlers through a pointer table; three of them carry the input, 61 are noise.
// Proof: (1) real x64dbg in the lab VM, hardware access breakpoints set one after another, rip read at every stop
// (tests/fixtures/maze/x64dbg_chain.txt); (2) targets/solutions/test_maze64.py with Frida 17: the Stalker block
// counter gives the same count for the same input, and the side-channel driver recovered the code in 171 runs,
// which the real program accepted (tests/fixtures/maze/runs.txt).
import type { Mission } from '../types'

export const d08: Mission = {
  id: 'd08',
  title: 'Follow the data',
  target: 'Maze 64',
  binary: 'maze64.exe',
  extras: ['maze_count.js', 'maze_sidechannel.py'],
  minutes: 55,
  xp: 600,
  skills: ['hardware access breakpoints', 'taint by hand', 'Frida Stalker', 'coverage', 'side channels'],
  brief: '64 handlers behind a table of pointers. 61 do nothing. Somewhere in there your code gets copied, changed, and judged. You will not read 64 functions. You follow your own bytes from buffer to buffer until they walk you to the compare. Then you do it again without looking at all, just by counting.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Which door',
      lines: [
        { who: 'patchwork', text: 'Maze 64. one argument, “Access denied.” main copies the code, then calls 64 functions through a table, then looks at one flag. all 64 look the same in Ghidra: shifts and multiplies on some array. i am on number 14 and i hate it.' },
        { who: 'mov_eax', text: 'stop reading. the program knows which ones matter: they are the ones that touch your input. so mark your input and see who touches it.' },
        { who: 'kestrel', text: 'big targets are all like this. a million instructions, a hundred that care about you. the skill is not reading faster. it is not reading.' },
      ],
    },
    {
      kind: 'read',
      title: 'The shape of it',
      tldr: 'One copy in, 64 indirect calls, one flag out. The static view tells you where the input starts and where the verdict is read. Nothing about the road between.',
      body: `
\`main\` at \`140001000\` is short:

- \`lstrcpynA\` copies your code into a global at \`140017030\`
- a loop takes 64 pointers from the table at \`140011030\` and does \`call rax\` on each, always with the same argument: a block of data at \`140017058\`
- then \`cmp dword ptr [1400170EC], 0\` picks the message

An indirect call through a table is where cross-references go to die: Ghidra shows 64 functions that nobody seems to call.

The obvious move is to watch the flag at \`1400170EC\`: break when something writes it. On a failing run that never fires. One single instruction in the file writes that flag, and it only runs when the code is **right**. With a wrong code the checker just returns. You cannot work back from a verdict that is delivered by doing nothing.

So start from the other end. Your input is the one thing in this process you fully control and can recognise.
`,
    },
    {
      kind: 'read',
      title: 'The access breakpoint',
      tldr: 'A hardware breakpoint on memory stops the program right after any instruction reads or writes that address. Four of them exist, the CPU does the watching, and the code is not changed.',
      body: `
A normal breakpoint says “stop when execution reaches this **instruction**”. A hardware breakpoint can say “stop when anything touches this **memory**”. The CPU has four debug registers for addresses (\`DR0\` to \`DR3\`) and checks them on every access, at full speed.

In x64dbg’s command bar:

\`\`\`
bph 140017030, r, 1
\`\`\`

Address, type, size. \`r\` means read or write (the CPU has no “read only”), \`w\` write only, \`x\` execute. Or right-click a byte in the dump: Breakpoint, Hardware, Access. \`bphc 140017030\` removes it.

Two things to know before you use it:

- it fires **after** the instruction. When x64dbg stops, the instruction that touched the memory is the one **above** the current line
- one byte is enough here. Whoever processes the code will touch its first byte

Start \`maze64.exe\` with the argument \`ABCDEFGHI\` (File, Change Command Line), put a normal breakpoint at \`140001050\` (the line after the \`lstrcpynA\` call) and run until you are there. The dump at \`140017030\` now shows \`41 42 43 44 45 46 47 48 49\`. Your bytes, marked.
`,
    },
    {
      kind: 'read',
      title: 'Buffer to buffer',
      tldr: 'Watch the input, find who reads it and where they write the result. Watch that. Repeat. Three hops and you are standing on the compare.',
      body: `
This is what we did in x64dbg, and where it stopped each time.

**Hop 1.** \`bph 140017030, r, 1\`, run. Stops at \`1400017FB\`. The line above, and the two that matter a few lines further down:

\`\`\`
1400017F4  movzx edx, byte ptr [140017030]
140001810  xor dl, r8b
140001813  mov byte ptr [rcx + rax + 0x40], dl
\`\`\`

Handler found: \`1400017F0\`. It XORs each byte with a key in \`r8b\` that starts at \`5A\` and grows by \`1D\` per byte, and stores the result at \`rcx + 40\`. \`rcx\` is the data block \`140017058\`, so the changed copy lives at \`140017098\`. Your data moved. Move the breakpoint.

**Hop 2.** \`bphc 140017030\`, then \`bph 140017098, r, 1\`, run. First stop \`140001817\`: that is the write we just read about, same handler. Run again: \`140002216\`.

\`\`\`
140002210  movzx r8d, byte ptr [rcx + rdx + 0x40]
140002216  add r8b, al
140002219  mov byte ptr [rcx + rdx + 0x68], r8b
\`\`\`

Second handler: \`1400021F0\`. It adds \`al\` to each byte, and \`al\` starts at 7 and grows by 3. Result goes to \`rcx + 68\`: \`1400170C0\`.

**Hop 3.** \`bphc 140017098\`, \`bph 1400170C0, r, 1\`, run. First the write at \`14000221E\`, then:

\`\`\`
140002BC0  movzx r8d, byte ptr [rcx + rax + 0x68]
140002BC6  cmp r8b, byte ptr [rax + rdx]
140002BCA  jne 0x140002be0
\`\`\`

There it is. Handler \`140002BA0\` compares your twice-changed bytes with a table. At that stop \`rdx\` was \`14001125D\` and \`r8\` was \`22\`: the \`A\` you typed, after both changes.

Three handlers out of 64, found in five runs of the F9 key once your bytes were in place. This is **taint tracking** done by hand: mark a value, follow every copy of it. Tools automate it. The idea is this and nothing more.
`,
    },
    {
      kind: 'hex',
      title: 'Undo it',
      intro: 'The table at `14001125D` holds `24 49 b1 f2 ad d2 52 93 26`. Forwards, byte i goes: XOR with `5A + 1D*i`, then add `3*i + 7`. Backwards: subtract first, then XOR. Hex answers.',
      rounds: [
        { ask: 'Byte 0 is `24`. Subtract 7.', answer: '1d', hint: '24 - 7.' },
        { ask: 'XOR that with the key `5A`. Which character code?', answer: '47', hint: '1D xor 5A. It is the letter G.' },
        { ask: 'Byte 1 is `49`. Subtract `3*1 + 7`.', answer: '3f', hint: '49 - 0A.' },
        { ask: 'The key for byte 1 is `5A + 1D`. XOR. Character code?', answer: '48', hint: '3F xor 77. The letter H.' },
        { ask: 'Check the trace: you typed `A` (`41`). XOR `5A`, add 7. What should `r8` have shown at the compare?', answer: '22', hint: '41 xor 5A = 1B, plus 7.' },
      ],
      win: 'G, H… and `22` is what x64dbg showed. Seven more bytes the same way and you have the code. Or keep reading and never do arithmetic again.',
    },
    {
      kind: 'quiz',
      title: 'Why forwards',
      question: 'Watching the result flag at `1400170EC` for writes found nothing. Why did following the input work where that failed?',
      options: [
        'Hardware breakpoints do not work on flags.',
        'The flag is only written on success, so a failing run never touches it. The input is touched on every run, by exactly the code that matters.',
        'The flag is in another process.',
      ],
      answer: 1,
      explain: 'Both directions are real techniques: backwards from the effect, forwards from the cause. Backwards needs the effect to happen, and with a wrong key the interesting effect is often “nothing”. Forwards always has something to hold on to, because the program must read your input to reject it. When one direction is silent, turn around.',
    },
    {
      kind: 'read',
      title: 'Count instead of look',
      tldr: 'Frida’s Stalker can count every block the program executes. The same input always gives the same number. A different number means the program did something different, and that is information.',
      body: `
Now the version with no disassembly at all. **Stalker** is Frida’s tracer: it copies the code of a thread block by block as it runs and lets you add to each block. Here: one call to a counter. \`maze_count.js\`:

\`\`\`js
// frida -f maze64.exe -l maze_count.js -q -t 3 -- CODE
// Counts how many basic blocks of the program itself run between "the code was copied" and "the verdict is printed".
// Frida's Stalker rewrites the code of a thread as it runs, so every block can be given an extra call: our counter.
const exe = Process.mainModule;
const first = exe.base, last = exe.base.add(exe.size);
let blocks = 0, following = false;

// run everything that is not the program at full speed, unwatched
for (const m of Process.enumerateModules()) if (!m.base.equals(exe.base)) Stalker.exclude(m);

Interceptor.attach(Process.getModuleByName('kernel32.dll').getExportByName('lstrcpynA'), {
  onEnter() {                                   // main copies the code: start watching this thread
    if (following) return;
    following = true;
    Stalker.follow(this.threadId, {
      transform(iterator) {                     // called once for each new block, before it first runs
        let ins = iterator.next();
        if (ins.address.compare(first) >= 0 && ins.address.compare(last) < 0)
          iterator.putCallout(() => { blocks++; });
        while (ins !== null) { iterator.keep(); ins = iterator.next(); }
      }
    });
  }
});

Interceptor.attach(Process.getModuleByName('ucrtbase.dll').getExportByName('puts'), {
  onEnter() {                                   // the verdict is about to be printed: stop and report
    if (!following) return;
    Stalker.unfollow(this.threadId);
    console.log('blocks ' + blocks);
  }
});
\`\`\`

\`\`\`
frida -f maze64.exe -l maze_count.js -q -t 3 -- AAAA
\`\`\`

Some counts from our run:

\`\`\`
blocks("AAAA") = 551
blocks("AAAAAAAAA") = 562
blocks("GAAAAAAAA") = 564
blocks("GHAAAAAAA") = 566
blocks("ZZZZZZZZZ") = 562
\`\`\`

Read them like a detective:

- \`AAAA\` twice: 551 and 551. The 61 noise handlers do the same thing on every run. Noise that is constant is not noise
- nine wrong characters: 562. Nine \`Z\`: 562. Wrong is wrong, whatever the letters
- first character \`G\`: 564. First two right: 566

The program just told you that \`G\` is right, and it did so through a number that has nothing to do with its output. That is a **side channel**: the check leaves at the first wrong byte, so every right byte buys one more turn of its loop, and a turn is two blocks.
`,
    },
    {
      kind: 'read',
      title: 'Let it talk',
      tldr: 'Try every character at position one, keep the one that raises the count, go to position two. 9 positions × 36 characters at most, instead of 36 to the power of 9.',
      body: `
\`maze_sidechannel.py\` does that with Frida’s Python API, one program start per guess:

\`\`\`python
# usage: python maze_sidechannel.py maze64.exe      (pip install frida-tools; maze_count.js next to this file)
# Recovers the code of Maze 64 without reading any of its code: it only counts executed blocks.
# A check that leaves at the first wrong character runs a little longer for every right one.
import os, sys, threading, frida

EXE = os.path.abspath(sys.argv[1])
JS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'maze_count.js')).read()
ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
runs = 0

def blocks(code):
    """start the program with this code under Frida and return the block count maze_count.js reports"""
    global runs; runs += 1
    got, done = [], threading.Event()
    pid = frida.spawn([EXE, code], stdio='pipe')
    session = frida.attach(pid)
    script = session.create_script(JS)
    def log(level, text):
        if text.startswith('blocks '): got.append(int(text.split()[1])); done.set()
    script.set_log_handler(log)
    script.load(); frida.resume(pid); done.wait(20)
    try: frida.kill(pid)
    except frida.ProcessNotFoundError: pass
    return got[0]

# 1. the length. Longer input always means more blocks (the copy loops run longer), so the count itself says
#    nothing: look at the steps. One length gains more than its neighbours: there the check went further
by_length = {n: blocks('A' * n) for n in range(1, 17)}
print('blocks by length:', ' '.join('%d:%d' % kv for kv in by_length.items()))
steps = {n: by_length[n] - by_length[n - 1] for n in range(2, 17)}
print('gained per extra character:', ' '.join('%d:+%d' % kv for kv in steps.items()))
length = max(steps, key=steps.get)
print('length', length)

# 2. one position at a time: the character that makes the count jump is right
code = ''
for pos in range(length):
    base = None
    for ch in ALPHABET:
        n = blocks((code + ch).ljust(length, '.'))
        if base is None: base = n; first = ch; continue
        if n != base:                            # this one differs from the first try: one of the two is right
            code += ch if n > base else first; break
    else: sys.exit('no character stands out at position %d' % pos)
    print('%-*s  %d blocks' % (length, code, max(n, base)))
print('code %s after %d runs' % (code, runs))
\`\`\`

Our run:

\`\`\`
blocks by length: 1:545 2:547 3:549 4:551 5:553 6:555 7:557 8:559 9:562 10:563 11:565 12:567 13:569 14:571 15:573 16:575
gained per extra character: 2:+2 3:+2 4:+2 5:+2 6:+2 7:+2 8:+2 9:+3 10:+1 11:+2 12:+2 13:+2 14:+2 15:+2 16:+2
length 9
G          564 blocks
GH         566 blocks
GH0        568 blocks
GH0S       570 blocks
GH0ST      572 blocks
GH0STW     574 blocks
GH0STW1    576 blocks
GH0STW1R   578 blocks
GH0STW1RE  579 blocks
code GH0STW1RE after 171 runs
\`\`\`

171 program starts, 19 seconds. Trying all codes of that length blind would be 36⁹: about a hundred thousand billion.

The length step is worth a second look. The count grows by 2 with **every** extra character, right length or not: the two copying handlers loop once more. So “the biggest count” says nothing. What stands out is the step: length 9 gains 3 where every other length gains 2 (the check got past its length test), and length 10 gives that one back. Real side channels always look like this: a small signal sitting on top of a slope you have to subtract first.

And what the script never needed: the address of the check, the XOR key, the additions, the table. It would work unchanged if all three handlers were virtualised.
`,
    },
    {
      kind: 'hex',
      title: 'The code',
      intro: 'From the trace and the arithmetic, or from the counter. Then give it to the real program.',
      rounds: [
        { ask: 'How long is the code? Decimal.', answer: '9', hint: 'The one length that gains 3 blocks instead of 2.' },
        { ask: 'The code?', answer: 'gh0stw1re', hint: 'The last line of the side-channel run. The third character is a zero.' },
      ],
      win: '`maze64.exe GH0STW1RE` answers “Access granted. Welcome back.”',
    },
    {
      kind: 'quiz',
      title: 'Close the channel',
      question: 'You are Blinksoft. Which change kills the counting attack?',
      options: [
        'Add 200 more noise handlers.',
        'Compare all bytes always and combine the results (OR the differences together, test once at the end), or hash the input and compare hashes. Then the amount of work no longer depends on how much of the guess is right.',
        'Print the error message later.',
      ],
      answer: 1,
      explain: 'More constant noise changes nothing: the same input still gives the same count and the difference between two guesses is still there. The leak is the early exit. A compare that always does the same work for every input is called constant-time, and it is the reason serious code never checks a secret with `memcmp` or `strcmp`. The same attack works with a stopwatch instead of a block counter, over a network, against real servers.',
    },
    {
      kind: 'chat',
      title: 'Not reading',
      lines: [
        { who: 'patchwork', text: 'three stops with the access breakpoint. or zero stops and a counter. and i read fourteen junk functions by hand first.' },
        { who: 'mov_eax', text: 'you only do that once. ask the program two questions before you read anything: who touches my input, and what changes when my input changes.' },
        { who: 'kestrel', text: 'one thing was still annoying: every hop was a fresh run. next you record the run once and walk it backwards.' },
      ],
    },
  ],
}
