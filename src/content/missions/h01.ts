// Act 5, the capstone. Target glasshouse64.exe (source targets/src/glasshouse64.c, numbers from targets/glass_gen.py,
// guards sealed by targets/seal_glass64.py, then packed by targets/lena_protect.py with "imports antidebug").
// Proof: targets/solutions/test_glasshouse64.py in the lab VM (Frida 17.31, Unicorn 2.1.4), 11 runs, output in
// tests/fixtures/glasshouse/runs.txt: the real program played to the end with a vendor-made licence for the VM prints
// the same vault phrase the emulator gets from the dump with the press licence and the press machine's sheet; the
// stub's box under a debugger; the dump's code equals the code before packing; the three "leave a piece out" runs.
// Not checked here: loading the dump in Ghidra's window.
import { checkGlasshouseDump } from '@/lib/checks'
import type { Mission } from '../types'

export const h01: Mission = {
  id: 'h01',
  title: 'Operation Glasshouse',
  target: 'Glasshouse 64',
  binary: 'glasshouse64.exe',
  extras: ['glasshouse.lic', 'press_box.txt', 'glasshouse_dump.js', 'glasshouse_map.py', 'glasshouse_emu.py'],
  minutes: 240,
  xp: 2500,
  skills: ['unpacking with Frida', 'mapping a dump', 'hardware binding', 'checksum guards', 'triggers', 'whole-machine emulation'],
  brief: 'Blinksoft’s first game ships with everything they have: packed, bound to one machine, guarded, full of silent triggers. A press licence leaked, for a rig you will never touch. Build that rig out of nothing and walk the game through all five rooms.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'The glass house',
      lines: [
        { who: 'kestrel', text: 'Glasshouse 64. five rooms of Lights Out, and after the fifth it prints a vault phrase. the phrase opens the preload for everybody. the demo stops after room 1.' },
        { who: 'patchwork', text: 'a press copy leaked. licence file plus the hardware sheet their support asked the journalist to send in. i dropped the licence next to the exe. it says “Licensed to: press copy 0114”, then the status line is line noise and room 2 is wrong. no error anywhere.' },
        { who: 'mov_eax', text: 'because the licence is not checked against your machine. it is mixed with your machine. wrong machine, wrong numbers, and the game just carries on with them. you have seen every piece of this before. this time they are all on at once.' },
        { who: 'kestrel', text: 'nobody is going to hold your hand on this one. you get the file, the licence, the sheet, and the bench you built in act 3. bring back the phrase.' },
      ],
    },
    {
      kind: 'read',
      title: 'What is on the table',
      tldr: 'A packed game, a signed licence for someone else’s machine, and a sheet describing that machine.',
      body: `
Three files. \`glasshouse64.exe [MOVES.txt]\` plays from the keyboard or from a file of moves like \`c3\`. Without a licence:

\`\`\`
Glasshouse 64 - Blinksoft Games
Demo: room 1 only. (No valid glasshouse.lic.)
Room 1
    a b c d e
  1 . . . . .
  2 . . # . .
  3 . # # # .
  4 . . # . .
  5 . . . . .
Room 1 cleared in 1 moves.
Buy Glasshouse to enter room 2.
\`\`\`

\`glasshouse.lic\` is 128 bytes: an RSA-1024 signature, like the one in “Why keygens died”. You can open it with the public key and read it. You cannot make another one. Inside: a tag, six 32-bit numbers and a name.

\`press_box.txt\` is the machine it was made for:

\`\`\`
fpdump 1.0 / OFFBY1
box of: press rig 02

cpu vendor      AuthenticAMD
cpu signature   00A20F12        (cpuid leaf 1, EAX)
volume serial   3E7A10C4        (drive C:)
computer name   PRESS-RIG-02
windows build   22631           (hex 5867)
windows version 10.0
processors      16
\`\`\`

With the licence next to the exe on our test box, fed the moves that would be right on the press rig:

\`\`\`
Glasshouse 64 - Blinksoft Games
Licensed to: press copy 0114
Status: (44 characters of nonsense)
Room 1
Room 1 cleared in 1 moves.
Room 2
Room 2 cleared in 0 moves.
Room 3
Bye.
\`\`\`

Yours will be broken in its own way, because your machine gives its own wrong numbers. What it will never do is tell you. There is no compare to find and no jump to flip: each key is “licence number XOR hash of something read from the machine”, and the keys are used straight away. One decrypts the bytecode that makes the boards. One decrypts that status line. Two go into the bytecode as inputs. The last two make the phrase.
`,
    },
    {
      kind: 'quiz',
      title: 'Pick the attack',
      question: 'You have a valid licence for a machine you do not have. What is the plan that can work?',
      options: [
        'Patch the jump after the licence check so that it always passes',
        'Make every value the program reads about its machine come out as the press rig’s value, and let its own code do the rest',
        'Brute-force the six numbers in the licence',
        'Sign a new licence for your own machine',
      ],
      answer: 1,
      explain: 'The signature check already passes: the licence is real. Signing a new one needs Blinksoft’s private key. Six 32-bit numbers are 192 bits. What is left is the machine. The program asks five questions about it, and the sheet has every answer.',
    },
    {
      kind: 'read',
      title: 'Layer 1: get out of the shell',
      tldr: 'The stub checks for a debugger. Frida is not one. Let the stub unpack, then copy the image out of memory and name the import slots while the DLLs are still there.',
      body: `
On disk the code section is encrypted and the import table is empty. A stub at the entry point decrypts the code, loads the DLLs, fills the slots and jumps to the real start. Start it under a debugger and it stops here:

\`\`\`
box: lena_pack
text: Debugger detected! / This program is protected by lena_pack.
\`\`\`

In act 2 you hid the debugger from checks like this. There is a shorter road now. The check reads one byte in the PEB that only a debugger sets. Frida injects a thread, it does not debug, so the byte stays 0 and the stub does its whole job for you. You only need to pick the moment after it: the program’s first \`puts\`. That function lives in \`ucrtbase.dll\`, which is not even loaded when the stub starts, so the script waits for it.

\`\`\`js
// frida -f glasshouse64.exe -l glasshouse_dump.js -q -t 3
// Writes the unpacked program, as it sits in memory, to glasshouse_dump.bin (next to where you started frida),
// and the names of its import slots to glasshouse_imports.txt.
// The packer's stub leaves when a debugger is attached. Frida is not a debugger, so the stub does its whole job:
// decrypts the code, loads the DLLs, fills the import slots. We only have to pick the moment after that.
// The program's first line of output goes through puts in ucrtbase.dll, and that DLL is not even loaded when
// the stub starts (the import table is gone). So: watch LoadLibraryA until ucrtbase is there, then hook puts.
const exe = Process.mainModule;
let hooked = false, dumped = false;

function dump() {
  if (dumped) return;
  dumped = true;
  const f = new File('glasshouse_dump.bin', 'wb');
  f.write(exe.base.readByteArray(exe.size));
  f.close();
  // the import table is gone from the file, but the stub filled the slots. Name them while the DLLs are loaded:
  // every 8 bytes of the image that hold the address of some DLL's export are an import slot.
  const names = new Map();
  for (const m of Process.enumerateModules()) {
    if (m.base.equals(exe.base)) continue;
    for (const e of m.enumerateExports()) if (e.type === 'function') names.set(e.address.toString(), m.name + '!' + e.name);
  }
  const lines = [];
  for (let off = 0x1000; off < exe.size; off += 8) {
    const name = names.get(exe.base.add(off).readPointer().toString());
    if (name !== undefined) lines.push(exe.base.add(off).toString(16).toUpperCase() + '  ' + name);
  }
  const t = new File('glasshouse_imports.txt', 'w');
  t.write(lines.join('\\n') + '\\n');
  t.close();
  console.log('named ' + lines.length + ' import slots in glasshouse_imports.txt');
  console.log('dumped ' + exe.size + ' bytes from ' + exe.base + ' to glasshouse_dump.bin');
}

Interceptor.attach(Process.getModuleByName('kernel32.dll').getExportByName('LoadLibraryA'), {
  onLeave() {
    if (hooked) return;
    const crt = Process.findModuleByName('ucrtbase.dll');
    if (crt === null) return;
    hooked = true;
    Interceptor.attach(crt.getExportByName('puts'), { onEnter: dump });
  }
});
\`\`\`

\`\`\`
named 46 import slots in glasshouse_imports.txt
dumped 118784 bytes from 0x140000000 to glasshouse_dump.bin
\`\`\`

Two files. \`glasshouse_dump.bin\` is the program as it sat in memory: 118784 bytes, its SizeOfImage, every section already at its address. Offset in the file = address minus 140000000. \`glasshouse_imports.txt\` is the import table the packer threw away, rebuilt the way Scylla does it: every 8 bytes that hold the address of some DLL’s export are a slot. The three you will need:

\`\`\`
140015088  KERNEL32.DLL!GetComputerNameA
140015098  KERNEL32.DLL!GetModuleHandleA
1400150A0  KERNEL32.DLL!GetVolumeInformationA
\`\`\`
`,
    },
    {
      kind: 'upload',
      title: 'Show me the dump',
      intro: 'Run the script and drop \`glasshouse_dump.bin\` here.',
      accept: '.bin',
      check: checkGlasshouseDump,
      hints: [
        '\`pip install frida-tools\`, then \`frida -f glasshouse64.exe -l glasshouse_dump.js -q -t 3\` in the folder with the exe.',
        'The file must be 118784 bytes. 89600 bytes is the packed exe from disk.',
        'Frida 17 or newer. The script uses the module-object API from “Hook it live”.',
      ],
      win: 'Code decrypted, slots filled. The shell is off.',
    },
    {
      kind: 'read',
      title: 'Layer 2: a map without names',
      tldr: 'No symbols, no strings worth reading, no imports. Find functions by the exception table and tell them apart by instructions the protection cannot do without.',
      body: `
A dump has no names. It still has two things.

The exception table (\`.pdata\`) lists the start and end of every function. Windows needs it to unwind the stack, so no 64-bit program can drop it.

And the protection has to ask its questions somehow. \`CPUID\` is an instruction. The Windows build sits in a page every process shares with the kernel, at \`7FFE0000\`. The PEB hangs off \`gs:[60h]\`. RSA with exponent 65537 needs the number \`10001h\` somewhere. Those cannot be hidden without virtualising the code, and they did not go that far here.

\`\`\`python
# usage: python glasshouse_map.py glasshouse_dump.bin
# Finds the interesting functions of a memory dump without names, strings or imports to go by.
# Where functions start and end: the exception table (.pdata), which every 64-bit Windows program carries.
# What they are: instructions that cannot be hidden, because the protection needs them to work.   (pip install capstone)
import re, struct, sys
from capstone import Cs, CS_ARCH_X86, CS_MODE_64

image = open(sys.argv[1], 'rb').read()
BASE = 0x140000000
pe = struct.unpack_from('<I', image, 0x3C)[0]
pdata_rva, pdata_size = struct.unpack_from('<II', image, pe + 24 + 112 + 3 * 8)        # data directory 3: exception table
functions = [struct.unpack_from('<II', image, pdata_rva + 12 * i)[:2] for i in range(pdata_size // 12)]
functions = [(a, b) for a, b in functions if a]

md = Cs(CS_ARCH_X86, CS_MODE_64)
LANDMARKS = [                                             # (what to look for in the disassembly, a dot = any hex digit; what it tells us)
    ('cpuid', 'executes CPUID'),
    ('0x7ffe0...', 'reads the page shared with the kernel (7FFE0000)'),
    ('gs:[0x60]', 'reads the PEB'),
    ('0x10001', 'uses 65537, the RSA exponent'),
    ('0x1000193', 'hashes with the multiplier 01000193'),
    ('0x9e3779b1', 'multiplies by 9E3779B1'),
    ('0x85ebca6b', 'multiplies by 85EBCA6B'),
]
for start, end in functions:
    code = image[start:end]
    text = [(i.mnemonic + ' ' + i.op_str) for i in md.disasm(code, BASE + start)]
    found = [why for needle, why in LANDMARKS if any(re.search(re.escape(needle).replace(r'\\.', '[0-9a-f]') + r'(?![0-9a-f])', line) for line in text)]
    if found:
        print('%X  %5d bytes  %s' % (BASE + start, end - start, '; '.join(found)))
print('%d functions in the exception table' % len(functions))
\`\`\`

\`\`\`
140001820    251 bytes  executes CPUID; hashes with the multiplier 01000193
140001920    128 bytes  hashes with the multiplier 01000193
1400019A0    213 bytes  hashes with the multiplier 01000193
140001A80    206 bytes  reads the page shared with the kernel (7FFE0000); hashes with the multiplier 01000193
140001B50    117 bytes  reads the PEB; hashes with the multiplier 01000193
140002290    322 bytes  hashes with the multiplier 01000193
140002640    329 bytes  executes CPUID; reads the page shared with the kernel (7FFE0000); multiplies by 9E3779B1; multiplies by 85EBCA6B
140002790   1262 bytes  uses 65537, the RSA exponent
50 functions in the exception table
\`\`\`

Read it like a suspect list:

- \`140001820\` to \`140001B50\`: five small functions that all hash with the same multiplier. One runs CPUID, one reads the shared page, one reads the PEB. The other two call the slots you named: \`GetVolumeInformationA\` and \`GetComputerNameA\`. These are the five questions.
- \`140002790\`: the only one with 65537. It opens the licence and calls all five. This is where the keys are made.
- \`140002290\`: same multiplier, asks nothing. It is called once per room and stirs each board into a running value.
- \`140002640\`: CPUID and the shared page again, and two new multipliers. It runs last, after room 5. A key that is finished only at the moment it is used: the late read from “Denuvo-style: bound to the machine”.

One more is not on the list because it asks nothing: \`1400010E0\`, called at the top of \`main\`. It checksums a stretch of the program’s own code and returns the result. That result is mixed into a key. A guard. Three more sit inside the licence and vault functions, where they run without you doing anything.
`,
    },
    {
      kind: 'hex',
      title: 'Read the map',
      intro: 'From the tool’s output and the import list.',
      rounds: [
        { ask: 'Which function opens the licence? Address.', answer: '140002790', hint: 'The one that uses 65537.' },
        { ask: 'Which function reads the machine again at the very end? Address.', answer: '140002640', hint: 'CPUID, the shared page, and two multipliers nobody else has.' },
        { ask: 'Which slot holds GetVolumeInformationA? Address.', answer: '1400150a0', hint: 'glasshouse_imports.txt.' },
        { ask: 'How many functions does the exception table list? Decimal.', answer: '50', hint: 'Last line of the map.' },
      ],
      win: 'You know where to cut.',
    },
    {
      kind: 'read',
      title: 'Layer 3: build the press rig',
      tldr: 'Do not run the program. Call four of its functions in Unicorn, in the order main would, on a machine made of the sheet: a fake kernel page, a fake PEB, a CPUID that lies, three API stubs.',
      body: `
Hooking APIs on your own PC would cover two of the five questions. CPUID is not an API and the shared page is not a call. You could single-step and patch registers, and miss the late read. Or you take the code somewhere with no real machine at all, as in “Emulate the hard part”, and decide every answer yourself.

The dump is already laid out, so loading it is one \`mem_write\`. Then the machine, in three parts:

- memory the program reads without asking: the page at \`7FFE0000\` (build at +260h, version at +26Ch) and a PEB (processor count at +B8h, build at +120h) reachable through \`gs:[60h]\`
- the CPUID instruction: Unicorn lets you hook it and write the four registers yourself
- three API calls: write addresses of your own into their slots and answer from Python. \`GetModuleHandleA\` must return the image base, because the guards use it to find the code they checksum

Then call, in this order: the guard at \`1400010E0\` (its result is an argument of the next call), the licence function, the room function five times, the vault function.

\`\`\`python
# usage: python glasshouse_emu.py glasshouse_dump.bin glasshouse.lic press_box.txt [--forget-late] [--skip-rooms]
# Runs the protected core of Glasshouse 64 in Unicorn, on a machine that does not exist: the one in press_box.txt.
# The game is never played and the program never starts. Four functions of the dump are called in the order main
# would call them, with every fact about the machine supplied by us.   (pip install unicorn)
import re, struct, sys
from unicorn import Uc, UcError, UC_ARCH_X86, UC_MODE_64, UC_HOOK_CODE, UC_HOOK_INSN
from unicorn.x86_const import *

BASE = 0x140000000
GUARD2, ENTER_ROOM, VAULT, OPEN_LICENCE = 0x1400010E0, 0x140002290, 0x140002640, 0x140002790      # found in Ghidra, in the dump
G_K, G_BOARD, G_NAME = 0x140017070, 0x14001708C, 0x1400170A0                                      # globals: the keys, the board, the name
# import slots, from glasshouse_imports.txt
IAT = {0x140015088: 'GetComputerNameA', 0x140015098: 'GetModuleHandleA', 0x1400150A0: 'GetVolumeInformationA'}
STACK, SCRATCH, FAKE_API, TEB, PEB, KUSD, DONE = 0x10000000, 0x20000000, 0x30000000, 0x40000000, 0x40002000, 0x7FFE0000, 0x50000000

flags = set(a for a in sys.argv[1:] if a.startswith('--'))
dump_path, lic_path, box_path = [a for a in sys.argv[1:] if not a.startswith('--')]
box = open(box_path).read()
f = lambda pattern: re.search(pattern, box).group(1)
vendor, cpu_sig, volume = f(r'cpu vendor\\s+(\\S+)').encode(), int(f(r'cpu signature\\s+(\\w+)'), 16), int(f(r'volume serial\\s+(\\w+)'), 16)
computer, build, processors = f(r'computer name\\s+(\\S+)').encode(), int(f(r'windows build\\s+(\\d+)')), int(f(r'processors\\s+(\\d+)'))
major, minor = int(f(r'version (\\d+)')), int(f(r'version \\d+\\.(\\d+)'))

uc = Uc(UC_ARCH_X86, UC_MODE_64)
image = open(dump_path, 'rb').read()                      # a memory dump is already laid out: no sections to place
uc.mem_map(BASE, (len(image) + 0xFFF) & ~0xFFF); uc.mem_write(BASE, image)
uc.mem_map(STACK, 0x40000); uc.mem_map(SCRATCH, 0x1000)

# the machine, part 1: memory the program reads without asking anybody
uc.mem_map(KUSD, 0x1000)                                  # the page every process shares with the kernel
uc.mem_write(KUSD + 0x260, struct.pack('<I', build)); uc.mem_write(KUSD + 0x26C, struct.pack('<II', major, minor))
uc.mem_map(TEB, 0x4000)
uc.mem_write(TEB + 0x60, struct.pack('<Q', PEB))          # gs:[60h] -> PEB
uc.mem_write(PEB + 0xB8, struct.pack('<I', processors)); uc.mem_write(PEB + 0x120, struct.pack('<H', build & 0xFFFF))
uc.reg_write(UC_X86_REG_GS_BASE, TEB)

# the machine, part 2: the CPUID instruction. No API, no memory: the emulator itself has to answer
lying = [True]
def cpuid(uc, user):
    if not lying[0]: return 0                             # 0 = let Unicorn give its own answer
    leaf = uc.reg_read(UC_X86_REG_EAX)
    if leaf == 0:
        b, d, c = struct.unpack('<III', vendor)           # the vendor text comes back in EBX, EDX, ECX
        uc.reg_write(UC_X86_REG_EAX, 0x10); uc.reg_write(UC_X86_REG_EBX, b); uc.reg_write(UC_X86_REG_EDX, d); uc.reg_write(UC_X86_REG_ECX, c)
    else:
        uc.reg_write(UC_X86_REG_EAX, cpu_sig); uc.reg_write(UC_X86_REG_EBX, 0); uc.reg_write(UC_X86_REG_ECX, 0); uc.reg_write(UC_X86_REG_EDX, 0)
    return 1                                              # 1 = done, skip the real instruction
uc.hook_add(UC_HOOK_INSN, cpuid, None, 1, 0, UC_X86_INS_CPUID)

# the machine, part 3: three API calls. Their import slots get addresses of ours
def api(uc, address, size, user):
    name = list(IAT.values())[(address - FAKE_API) // 16]
    rcx, rdx, r9 = uc.reg_read(UC_X86_REG_RCX), uc.reg_read(UC_X86_REG_RDX), uc.reg_read(UC_X86_REG_R9)
    if name == 'GetModuleHandleA': result = BASE
    elif name == 'GetVolumeInformationA': uc.mem_write(r9, struct.pack('<I', volume)); result = 1
    else: uc.mem_write(rcx, computer + b'\\0'); uc.mem_write(rdx, struct.pack('<I', len(computer))); result = 1
    uc.reg_write(UC_X86_REG_RAX, result)
    rsp = uc.reg_read(UC_X86_REG_RSP)                     # ret
    uc.reg_write(UC_X86_REG_RIP, struct.unpack('<Q', uc.mem_read(rsp, 8))[0]); uc.reg_write(UC_X86_REG_RSP, rsp + 8)
uc.mem_map(FAKE_API, 0x1000)
for n, slot in enumerate(IAT): uc.mem_write(slot, struct.pack('<Q', FAKE_API + 16 * n))
uc.hook_add(UC_HOOK_CODE, api, begin=FAKE_API, end=FAKE_API + 16 * len(IAT))

def call(function, rcx=0, rdx=0):
    rsp = STACK + 0x30000
    uc.mem_write(rsp, struct.pack('<Q', DONE))
    uc.reg_write(UC_X86_REG_RSP, rsp); uc.reg_write(UC_X86_REG_RCX, rcx); uc.reg_write(UC_X86_REG_RDX, rdx)
    uc.emu_start(function, DONE)
    return uc.reg_read(UC_X86_REG_RAX) & 0xFFFFFFFF
dword = lambda address: struct.unpack('<I', uc.mem_read(address, 4))[0]

try:
    salt = call(GUARD2)                                   # main does this first; the result goes into a key
    uc.mem_write(SCRATCH, open(lic_path, 'rb').read())
    if not call(OPEN_LICENCE, SCRATCH, salt): sys.exit('the program says: not a licence')
    print('licensed to:', bytes(uc.mem_read(G_NAME, 40)).split(b'\\0')[0].decode())
    print('keys:', ' '.join('%08X' % dword(G_K + 4 * i) for i in range(5)))
    for room in range(1, 6):
        if '--skip-rooms' in flags: break
        call(ENTER_ROOM, room)                            # leaves the board in a global and stirs it into the phrase
        board = dword(G_BOARD)
        print('room %d  %07X  %2d lights' % (room, board, bin(board).count('1')))
        for r in range(5): print('    ' + ' '.join('#' if board >> (r * 5 + c) & 1 else '.' for c in range(5)))
    if '--forget-late' in flags: lying[0] = False         # stop faking CPUID before the late read
    call(VAULT, SCRATCH + 0x800)
    print('vault phrase: %08X-%08X' % struct.unpack('<II', uc.mem_read(SCRATCH + 0x800, 8)))
except UcError as e:
    print('emulation stopped at %X: %s' % (uc.reg_read(UC_X86_REG_RIP), e))
\`\`\`

\`\`\`
licensed to: press copy 0114
keys: 61A55E5D 0BADC0DE 7E57AB1E 5CECAB69 D15EA5ED
room 1  0023880   5 lights
room 2  1BA8910  10 lights
room 3  15B17B4  14 lights
room 4  168C0B3  11 lights
room 5  0AABD94  13 lights
vault phrase: 58313126-9781EE4C
\`\`\`

The name is readable, the five keys look like somebody chose them (\`0BADC0DE\`), the boards have between 5 and 14 lights. Nothing was patched. The guards ran over untouched code and added the right numbers. The triggers looked at the keys and found nothing to punish.
`,
    },
    {
      kind: 'quiz',
      title: 'Why the emulator',
      question: 'A Frida script that hooks GetVolumeInformationA and GetComputerNameA and returns the press rig’s values. Why is that not enough?',
      options: [
        'Frida cannot hook kernel32 functions',
        'The CPU answers, the Windows build and the processor count never go through a function you could hook',
        'The licence would fail its signature check',
        'The stub would detect Frida',
      ],
      answer: 1,
      explain: 'Three of the five questions are an instruction and two memory reads. You can fake those live too, but it takes patching code, and the guards checksum the code. In the emulator the code stays byte for byte what it was.',
    },
    {
      kind: 'read',
      title: 'Layer 4: what bites',
      tldr: 'Three ways to get a phrase that looks fine and is wrong. Each one is a piece of the protection doing its job.',
      body: `
The same script, with one piece of the rig left out each time.

Stop faking CPUID before the last call:

\`\`\`
licensed to: press copy 0114
keys: 61A55E5D 0BADC0DE 7E57AB1E 5CECAB69 D15EA5ED
room 1  0023880   5 lights
room 2  1BA8910  10 lights
room 3  15B17B4  14 lights
room 4  168C0B3  11 lights
room 5  0AABD94  13 lights
vault phrase: 8EFDE476-A46861B9
\`\`\`

Same keys, same boards, another phrase. The sixth licence number is turned into a key inside the vault function, from a fresh CPUID and a fresh read of the build. Anyone who dumps the five keys after the licence loads and thinks that is all of them ends here.

Skip the rooms, go straight to the vault:

\`\`\`
licensed to: press copy 0114
keys: 61A55E5D 0BADC0DE 7E57AB1E 5CECAB69 D15EA5ED
vault phrase: 1C923961-8016C555
\`\`\`

Every room’s board is stirred into the phrase on the way in. The game has to be walked, in order.

One digit of the volume serial wrong in the sheet (\`3E7A10C5\`):

\`\`\`
licensed to: press copy 0114
keys: 61A55E5D 2DD63564 7E57AB1E 5CECAB69 D15EA5ED
room 1  0023880   5 lights
room 2  1BA8910  10 lights
room 3  15B17B4  14 lights
room 4  168C0F3  12 lights
room 5  0AABDD4  14 lights
vault phrase: 398B55CD-95265CD2
\`\`\`

Only the second key changed, and no board is made from it. Rooms 1 to 3 are right. Rooms 4 and 5 each have one light too many, and the phrase is wrong. That is a trigger: eighteen small tests on the keys, spread over the room, move and vault functions, most of them asleep until room 3 or later. None of them prints anything. They flip a light and poison the phrase. A cracker who gets room 2 working and ships it finds out from the comments.

In all three runs the program reports nothing. With protections built like this, the only proof of a clean crack is the right output at the very end.
`,
    },
    {
      kind: 'hex',
      title: 'Bring it back',
      intro: 'From your own run of the emulator.',
      rounds: [
        { ask: 'How many lights are on when room 5 opens? Decimal.', answer: '13', hint: 'The line that starts with “room 5”.' },
        { ask: 'The first key, as printed.', answer: '61a55e5d', hint: 'First number on the “keys:” line.' },
        { ask: 'The vault phrase.', answer: '58313126-9781ee4c', hint: 'Last line. Sixteen hex digits with a dash in the middle.' },
      ],
      win: 'That is the phrase. Glasshouse is open.',
    },
    {
      kind: 'chat',
      title: 'Lights out',
      lines: [
        { who: 'patchwork', text: 'phrase works. preload is unlocking on my end.' },
        { who: 'mov_eax', text: 'count what you just did. unpacked without a debugger. rebuilt imports from memory. mapped a binary with no names. faked a whole pc out of a text file. dodged a late read, four guards and eighteen triggers without touching a byte of their code.' },
        { who: 'kestrel', text: 'the real ones add a virtual machine around all of it and ten thousand triggers instead of eighteen. more of the same, not something new. you know what every part is for now, and that is what the weeks go into.' },
        { who: 'kestrel', text: 'one thing left to make it stick. next time you sit on the other side of the table.' },
      ],
    },
  ],
}
