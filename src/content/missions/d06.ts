// Act 3: emulation. Target relay64.exe (source targets/src/relay64.c): a console program that makes the right serial
// itself, from a table whose seed is mixed with the PEB's BeingDebugged byte. Proof: targets/solutions/test_relay64.py in
// the lab VM with Unicorn 2.1.4: the script below made serials for six names without the program running, and the real
// program accepted each; under a debugger it refused the right serial and accepted the one the emulator makes with
// BeingDebugged = 1; the three "leave a piece out" runs gave the messages quoted (tests/fixtures/relay/emu_runs.txt).
import { relaySerial } from '@/lib/checks'
import type { Mission } from '../types'

export const d06: Mission = {
  id: 'd06',
  title: 'Emulate the hard part',
  target: 'Relay 64',
  binary: 'relay64.exe',
  extras: ['relay_emu.py'],
  minutes: 50,
  xp: 550,
  skills: ['Unicorn', 'emulation', 'PE loading by hand', 'TEB and PEB', 'stubbing imports'],
  brief: 'This one never says “debugger found”. It just hands a different serial to anyone who watches. So you stop watching: lift two functions out of the file, build them a fake world of five pieces, and run them on a CPU that has no operating system to ask.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'It worked on my machine',
      lines: [
        { who: 'patchwork', text: 'Relay 64. it builds the right serial in memory and compares. so i put a breakpoint on the compare, read the right serial for “kestrel”, done. except outside the debugger that serial is “Invalid”.' },
        { who: 'mov_eax', text: 'because it was never the right serial. the program saw your debugger and did the whole calculation with other numbers. no message, no exit. it let you leave with a fake.' },
        { who: 'kestrel', text: 'you can hide the debugger. or you take the calculation away from the program and run it where nothing can be detected, because nothing is there. learn that one. it also works on firmware, on malware you would rather not start, on code for a CPU you do not own.' },
      ],
    },
    {
      kind: 'read',
      title: 'Where the lie is',
      tldr: 'One instruction reads a byte from the PEB and mixes it into the seed of a table. Everything after that is honest arithmetic on a poisoned table.',
      body: `
\`relay64.exe NAME SERIAL\` answers “Registered to NAME.” or “Invalid serial.” In Ghidra, \`main\` calls two functions before the compare:

- \`140001000\`: fills a 256-byte table at \`140014030\` from a seed
- \`140001060\`: mixes the name with that table for four rounds and writes \`XXXX-XXXX-XXXX\`

Right after its \`push rbp\` / \`mov rbp, rsp\`, the first one does this:

\`\`\`
140001004  65 48 8b 04 25 60 00 00 00   mov rax, qword ptr gs:[0x60]
\`\`\`

On 64-bit Windows \`gs\` points at the thread’s **TEB**, and at offset \`60\` the TEB holds a pointer to the process’s **PEB**. Byte 2 of the PEB is \`BeingDebugged\`: the very byte \`IsDebuggerPresent\` returns. The program reads it without calling anything, multiplies it by \`01010101\` and XORs it into the seed. No debugger: seed untouched. Debugger: another seed, another table, another serial for every name.

We checked on the real thing: the right serial for “kestrel”, given to the program while a debugger has it, comes back as invalid.

And in the file the table is all zeros. It only exists after the first function ran. Whatever computes serials needs that function’s result first.
`,
    },
    {
      kind: 'read',
      title: 'A CPU and nothing else',
      tldr: 'Unicorn executes instructions on memory you give it. No loader, no Windows, no DLLs, no stack. Whatever the code expects, you build.',
      body: `
**Unicorn** is the CPU core of QEMU as a library: \`pip install unicorn\`. You map memory, write bytes into it, set registers, and say “run from here until there”. That is all it does, and that is the point: the code runs with no process around it. Nothing to attach to, nothing to detect, nothing it can call for help.

So before two functions of a Windows program will run, you play Windows. For these two that is five pieces:

1. **The image.** A PE file on disk is packed tighter than in memory. Each section has a file offset and its own address; copy each one to where the loader would put it.
2. **A stack.** \`push\`, \`call\` and \`ret\` need memory under \`rsp\`.
3. **The TEB and PEB.** The code reads \`gs:[60]\`. Give \`gs\` a base, put a pointer at offset 60, and decide what the byte behind it says. That byte is now yours.
4. **The import.** The second function calls \`lstrlenA\` through the import table. There is no kernel32 here. You do its job yourself.
5. **A way to call and a place to stop.** Arguments in \`rcx\` and \`rdx\`, a return address on the stack that leads to a spot where the emulator halts.

Miss one and the emulator tells you precisely where it fell over. Mostly.
`,
    },
    {
      kind: 'hex',
      title: 'Two addresses',
      intro: 'The import call is `ff 15 49 0d 01 00` at `140001079`: `call qword ptr [rip + 10D49]`. Hex answers.',
      rounds: [
        { ask: '`rip` already points behind the instruction when the address is formed. The instruction is 6 bytes. `rip`?', answer: '14000107f', hint: '140001079 + 6.' },
        { ask: 'Add the displacement `10D49`. The slot the call reads its target from?', answer: '140011dc8', hint: '14000107F + 10D49.' },
        { ask: 'In the file that slot holds `1205C`: where the loader looks up the name, as an offset from the image base. If nobody fills the slot, where does the call go?', answer: '1205c', hint: 'It calls whatever number is in the slot.' },
      ],
      win: 'An import slot is a pointer the loader overwrites at startup. No loader, no overwrite: the call jumps to address `1205C`, where nothing is mapped.',
    },
    {
      kind: 'read',
      title: 'The script',
      tldr: 'Sixty-four lines: the five pieces in order, then two calls. It prints the serial for any name without the program ever starting.',
      body: `
\`relay_emu.py\`:

\`\`\`python
# usage: python relay_emu.py relay64.exe NAME [--debugged] [--no-init] [--no-teb] [--no-iat]
# Runs two functions of Relay 64 in Unicorn (pip install unicorn) and prints the serial they make for NAME.
# The program itself never starts. The --no-... switches leave one piece of the setup out, to see how it fails.
import struct, sys
from unicorn import Uc, UcError, UC_ARCH_X86, UC_MODE_64, UC_HOOK_CODE
from unicorn.x86_const import UC_X86_REG_RSP, UC_X86_REG_RCX, UC_X86_REG_RDX, UC_X86_REG_RAX, UC_X86_REG_RIP, UC_X86_REG_GS_BASE

INIT_TABLE, MAKE_SERIAL = 0x140001000, 0x140001060       # found in Ghidra
IAT_LSTRLENA = 0x140011DC8                               # the slot  call qword ptr [...]  reads at 140001079
STACK, SCRATCH, FAKE_API, TEB, PEB, DONE = 0x10000000, 0x20000000, 0x30000000, 0x40000000, 0x40001000, 0x50000000

exe, name = sys.argv[1], sys.argv[2]
flags = set(sys.argv[3:])
data = open(exe, 'rb').read()
uc = Uc(UC_ARCH_X86, UC_MODE_64)

# 1. the program's memory, laid out the way the loader would: every section at its own address
pe = struct.unpack_from('<I', data, 0x3C)[0]
sections, opt_size = struct.unpack_from('<H', data, pe + 6)[0], struct.unpack_from('<H', data, pe + 20)[0]
base, image_size = struct.unpack_from('<Q', data, pe + 48)[0], struct.unpack_from('<I', data, pe + 80)[0]
uc.mem_map(base, (image_size + 0xFFF) & ~0xFFF)
for i in range(sections):
    vsize, rva, rsize, raw = struct.unpack_from('<IIII', data, pe + 24 + opt_size + 40 * i + 8)
    uc.mem_write(base + rva, data[raw:raw + min(rsize, vsize)])

# 2. a stack, and a scratch page for our own strings
uc.mem_map(STACK, 0x10000)
uc.mem_map(SCRATCH, 0x1000)

# 3. the TEB and the PEB: gs:[60h] must lead to a byte that says "no debugger" (or, with --debugged, "debugger")
if '--no-teb' not in flags:
    uc.mem_map(TEB, 0x2000)
    uc.mem_write(TEB + 0x60, struct.pack('<Q', PEB))
    uc.mem_write(PEB + 2, b'\\x01' if '--debugged' in flags else b'\\x00')
    uc.reg_write(UC_X86_REG_GS_BASE, TEB)

# 4. the one imported function: there is no kernel32 here, so the slot gets the address of a page of ours,
#    and when the program arrives there we do lstrlenA's job in Python and return for it
def fake_lstrlena(uc, address, size, user):
    text = uc.reg_read(UC_X86_REG_RCX); n = 0
    while uc.mem_read(text + n, 1)[0]: n += 1
    uc.reg_write(UC_X86_REG_RAX, n)
    rsp = uc.reg_read(UC_X86_REG_RSP)                     # ret: pop the return address into rip
    uc.reg_write(UC_X86_REG_RIP, struct.unpack('<Q', uc.mem_read(rsp, 8))[0])
    uc.reg_write(UC_X86_REG_RSP, rsp + 8)
if '--no-iat' not in flags:
    uc.mem_map(FAKE_API, 0x1000)
    uc.mem_write(IAT_LSTRLENA, struct.pack('<Q', FAKE_API))
    uc.hook_add(UC_HOOK_CODE, fake_lstrlena, begin=FAKE_API, end=FAKE_API)

def call(function, rcx=0, rdx=0):
    """run one function of the program to its ret: the return address we push is where the emulator stops"""
    rsp = STACK + 0x8000
    uc.mem_write(rsp, struct.pack('<Q', DONE))
    uc.reg_write(UC_X86_REG_RSP, rsp); uc.reg_write(UC_X86_REG_RCX, rcx); uc.reg_write(UC_X86_REG_RDX, rdx)
    uc.emu_start(function, DONE)

try:
    if '--no-init' not in flags: call(INIT_TABLE)
    uc.mem_write(SCRATCH, name.encode() + b'\\0')
    call(MAKE_SERIAL, SCRATCH, SCRATCH + 0x100)
    print(bytes(uc.mem_read(SCRATCH + 0x100, 14)).decode())
except UcError as e:
    print('emulation stopped at %X: %s' % (uc.reg_read(UC_X86_REG_RIP), e))
\`\`\`

The parts worth a second look:

- **the fake API**: the slot gets the address of an empty page of ours. A code hook fires when execution reaches it; Python counts the string, puts the length in \`rax\`, and performs the \`ret\` by hand (read the return address off the stack, raise \`rsp\` by 8)
- **the stop address**: \`DONE\` is never mapped. It only has to be the return address, because \`emu_start(begin, until)\` halts when \`rip\` gets there
- **the order**: first the table function, then the serial function, in the same memory, like \`main\` does

\`\`\`
relay_emu.py kestrel   ->  F9C5-B2F9-C155
relay_emu.py mov_eax   ->  A2F3-1A19-2BD0
relay_emu.py Off By One   ->  49E0-6F47-DDFE
\`\`\`

Each of those went into the real program afterwards: “Registered to kestrel.” and so on, for six names.
`,
    },
    {
      kind: 'read',
      title: 'Break it on purpose',
      tldr: 'Leave one piece out and read the error. Two of the three shout. The third is silent, and that is the one that costs you a day.',
      body: `
The script has a switch for each piece.

**No TEB:**

\`\`\`
relay_emu.py kestrel --no-teb  ->  emulation stopped at 140001004: Invalid memory read (UC_ERR_READ_UNMAPPED)
\`\`\`

Stopped at \`140001004\`, the \`mov rax, gs:[0x60]\`. With no base for \`gs\` it reads address 60, which is nothing. The address of the fault is the instruction that needed the missing piece. Read it, see \`gs\`, know what to build.

**No import stub:**

\`\`\`
relay_emu.py kestrel --no-iat  ->  emulation stopped at 1205C: Invalid memory fetch (UC_ERR_FETCH_UNMAPPED)
\`\`\`

A **fetch** error, at \`1205C\`: the CPU tried to execute there. That is the number from the slot, the one you worked out a step ago. A fetch from a small odd address right after an indirect \`call\` means an import nobody resolved.

**No table function:**

\`\`\`
relay_emu.py kestrel --no-init  ->  AE19-B86B-484B
\`\`\`

No error at all. A well-formed serial, computed from a table of zeros, and wrong: the program refuses it. The emulator cannot know that memory “should” have been filled by a function you did not run.

That is the real risk of emulation. A crash is a gift; a plausible wrong answer is the trap. Always check the result against the real program once.
`,
    },
    {
      kind: 'quiz',
      title: 'What did the emulator miss',
      question: 'An emulated function runs to the end, no error, and its result is wrong. What do you check first?',
      options: [
        'The Unicorn version.',
        'State the function reads but does not write itself: globals filled by other code at startup, values left in registers by the caller, memory the loader or the OS would have prepared.',
        'Whether the function is too long to emulate.',
      ],
      answer: 1,
      explain: 'A function is its code plus everything it reads. Hook memory reads if you must (`UC_HOOK_MEM_READ`) and list every address it touches outside its own stack: each one is either constant data from the file, or state somebody else produced. For the second kind you run that somebody too, as here, or you dump the memory from a live process and load the dump instead of the file.',
    },
    {
      kind: 'read',
      title: 'Tell the lie yourself',
      tldr: 'Set the fake BeingDebugged byte to 1 and the emulator produces the serial the program computes under a debugger. The real program, debugged, accepts it.',
      body: `
If the emulated world is right, it is right about the lie too. One more switch writes 1 instead of 0 into the fake PEB:

\`\`\`
relay_emu.py kestrel --debugged  ->  8A14-9822-264E
\`\`\`

We gave that serial to the real program twice. Under a debugger: accepted, exit code 0. Alone: “Invalid serial.” Exactly backwards from the true one. That is the serial patchwork carried out of the debugger at the start.

Look at what just happened to the protection. In a live process the program holds that byte and you have to fight for it. In the emulator you hold it. Every input the code can ask about its surroundings (the time, the PEB, the CPU, the machine) is a value you type in. A check cannot detect a world it has no way to compare with anything.

It costs you the setup, and it grows with every API the code calls. Emulate the small, pure, valuable core. Leave the rest of the program where it is.
`,
    },
    {
      kind: 'serial',
      title: 'Keygen by emulation',
      intro: 'Run `python relay_emu.py relay64.exe NAME` for each of these. No reversing of the mixing rounds needed, and none done.',
      names: ['patchwork', 'Lena', '@handle'],
      serialFor: (n: string) => relaySerial(n),
      ignoreCase: true,
      hints: [
        '`pip install unicorn`, then the script and `relay64.exe` in one folder.',
        '`kestrel` gives `F9C5-B2F9-C155`. If yours differs, one of the five pieces is off.',
        'Got a serial the site refuses? `--debugged` and `--no-init` both make well-formed wrong ones.',
      ],
      win: 'Check it on the real thing: `relay64.exe NAME SERIAL`. You wrote a keygen for an algorithm you never read.',
    },
    {
      kind: 'quiz',
      title: 'Which tool',
      question: 'Frida could also have called the serial function inside the live process. When is the emulator the better choice?',
      options: [
        'Always. Emulation is faster.',
        'When running the real thing is the problem: it detects instrumentation, it needs hardware or a server you do not have, it is for another CPU or OS, or it is hostile and you do not want it executing on your machine.',
        'Never. It is only for firmware.',
      ],
      answer: 1,
      explain: 'Frida gives you the real world for free and the program a chance to notice you. Unicorn gives the program no chance and makes you rebuild the world. Small pure function in a nasty program: emulate. Function that leans on half the OS in a tame program: hook. Many real jobs do both: dump memory from a live run once, then emulate on the dump forever.',
    },
    {
      kind: 'chat',
      title: 'Nothing there',
      lines: [
        { who: 'patchwork', text: 'so the fake serial i found was the program trolling me, and the emulator can troll it back on command.' },
        { who: 'mov_eax', text: 'you own every input. that sentence is the whole technique. next step up: do not pick the inputs at all. describe what the output must be and let a machine find the input.' },
        { who: 'kestrel', text: 'solvers. bring coffee.' },
      ],
    },
  ],
}
