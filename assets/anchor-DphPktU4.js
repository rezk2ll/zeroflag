import{t as e}from"./checks-BbUFMypo.js";var t=`# Mission "Denuvo-style: bound to the machine": the six numbers BlinkNote Pro 5.0 computes on kestrel's box.
#   python anchor64_fp.py
# The values come from kestrel_box.txt. The hash is the loop at the end of every collector in anchor64.exe.
import struct

M = 0xFFFFFFFF
# TODO: fill these in from kestrel_box.txt
VENDOR, CPU = b'?', 0
VOLUME = 0
COMPUTER = b'?'
BUILD, MAJOR, MINOR = 0, 0, 0
PROCESSORS = 0


def mix(seed, data):
    """TODO: the loop at the end of every collector. Start value = seed, one round per byte, one last step."""
    raise NotImplementedError


def rol(v, n):
    return ((v << n) | (v >> (32 - n))) & M


HASHES = [
    mix(0x811C9DC5, VENDOR + struct.pack('<I', CPU)),                 # 140001820: CPUID leaf 0 and leaf 1
    mix(0x1F3D5B79, struct.pack('<I', VOLUME)),                       # 140001920: GetVolumeInformationA
    mix(0x9747B28C, COMPUTER),                                        # 1400019A0: GetComputerNameA
    mix(0x2545F491, struct.pack('<III', BUILD, MAJOR, MINOR)),        # 140001A80: 7FFE0260, 7FFE026C, 7FFE0270
    mix(0x5BD1E995, struct.pack('<II', PROCESSORS, BUILD & 0xFFFF)),  # 140001B50: PEB+B8, PEB+120
]
LATE_BUILD = (BUILD * 0x9E3779B1) & M                                 # 140002294: imul r9d, [7FFE0260], 9E3779B1

if __name__ == '__main__':
    for name, h in zip(('cpu', 'volume', 'computer', 'kusd', 'peb'), HASHES):
        print('%-9s %08X' % (name, h))
    print('late      build * 9E3779B1 = %08X, cpu signature = %08X' % (LATE_BUILD, CPU))
`,n=`# Mission "Denuvo-style: bound to the machine": makes anchor64.exe believe every box is kestrel's.
#   python anchor64_crack.py anchor64.exe anchor64_crew.exe
# Each collector returns kestrel's hash, the late read in the export function gets kestrel's numbers,
# and the four guards get new expected checksums (the reseal from "Guards guarding guards").
import struct, sys
from anchor64_fp import HASHES, LATE_BUILD, CPU

COLLECTORS = [0x140001820, 0x140001920, 0x1400019A0, 0x140001A80, 0x140001B50]
LATE_IMUL, LATE_CPUID = 0x140002294, 0x1400022A0
TABLE = 0x13800                      # file offset of the guard table at 140016000
PARAMS = [(0x6A09E667, 5, 0x9E37), (0xBB67AE85, 7, 0x7F4A), (0x3C6EF372, 3, 0x1B87), (0xA54FF53A, 11, 0x85EB)]


def off(va):
    """file offset: .text is at 1000 / 400, .rdata at 10000 / EE00"""
    rva = va - 0x140000000 if va >= 0x140000000 else va
    return rva - 0x1000 + 0x400 if rva < 0x10000 else rva - 0x10000 + 0xEE00


def checksum(data, seed, rot, add):
    s = seed
    for b in data:
        s = (((s << rot) | (s >> (32 - rot))) & 0xFFFFFFFF) ^ b
        s = (s + add) & 0xFFFFFFFF
    return s


def patches():
    """TODO: the six patches as (address, bytes).
    Five times: mov eax, hash / ret at the first byte of a collector  (B8 + 4 bytes, C3).
    Once: the 21 bytes from LATE_IMUL on. mov r9d, LATE_BUILD is 41 B9 + 4 bytes; mov eax, CPU is B8 + 4 bytes; fill the rest with 90."""
    raise NotImplementedError


def reseal(data):
    data = bytearray(data)
    for k in range(4):
        rva, length, _ = struct.unpack_from('<III', data, TABLE + 12 * k)
        struct.pack_into('<I', data, TABLE + 12 * k + 8, checksum(data[off(rva):off(rva) + length], *PARAMS[k]))
    return bytes(data)


def crack(data, which=range(6), seal=True):
    data = bytearray(data)
    todo = patches()
    for i in which:
        va, code = todo[i]
        data[off(va):off(va) + len(code)] = code
    return reseal(data) if seal else bytes(data)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: python anchor64_crack.py IN.exe OUT.exe')
    open(sys.argv[2], 'wb').write(crack(open(sys.argv[1], 'rb').read()))
    print('six patches written, guards resealed')
`,r=`// anchor64.exe: one run with kestrel's numbers, set from the debugger. Start it with init, run to the entry point, then scriptexec this file.
// Only hardware breakpoints (the guards read the code), and never more than one at a time: there are four debug registers.
// cpu collector returns: give it kestrel's hash
bph 14000191A, x
run
eax = 58AD8FBD
bphc 14000191A
// volume collector returns: give it kestrel's hash
bph 14000199F, x
run
eax = 4EFE6B41
bphc 14000199F
// computer collector returns: give it kestrel's hash
bph 140001A74, x
run
eax = 309D753
bphc 140001A74
// kusd collector returns: give it kestrel's hash
bph 140001B4D, x
run
eax = 435D1883
bphc 140001B4D
// peb collector returns: give it kestrel's hash
bph 140001BC4, x
run
eax = F875A652
bphc 140001BC4
// end of the export function: first half is stored at [RSI], second half is in ECX
bph 1400022D5, x
run
log "export code: {x:dword:[rsi]}-{x:ecx}"
bphc 1400022D5
`,i=e=>"```\n"+e.replace(/^\n/,``).replace(/\n*$/,`
`)+"```",a=[[`140001820`,`the CPUID instruction, twice`],[`140001920`,`GetVolumeInformationA`],[`1400019A0`,`GetComputerNameA`],[`140001A80`,`three values at 7FFE02xx`],[`140001B50`,`the PEB, through gs:[60]`]],o={id:`m10`,title:`Denuvo-style: bound to the machine`,target:`BlinkNote Pro 5.0 (Blinksoft)`,binary:`anchor64.exe`,extras:[`blinknote.lic`,`kestrel_box.txt`,`fpdump64.exe`],minutes:150,xp:1200,skills:[`hardware binding`,`licence tokens`,`fingerprint spoofing`],brief:`A signed licence that only works on the box it was sold for, and no check to flip: the licence holds the keys the program runs on. Make kestrel’s copy run on yours.`,status:`playable`,steps:[{kind:`chat`,title:`One box only`,lines:[{who:`kestrel`,text:"**BlinkNote Pro 5.0**. bought one copy. runs on my box. the licence file is `blinknote.lic`, 128 bytes."},{who:`patchwork`,text:`copied exe + licence to the clean box. no nag, no “invalid licence”. it says licensed to kestrel, then prints trash and a wrong export code.`},{who:`kestrel`,text:`so find the check that says wrong machine and flip it.`},{who:`mov_eax`,text:`there is no such check. the licence is not compared with anything. it is **used**. it holds the keys the program decrypts itself with, and they only come out right on your hardware.`},{who:`mov_eax`,text:`same idea as the big one. the one with the D. machine fingerprint in, token out, token works on that fingerprint only.`},{who:`patchwork`,text:`the key is RSA again and there are guards on the code again. i checked.`},{who:`kestrel`,text:"i ran fpdump on my box, the numbers are in `kestrel_box.txt`. @handle: make every box in the world look like mine."}]},{kind:`read`,title:`A licence that is part of the program`,tldr:`key = licence number XOR hash of your hardware. Right box: right keys. Wrong box: garbage, and nothing to patch.`,body:`
Every licence check so far ended in a question: **is this right?** A compare, a jump, a result. Even RSA in “Why keygens died” ended in a \`memcmp\`.

This one asks nothing. At start-up the program does this, six times:

${i(`
key[i] = licence[i] ^ hash(something read from this machine)
`)}

and then it **uses** the keys:

- \`key[0]\` decrypts the bytecode of a virtual CPU
- \`key[1]\` decrypts a text
- \`key[2]\` to \`key[5]\` are constants inside the export maths

The six keys are in no file. Not in the exe, not in the licence. They exist for a moment in memory, on a machine whose hashes match the licence. Blinksoft's server made the licence for kestrel's box: it took his six hashes and stored \`key ^ hash\`.

On your box the hashes differ, so six wrong keys come out. The program decrypts its bytecode into noise and runs the noise. No error, because nothing ever compared anything.

What that kills:

- **Flipping a jump.** There is none.
- **A keygen.** The licence is signed with RSA. You can read it with the public key, you cannot make one.
- **Swapping the RSA key** (your crack from “Why keygens died”, done again in the guards mission). You could sign your own licence then. But what would you put in it? You do not know the six keys.

What is left: kestrel's licence is real and his box is real. **Make the program read kestrel's box on every box.**
`},{kind:`checklist`,title:`Set up`,intro:"Four files, all into `C:\\ra`. The program looks for `blinknote.lic` in the current folder, so run it from there.",items:["I downloaded `anchor64.exe`, `blinknote.lic`, `kestrel_box.txt` and `fpdump64.exe` (links at the top of this page) into `C:\\ra`","In a console in `C:\\ra` I ran `fpdump64.exe`. It prints what BlinkNote reads from my box and sends nothing anywhere. I compared it with `kestrel_box.txt`","I ran `anchor64.exe hello`. It says `Licensed to: kestrel`, a status line full of trash, and an export code","I renamed `blinknote.lic` for a moment and ran it again: `No valid licence file`. Then I put the name back",'In x64dbg I can start it with its argument and its folder: `init "C:\\ra\\anchor64.exe", "hello", "C:\\ra"`, then F9 until I stop at the entry point `140003220`']},{kind:`quiz`,title:`Two failures`,question:`Without the licence file the program says “No valid licence file”. With kestrel’s file on your box it prints trash. Why does only the first one have a message?`,options:[`The first is a format check on the file, an ordinary compare. The second is not a check at all: wrong hashes give wrong keys and the program runs on them`,`The trash is the real error message, encrypted so crackers cannot search for it`,`The guards noticed the copied licence and poisoned the output`,`The program compares your machine with the licence and jumps to a routine that prints random text`],answer:0,explain:`Patch the format check and you get a program with no licence and no keys. The message is the only thing in there you can flip, and it guards nothing. The guards are not involved either: you changed no byte of the program.`},{kind:`read`,title:`Open the token`,tldr:`Anybody can read the licence with the public key. It holds six numbers and a name. Reading it does not help you write one.`,body:`
The licence is one RSA number, 128 bytes, highest byte first. The program raises it to \`65537\` modulo Blinksoft's \`N\`. Same key, same routine as in “Why keygens died”, so you already own everything to open it:

${i(`
from rsalic64_vendor import N              # the modulus you dumped back then
lic   = int.from_bytes(open('blinknote.lic', 'rb').read(), 'big')
block = pow(lic, 65537, N).to_bytes(128, 'big')
print(block.hex())
`)}

The block is \`00 01 FF … FF 00\`, then the payload: the letters \`BN5\`, a zero byte, six 32-bit numbers (lowest byte first), and the name.

${i(`
e[0] = 13B08048      e[3] = 1DB0E24D
e[1] = 8E20D11F      e[4] = 826416F5
e[2] = 0CF2CD0D      e[5] = 49266C0E
name = kestrel
`)}

Those are not the keys. They are \`key ^ hash\`, for kestrel's hashes. This is the whole trick of a machine-bound token: it is useless without the machine, and the machine is useless without it.

You have the token. You have a description of the machine in \`kestrel_box.txt\`. So the job is: find out **what** the program reads, **how** it hashes it, and compute kestrel's six hashes yourself.
`},{kind:`read`,title:`Where a program learns its machine`,tldr:`APIs show up in the import table. CPUID, the PEB and the shared kernel page do not: you find those by their bytes.`,body:`
A Windows program has four kinds of places to ask “which box is this?”. You find each kind a different way.

**1. API calls.** Volume serial, computer name, user name, MAC address. They are in the import table, so a breakpoint on the API works. The API lives in a system DLL, outside the guarded code, so a plain \`bp\` is fine there:

${i(`
bp GetVolumeInformationA
bp GetComputerNameA
`)}

When it stops, the return address on top of the stack (\`[rsp]\`) tells you who asked.

**2. The CPUID instruction.** Two bytes, \`0F A2\`. The CPU itself answers: vendor, family, model, features. No API, nothing to break on. Search the code for the bytes:

${i(`
findall 140001000, "0FA2"
`)}

The hits land in the **References** tab.

**3. The PEB.** Every process has a block of facts about itself and the system, and \`gs:[60]\` points to it. Number of processors is at \`+B8\`, the Windows build at \`+120\`. In 64-bit code a read through \`gs\` with a fixed offset starts with \`65 48 8B 04 25\`:

${i(`
findall 140001000, "65488B0425"
`)}

Two hits here. One reads \`gs:[30]\` (the thread block, C runtime code). The other reads \`gs:[60]\`.

**4. The shared kernel page.** The kernel maps one read-only page into every process at the same address, \`7FFE0000\`: time, Windows version, build number. Reading it is one \`mov\`. The build number is at \`7FFE0260\`. Search for the address as it sits in the code, lowest byte first:

${i(`
findall 140001000, "6002FE7F"
`)}

Or let the CPU find the readers for you, the trick from the guards mission. A hardware breakpoint on **reading** that address:

${i(`
bph 7FFE0260, r, 4
`)}

Set it at the entry point, run, and you stop right after every instruction that reads the build number.

Do all four now. The next step asks what you found.
`},{kind:`hex`,title:`Find the sources`,intro:"Answers in hex. Use the searches and breakpoints from the last step, on `anchor64.exe` stopped at its entry point.",rounds:[{ask:"How many `0F A2` (CPUID) are in the code?",answer:`3`,hint:'`findall 140001000, "0FA2"`, then count the lines in the References tab.'},{ask:"`bp GetVolumeInformationA`, run. What is the return address at `[rsp]`?",answer:`140001960`,hint:'When you stop inside kernel32, the top of the stack holds the address the call returns to. Command: `log "{p:[rsp]}"`.'},{ask:"Same for `GetComputerNameA`: the return address?",answer:`1400019D6`,hint:`Run again after the first stop. The second API stop is GetComputerNameA.`},{ask:"Which instruction reads `gs:[60]`? Its address.",answer:`140001B55`,hint:"Two hits for `65488B0425`. Follow each one: one says `gs:[30]`, the other `gs:[60]`."},{ask:"`bph 7FFE0260, r, 4`, run. Where do you stop the first time?",answer:`140001A8C`,hint:"A read breakpoint stops after the instruction that read. The read itself is the `mov` at 140001A85."},{ask:`Run again. The build number is read a second time. Where do you stop?`,answer:`1400022A0`,hint:`Do not remove the breakpoint after the first stop. The second reader is far from the first, in another function.`}],win:`Three CPUIDs, two API calls, one PEB read, two reads of the shared page. Remember the second read at 1400022A0. It is not with the others.`},{kind:`table`,title:`Who reads what`,intro:"Five functions stand in a row from `140001820`. Each one reads one thing, hashes it and returns 32 bits in EAX. Scroll through them and match each to its source.",label:`Function`,rows:a.map(([e,t])=>({label:e,answer:t})),options:a.map(([,e])=>e),hints:[`The addresses you found in the last step each lie inside one of these functions. A function runs from its address to the next one in the list.`,"`140001960` is the return address of GetVolumeInformationA, so the function at `140001920` made that call.","Two of the three CPUIDs are at `140001829` and `14000183B`. The third is somewhere else entirely."],win:"Five collectors. They are called one after the other from `1400027BD` on, and each result is xored with one licence number. That is `key[i] = e[i] ^ hash`, for keys 0 to 4."},{kind:`read`,title:`The hash`,tldr:`Start value, then per byte: xor the byte in, multiply by 1000193. At the end xor with itself shifted right by 15.`,body:`
All five collectors hash the same way with a different start value. The shortest one is the volume serial. After the API call:

${i(`
140001960  movzx eax, byte ptr [rbp-4]      ; first byte of the serial
140001964  xor   eax, 1F3D5B79              ; start value
140001969  imul  eax, eax, 1000193
14000196F  movzx ecx, byte ptr [rbp-3]      ; second byte
140001973  xor   ecx, eax
140001975  imul  eax, ecx, 1000193
   ...                                      ; third and fourth byte the same way
140001993  mov   eax, ecx
140001995  shr   eax, 0F
140001998  xor   eax, ecx
14000199F  ret
`)}

The compiler unrolled the loop: four bytes, four rounds. In Python:

${i(`
def mix(seed, data):
    s = seed
    for b in data:
        s = ((s ^ b) * 0x01000193) & 0xFFFFFFFF
    return s ^ (s >> 15)
`)}

What goes in, per collector:

${i(`
collector   start     bytes hashed
140001820   811C9DC5  CPUID leaf 0: EBX, EDX, ECX (the 12 letters of the vendor), then leaf 1: EAX
140001920   1F3D5B79  the volume serial, 4 bytes
1400019A0   9747B28C  the letters of the computer name
140001A80   2545F491  [7FFE0260], [7FFE026C], [7FFE0270]: build, major, minor, 4 bytes each
140001B50   5BD1E995  [PEB+B8] processors, 4 bytes; [PEB+120] build, 16 bits read, hashed as 4 bytes
`)}

Numbers are hashed as they sit in memory: lowest byte first.

Fill in the starter with kestrel's values and the loop, and save it as \`anchor64_fp.py\`: the patch script later in this mission imports it. Test: the hash of kestrel's volume serial \`7C3A91E4\` is \`4EFE6B41\`.

${i(t)}
`},{kind:`hex`,title:`Kestrel’s hashes`,intro:"From your script, with the values in `kestrel_box.txt`.",rounds:[{ask:`The hash of the CPU (vendor + signature)?`,answer:`58AD8FBD`,hint:"Sixteen bytes: `GenuineIntel` as letters, then `EA 06 09 00`. Start value `811C9DC5`."},{ask:`The hash of the computer name?`,answer:`0309D753`,hint:"The ten letters of `KESTREL-PC`, no zero byte at the end. Start value `9747B28C`."},{ask:`The hash of the three values from the shared page?`,answer:`435D1883`,hint:"Build 19045 is `4A65`. Twelve bytes: `65 4A 00 00`, `0A 00 00 00`, `00 00 00 00`."},{ask:`The hash from the PEB?`,answer:`F875A652`,hint:"Eight bytes: 12 processors as `0C 00 00 00`, then the build as `65 4A 00 00`."}],win:`Five hashes of a box you have never seen. With the licence numbers they give five of the six keys. Time to see if the program agrees.`},{kind:`read`,title:`Lie to it once`,tldr:`Before you patch anything: one run in the debugger where every collector returns kestrel’s hash.`,body:`
Prove the numbers before you cut the file. Stop at the \`ret\` of each collector and put kestrel's hash into EAX.

Two rules from the guards mission apply, because the same four guards are in here:

- **Hardware breakpoints only.** A software breakpoint is a \`CC\` byte in guarded code. The guards would poison the keys and you would chase your own tail.
- **Four debug registers.** You need more stops than that. So the script sets one, uses it, removes it, sets the next.

${i(r)}

Save it as \`C:\\ra\\spoof.txt\`. Then:

- \`init "C:\\ra\\anchor64.exe", "hello", "C:\\ra"\`
- F9 until you are at the entry point \`140003220\`
- \`scriptexec "C:\\ra\\spoof.txt"\`
- read the Log tab, then F9 and look at the program's console

The status line is clean now: \`Machine verified. Pro features unlocked.\` The text key was right.

The Log says \`export code: DCA2EA74-\` and then a second half that depends on your box (on ours it was \`5FE0EF41\`). On kestrel's box the code for \`hello\` is \`DCA2EA74-67A1335D\`.

First half right. Second half wrong.
`},{kind:`quiz`,title:`Half right`,question:`All five collectors returned kestrel’s hashes. The status text is right, the first half of the export code is right, the second half is wrong. What is going on?`,options:[`The licence has six numbers and you fed five. The sixth key is made later, somewhere else, from values the program reads again`,`One of the five hashes is wrong`,`A guard fired because of the hardware breakpoints`,`The export code is random in its second half`],answer:0,explain:`A wrong hash would have broken the first half or the text. Hardware breakpoints change no byte, so the guards are quiet. Count again: six licence numbers, five collectors. And you already saw where the build number is read a second time: 1400022A0, inside the export function.`},{kind:`read`,title:`The late read`,tldr:`The sixth key is built inside the export function, from a fresh read of the build number and a fresh CPUID. Fingerprinting once at start-up would be too easy to fake.`,body:`
Here is the code around your second stop, in the export function:

${i(`
140002284  call  140001BD0                         ; the virtual CPU runs the bytecode
140002289  mov   r15d, eax
14000228C  call  1400012A0                         ; a guard
140002291  mov   r8d, eax
140002294  imul  r9d, dword ptr [7FFE0260], 9E3779B1   ; build number, read again
1400022A0  mov   eax, 1
1400022A5  xor   ecx, ecx
1400022A7  cpuid                                   ; the third CPUID
1400022A9  xor   r8d, r15d
1400022AC  rol   eax, 0D
1400022AF  xor   edi, eax                          ; EDI came in holding e[5]
1400022B1  xor   edi, r9d
`)}

So the sixth key is:

${i(`
key[5] = e[5] ^ (build * 9E3779B1) ^ rol(cpu_signature, 13)
`)}

No function, no return value to fake. Two raw reads in the middle of the code that uses them. This is how the real ones do it: the first fingerprint at start-up is the visible one, and the same facts are read again, later, far away, inline, in code that runs only when a feature is used. Miss one and the program works for ten minutes and then does not.

For kestrel's box: build \`19045\` times \`9E3779B1\`, cut to 32 bits, is \`75102CD5\`. His CPU signature is \`000906EA\`.

In the debugger that is two more stops. After the \`imul\` (at \`1400022A0\`) set \`r9d = 75102CD5\`. After the \`cpuid\` (at \`1400022A9\`) set \`eax = 906EA\`. Add them to your script before the last block:

${i(`
bph 1400022A0, x
run
r9d = 75102CD5
bphc 1400022A0
bph 1400022A9, x
run
eax = 906EA
bphc 1400022A9
`)}

Run it again. The Log says \`export code: DCA2EA74-67A1335D\`. That is kestrel's code, on your box.

You did not touch the virtual CPU. You never decrypted its bytecode yourself or read one handler. With the right keys it simply runs. That is the usual way through a VM in a machine-bound protection: feed it, don't fight it.
`},{kind:`read`,title:`Make it permanent`,tldr:`Six patches that turn every read into kestrel’s constant, then the guards get new numbers.`,body:`
The debugger run was the proof. The release is a file.

**Five collectors.** Each becomes two instructions at its first byte: \`mov eax, hash\` / \`ret\`. In bytes: \`B8\`, the hash lowest byte first, \`C3\`. For the volume collector at \`140001920\` with hash \`4EFE6B41\`:

${i(`
B8 41 6B FE 4E C3
`)}

**The late read.** 21 bytes from \`140002294\` to \`1400022A8\`: the \`imul\`, the \`mov eax, 1\`, the \`xor ecx, ecx\` and the \`cpuid\`. Replace them with two constants and padding:

${i(`
140002294  41 B9 D5 2C 10 75        mov r9d, 75102CD5
14000229A  90 90 90 90 90 90        (six nops)
1400022A0  B8 EA 06 09 00           mov eax, 906EA
1400022A5  90 90 90 90              (four nops)
`)}

**The guards.** Everything you just patched is inside guarded code. Same web as in “Guards guarding guards”, same loop, same parameters, and the table of \`(rva, length, expected)\` is at \`140016000\`, file offset \`13800\`. Recompute the four expected checksums over your patched file and write them into the table. Stubbing the guards with \`31 C0 C3\` works too.

File offsets: code at \`1400xxxxx\` below \`140010000\` is at \`address - 140001000 + 400\`.

The starter has the offsets, the guard loop and the reseal. You write the six patches.

${i(n)}

Then run your file. No debugger, no script:

${i(`
C:\\ra> anchor64_crew.exe hello
BlinkNote Pro 5.0 - Blinksoft
Licensed to: kestrel
Status: Machine verified. Pro features unlocked.
Export code: DCA2EA74-67A1335D
`)}
`},{kind:`serial`,title:`Prove it runs`,intro:"Run your cracked program with each word, in `C:\\ra` next to `blinknote.lic`, and paste the export code it prints. Only a program with all six keys right gets these.",names:[`offby1`,`blinksoft`,`release`],serialFor:e,hints:["First half right and second half wrong means the late read at `140002294` is not patched, or patched with the wrong numbers.","Everything wrong although the patches are in: the guards. Reseal the table at file offset `13800`, or stub all four guards.","Check with `hello` first: it must print `DCA2EA74-67A1335D`."],win:`patchwork copied your exe and kestrel’s licence to three boxes: an Intel, an AMD and a VM. Same export codes on all of them. One bought copy, every machine.`},{kind:`read`,title:`What the real thing adds`,tldr:`Same design: fingerprint, token, keys used instead of checked, reads repeated late. The difference is scale: you did six reads, the public write-up counts about two thousand.`,body:`
What you just did, as a method:

- **List every way the program can learn its machine.** Imports, CPUID, PEB, the shared page. Find each by its own trace: a call, two bytes, a \`gs\` prefix, an address.
- **Get the values of a machine the token works on.** Without those there is nothing to do. The token is only as good as the box it was made for.
- **Lie in the debugger first.** A run where every read returns the other machine's value proves your list is complete. Half-right output means the list is not.
- **Then make the lie permanent**, and deal with whatever watches the code.

Maurice Heumann published a write-up in March 2024, “Bypassing Denuvo in Hogwarts Legacy”. It describes the same design from the outside: the game collects a fingerprint of the machine, sends it with a proof of ownership to the vendor's server, and gets back a token that works only with that fingerprint. The game needs the token to decrypt values at run time, and it checks the fingerprint again while it runs. His approach was the one you used: find every feature that goes into the fingerprint and make the game see the original machine's values.

His numbers show what scale does. About **2000** hooks and patches. Five months of work: two for most of the fingerprint features, three more for the last one. And he says the result still crashed now and then, because he had not found every late check. You had six reads and one late check. The write-up does not name the features it found, so do not take our five sources as a list of theirs.

What else the big ones stack on top, all of which you have met one at a time:

- the fingerprint code and the key use run inside a **virtual CPU** (“Break a VM”), a different one per build
- **obfuscated** handlers: opaque branches, flattened flow, arithmetic that lies
- far more **guards** than four, and no table to reseal
- the token comes from a **server** and is tied to an account, so there is no licence file to pass around

One more route exists for our target, and it is a real release: swap the RSA key, reseal, and you can sign licences yourself. With the six keys you now know (\`e[i] ^ hash[i]\`), that makes a keygen that takes anybody's \`fpdump\` output and writes them a licence. The exe stays bound to a machine. It is just your signature on the token.
`}]};export{a as ANCHOR_SOURCES,o as anchor};