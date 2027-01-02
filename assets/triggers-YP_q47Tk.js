import{nt as e}from"./checks-BbUFMypo.js";var t=`# Mission "Triggers": every instruction in trigger64.exe that touches the licence bytes or the name hash.
#   python trigger64_xrefs.py trigger64.exe          (needs: pip install capstone pefile)
# A trigger has to read the licence to test it. So the list of readers is the list of triggers,
# whether they ever ran or not.
import sys
import capstone, pefile
from capstone import x86

BASE = 0x140000000
KEY, NH = 0x140016070, 0x140016080          # 16 bytes each


def scan(path):
    """(address of instruction, 'KEY' or 'NH', byte index, start of its function) for every reference"""
    data = open(path, 'rb').read()
    pe = pefile.PE(data=data)
    text = next(s for s in pe.sections if s.Name.startswith(b'.text'))
    code = text.get_data()
    md = capstone.Cs(capstone.CS_ARCH_X86, capstone.CS_MODE_64)
    md.detail = True
    out = []
    for e in pe.DIRECTORY_ENTRY_EXCEPTION:                       # one entry per function
        a, b = e.struct.BeginAddress, e.struct.EndAddress
        for ins in md.disasm(code[a - text.VirtualAddress:b - text.VirtualAddress], BASE + a):
            for op in ins.operands:
                if op.type == x86.X86_OP_MEM and op.mem.base == x86.X86_REG_RIP:
                    target = ins.address + ins.size + op.mem.disp
                    if KEY <= target < KEY + 16:
                        out.append((ins.address, 'KEY', target - KEY, BASE + a))
                    elif NH <= target < NH + 16:
                        out.append((ins.address, 'NH', target - NH, BASE + a))
    return out


if __name__ == '__main__':
    refs = scan(sys.argv[1])
    by_fn = {}
    for addr, what, i, fn in refs:
        by_fn.setdefault(fn, []).append((addr, what, i))
    for fn in sorted(by_fn):
        keys = [r for r in by_fn[fn] if r[1] == 'KEY']
        print('function %X: %d reads of the licence, %d of the name hash' % (fn, len(keys), len(by_fn[fn]) - len(keys)))
    print('%d functions, %d references to the licence bytes' % (len(by_fn), sum(1 for r in refs if r[1] == 'KEY')))
`,n=`# Mission "Triggers": one crack for all fifty triggers.
#   python trigger64_crack.py trigger64.exe trigger64_crew.exe
# The triggers compare the licence bytes with the name hash. Both are made once, at start, by two functions.
# Replace both functions: they now write the bytes of a pair that is known to match (kestrel and his licence).
import struct, sys

NAME_HASH, DECODE = 0x140002DD0, 0x140002E40
# dumped from the running program with kestrel's genuine licence: 16 bytes at 140016080 and at 140016070
NH = bytes.fromhex('00' * 16)       # TODO: your dump
KEY = bytes.fromhex('00' * 16)      # TODO: your dump


def off(va):
    return va - 0x140001000 + 0x400


def stub(sixteen, returns_one):
    """TODO: the machine code of
         mov rax, <first 8 bytes>      48 B8 + 8 bytes
         mov [rdx], rax                48 89 02
         mov rax, <last 8 bytes>       48 B8 + 8 bytes
         mov [rdx+8], rax              48 89 42 08
         mov eax, 1                    B8 01 00 00 00     (only if returns_one)
         ret                           C3"""
    raise NotImplementedError


def crack(data):
    data = bytearray(data)
    for va, code in ((NAME_HASH, stub(NH, False)), (DECODE, stub(KEY, True))):
        data[off(va):off(va) + len(code)] = code
    return bytes(data)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: python trigger64_crack.py IN.exe OUT.exe')
    open(sys.argv[2], 'wb').write(crack(open(sys.argv[1], 'rb').read()))
    print('name_hash and decode replaced')
`,r=e=>"```\n"+e.replace(/^\n/,``).replace(/\n*$/,`
`)+"```",i={id:`m11`,title:`Triggers`,target:`BlinkCalc 2.0 (Blinksoft)`,binary:`trigger64.exe`,extras:[`workload.txt`,`short.txt`],minutes:90,xp:1e3,skills:[`delayed triggers`,`coverage`,`static cross-references`],brief:`The crack passed every test and got nuked a day later. The real check is fifty small ones that fire late, in places no five-minute test reaches. Find them all without waiting for them.`,status:`playable`,steps:[{kind:`chat`,title:`Nuked`,lines:[{who:`kestrel`,text:`**BlinkCalc 2.0**. patchwork cracked it in ten minutes yesterday. one check at start, two jumps. tested, packed, released.`},{who:`kestrel`,text:`today: **NUKED**. reason: “bad crack, wrong results after long use”. our tag is on that.`},{who:`patchwork`,text:`i tested it! adds, multiplies, all correct. i ran a whole session.`},{who:`mov_eax`,text:`you ran twelve commands. somebody ran nine hundred. a few dozen commands in, the sums start to drift. no message. just wrong numbers.`},{who:`mov_eax`,text:`the check at start is a decoy. the real check is cut into small pieces and scattered through the calculator. each piece runs once in a while. they are called **triggers**.`},{who:`kestrel`,text:`how many?`},{who:`mov_eax`,text:`that is the question, isn’t it. you cannot count them by waiting for them. @handle, find every one, including the ones that never ran.`}]},{kind:`read`,title:`What a trigger is`,tldr:`A small licence check hidden in normal code. It runs rarely, and when it fails it damages the work instead of complaining.`,body:`
A classic check runs once, at start, and says so when it fails. You crack it in one sitting because you can see it fail.

A **trigger** is built to waste that sitting:

- **It is small.** It tests one fact about the licence, not the whole licence. One byte, or two bytes against each other.
- **It sits in working code.** Inside the function that adds, inside the one that saves. There is no “licence function” to find.
- **It runs rarely.** Every ninth use of a feature. Only after the two-hundredth command. Only in level 4.
- **It fails silently.** No message box, no exit. A result is off by a few. A save file is subtly broken. The player falls through the floor an hour in.

The vendor's goal is not to stop your crack. It is to make your crack **look finished** when it is not, so you release it. A nuked release costs a crew more than a late one.

Fifty triggers that each test a different small fact add up to a full licence check. No single one of them is worth patching, and you have to get all of them.

So the job changes. It is no longer “find the check”. It is **“prove you found every check”**.
`},{kind:`checklist`,title:`Set up`,intro:"Three files into `C:\\ra`. BlinkCalc is a stack calculator: numbers go on a stack, operations take from it. It can read a whole session from a file.",items:["I downloaded `trigger64.exe`, `short.txt` (12 commands) and `workload.txt` (900 commands) into `C:\\ra`","kestrel’s genuine licence: I ran `trigger64.exe kestrel A985DB6B-2BF0304C-F2AEF304-DFF5D500 short.txt`. It ends with `Session digest: 732E178C`","The same with `workload.txt`: `Session digest: C9F53678`","I tried `trigger64.exe offby1 11111111-22222222-33333333-44444444 short.txt`: `Unregistered copy`",`I know what the digest is: a checksum over every result of the session, with the name mixed in at the end. Same name and same session must give the same digest`]},{kind:`read`,title:`The crack that got nuked`,tldr:`Two jumps after the licence is decoded. Remove them and the program says Licensed to anybody.`,body:`
Do what patchwork did, so you see what he saw. The start of the program:

${r(`
140002F95  lea  rdx, [140016080]
140002F9C  call 140002DD0                 ; hash the name into 16 bytes at 140016080
140002FA5  lea  rdx, [140016070]
140002FAC  call 140002E40                 ; decode the licence text into 16 bytes at 140016070
140002FB1  test eax, eax
140002FB3  je   14000304E                 ; wrong shape -> "Unregistered copy"
140002FB9  movzx eax, byte ptr [140016070] ; first licence byte
   ...                                    ; compare with something made from the name hash
140002FE0  jne  14000304E                 ; no match -> "Unregistered copy"
`)}

Two jumps to the same bad place. Remove both:

- \`140002FB3\`: six bytes \`0F 84 95 00 00 00\` become six \`90\`. File offset \`23B3\`.
- \`140002FE0\`: two bytes \`75 6C\` become \`90 90\`. File offset \`23E0\`.

Save it as \`trigger64_naive.exe\` and run both sessions with the name \`offby1\` and the licence \`11111111-22222222-33333333-44444444\`.

For comparison, these are the digests a **genuine** offby1 licence gives: short session \`08CD2331\`, long session \`4A28834D\`.
`},{kind:`hex`,title:`Test it like patchwork, then like a user`,intro:"Your `trigger64_naive.exe`, name `offby1`, licence `11111111-22222222-33333333-44444444`.",rounds:[{ask:"The session digest with `short.txt`?",answer:`08CD2331`,hint:"It says `Licensed to: offby1` and the digest is on the last line. If it still says Unregistered, one of the two jumps is not patched."},{ask:"The session digest with `workload.txt`?",answer:`CC56D2BA`,hint:"Same program, same name, the long file. It should be `4A28834D` and it is not."}],win:`Short session: identical to a bought copy. Long session: wrong, with no hint of where it went wrong. That is the release that got nuked.`},{kind:`quiz`,title:`Why the test passed`,question:`The short session gave exactly the right digest. What does that prove about the crack?`,options:[`Only that no trigger ran in those twelve commands. It says nothing about the ones that did not run`,`That the crack is right and the long session file is broken`,`That the triggers only look at the name`,`That the digest is not affected by the licence`],answer:0,explain:`A test only vouches for the code it executed. This is the whole problem with triggers, and it has a name: coverage. Twelve commands executed zero of the fifty triggers. The long session executed all of them, with a licence that was garbage.`},{kind:`read`,title:`Catch one`,tldr:`Every trigger must read the licence bytes. A hardware read breakpoint on them catches each trigger that runs. Only those.`,body:`
A trigger tests the licence, so it has to **read** it. The decoded licence is 16 bytes at \`140016070\`. Watch those bytes.

A hardware breakpoint covers at most 8 bytes, so use two. Set them **after** the decoder has written the bytes, or you stop sixteen times inside the decoder:

${r(`
init "C:\\ra\\trigger64.exe", "kestrel A985DB6B-2BF0304C-F2AEF304-DFF5D500 short.txt", "C:\\ra"
`)}

F9 to the entry point (\`1400036A0\`). Then:

${r(`
bp 140002FB1
`)}

F9. You are right after the decoder. Then:

${r(`
bc
bph 140016070, r, 8
bph 140016078, r, 8
`)}

Now F9 and note where you stop, again and again, until the program ends. A read breakpoint stops **after** the instruction that read.

Do it once with \`short.txt\` and once with \`workload.txt\` (same \`init\` line, other file name).

With the long session the second stop is inside the function at \`1400027D0\`. Scroll up from where you stopped and you see a whole trigger. They all have the same shape. Here is the first trigger of the add function at \`140001000\`:

${r(`
140001041  mov  edx, dword ptr [140016034]     ; how often "add" has been used
140001047  lea  r8d, [rdx+1]
14000104B  mov  dword ptr [140016034], r8d     ; count this use
140001052  cmp  r8d, 16
140001056  jb   1400010EC                      ; fewer than 22 uses: skip the trigger
   ...                                         ; (uses mod 6) == 3 ?
14000107F  jne  1400010EC                      ; no: skip the trigger
140001081  movzx r9d, byte ptr [140016071]     ; licence byte 1
140001089  xor  r9b, byte ptr [140016077]      ; xor licence byte 7
140001090  movzx r10d, byte ptr [140016081]    ; ... against bytes of the name hash
`)}

Read the conditions. This trigger does nothing for the first 21 additions. After that it runs on every sixth one. And when the two licence bytes do not fit the name, it adds 152 to the result of that addition and moves on.
`},{kind:`hex`,title:`What the breakpoint sees`,intro:`From your two debugger runs with kestrel’s genuine licence. Count stops after you set the two read breakpoints.`,rounds:[{ask:"`short.txt`: how many times do you stop before the program ends?",answer:`1`,hint:`One stop, then the process exits.`},{ask:`Where is that one stop?`,answer:`140002FC0`,hint:`It is the visible check in the start-up code: the read of the first licence byte at 140002FB9. You stop on the instruction after it.`},{ask:"`workload.txt`: the first stop is the same. Where is the second?",answer:`1400028FB`,hint:`Keep pressing F9 after the first stop. The Log tab shows each hardware breakpoint hit with its address.`}],win:`Twelve commands: the breakpoint sees the decoy and nothing else. You could press F9 through 900 commands and collect them. On a real program you would be playing for a week, and still not know if you saw them all.`},{kind:`read`,title:`Count them without running them`,tldr:`Running finds what runs. Reading the code finds what is there: list every instruction that references the licence bytes.`,body:`
The debugger answers “who read this **now**”. You need “who **can** read this, ever”. That is a question about the code, not about a run, so ask the code.

Every read you saw was an instruction with the address of a licence byte in it: \`movzx r9d, byte ptr [140016071]\`. In 64-bit code that address is stored as a distance from the instruction, so you cannot search for the bytes \`71 60 01 40\`. You have to disassemble, compute each instruction's target, and keep the ones that land in \`140016070\` to \`14001607F\`.

That is what a **cross-reference** list is. Ghidra and IDA build it for you (press X on the address). x64dbg has it too: select the address in the dump, right-click, **Find references**. Here you build it yourself once, in forty lines, so it stops being magic:

${r(t)}

Run it on the untouched \`trigger64.exe\`.

It prints one line per function. Fourteen of them are the calculator's operations. The last one, \`140002F40\`, is the start-up code with the decoy check.

Each trigger reads one licence byte, or two. So the reads in the fourteen operations are the triggers: 17 triggers test one byte and 33 test two, \`17 + 2·33 = 83\` reads. **Fifty triggers.** The short session touched none of them. The debugger showed you three before you got bored.
`},{kind:`hex`,title:`The census`,intro:"From the output of `trigger64_xrefs.py`. Answers in hex.",rounds:[{ask:`How many functions reference the licence or the name hash?`,answer:`F`,hint:`The last line says it in decimal: 15.`},{ask:`How many references to the licence bytes in total?`,answer:`55`,hint:`85 in decimal: 83 in the operations and 2 in the start-up code.`},{ask:"How many reads of the licence does the add function at `140001000` have?",answer:`5`,hint:`First line of the output. Five reads: three triggers, two of them test two bytes.`},{ask:`Which function has the most reads of the licence? Its address.`,answer:`140002090`,hint:"Nine reads. It is the `sum` operation."}],win:`A list you can finish: fifty triggers in fourteen functions, found without executing one of them.`},{kind:`read`,title:`Fifty jumps, or two functions`,tldr:`All fifty compare the same two things. Do not patch fifty readers. Patch the two writers.`,body:`
You could now patch fifty conditional jumps. It would work. It is fifty chances for a typo, and the next version moves all of them.

Look at what the triggers have in common instead. Every one compares **licence bytes** with **name-hash bytes**. Both arrays are written once, at start, by two small functions:

${r(`
140002DD0   name_hash(name, out)      writes 16 bytes to 140016080
140002E40   decode(licence, out)      writes 16 bytes to 140016070, returns 1 if the text had the right shape
`)}

If those 32 bytes are a pair that fits, every trigger is satisfied, forever, whatever the user typed. And you own one pair that fits: kestrel and his licence.

**Dump the pair.** Run to \`140002FB1\` again with kestrel's genuine licence and print both arrays:

${r(`
log "{p:qword:[140016080]} {p:qword:[140016088]}"
log "{p:qword:[140016070]} {p:qword:[140016078]}"
`)}

The Log shows four 64-bit numbers. Memory is lowest byte first, so the number \`CB4A5B4FBCC2CA19\` is the bytes \`19 CA C2 BC 4F 5B 4A CB\`. Write each array down as 16 bytes in memory order. The licence array you can check against the licence text: it is the same 32 hex digits.

**Replace both functions.** Each one gets a new body at its first byte that writes 16 constant bytes to the address in RDX (the second argument) and returns:

${r(`
48 B8 xx xx xx xx xx xx xx xx     mov rax, first 8 bytes
48 89 02                          mov [rdx], rax
48 B8 xx xx xx xx xx xx xx xx     mov rax, last 8 bytes
48 89 42 08                       mov [rdx+8], rax
C3                                ret
`)}

For \`decode\`, put \`B8 01 00 00 00\` (\`mov eax, 1\`) before the \`ret\`: it must report a good shape. That is 28 bytes for one function and 33 for the other, both far smaller than what they replace.

The name the program **prints** and mixes into the digest is still the one the user typed. Only the two arrays the triggers look at are frozen.

The decoy check passes too, by itself: it compares the same arrays. You do not need the two NOP patches any more. Start from the untouched exe.

${r(n)}
`},{kind:`serial`,title:`Nine hundred commands`,intro:"Run your cracked program with each name, any licence text, and `workload.txt`. Paste the session digest. All fifty triggers run in that session.",names:[`offby1`,`patchwork`,`nuked`],serialFor:e,hints:["`trigger64_crew.exe offby1 x workload.txt`. The licence can be anything now, even one letter.","For `offby1` the digest is `4A28834D`. If you get `CC56D2BA`, you are running the naive crack.","“Unregistered copy” means only one of the two functions is replaced, or a byte of your dump is wrong. The licence array must be `A9 85 DB 6B 2B F0 30 4C F2 AE F3 04 DF F5 D5 00`."],win:`Same digests as three bought licences, over a session that runs every trigger. kestrel is writing the nfo: “proper. previous release was nuked, this one is tested.”`},{kind:`read`,title:`What you can do now`,tldr:`Test coverage is part of a crack. Find checks from the data they must read, statically, and kill them where the data is born.`,body:`
The moves:

- **A crack that passes a short test is untested.** Ask what your test executed. If the answer is “the start-up code”, you have tested the decoy.
- **Find triggers by what they need.** They must read something that depends on the licence. Find that data, then list everything that references it. That list does not care how rarely a trigger runs.
- **Dynamic and static answer different questions.** A read breakpoint tells you the truth about one run. Cross-references tell you about all runs. Use the first to find the data, the second to find the readers.
- **Go upstream.** Fifty readers, two writers. Fix the writers.
- **Then test long.** The vendor's whole bet is that you will not. A scripted session that exercises every feature is part of the release.

What the real ones do to make each of those harder:

- **No two writers.** Each trigger recomputes what it needs from raw inputs, in its own way. You met a small version of that in “Denuvo-style: bound to the machine”: the late read inside the export function. Then there is no upstream point and you are back to finding every site.
- **No plain reads.** The reference to the licence data is computed at run time, or the trigger runs inside a virtual CPU. A disassembler's cross-reference list comes back empty, and you need a trace of real executions, or an emulator that logs every memory read.
- **Triggers that need the game.** They sit in code that only runs in a boss fight. Coverage then means playing, or forcing the code to run out of order.
- **Damage that shows late.** A trigger sets a flag, and something else acts on it ten minutes later. The place that goes wrong is not the place that checked.

Maurice Heumann's write-up on Denuvo (the one from the last mission) ends exactly here: his bypass still crashed now and then, because he had not found every runtime check. The method does not change with scale. The census gets longer.
`}]};export{i as triggers};