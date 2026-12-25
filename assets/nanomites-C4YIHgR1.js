import{K as e,m as t}from"./checks-BbUFMypo.js";var n=`# nano64.exe (mission "Nanomites"): read the parent's table, put the jumps back into the child's code.
#   python nano64_fix.py nano64.exe nano64_fixed.exe
import struct, sys

BASE, CHECK = 0x140000000, 0x140001000            # image base, start of the check (offsets in the table count from here)
TABLE = 0x14000F000                               # count at +8, entries at +C: three dwords each
TEXT = (0x1000, 0x400)                            # .text: RVA, file offset
RDATA = (0xF000, 0xD800)
JCC = ['jo', 'jno', 'jb', 'jae', 'je', 'jne', 'jbe', 'ja', 'js', 'jns', 'jp', 'jnp', 'jl', 'jge', 'jle', 'jg']


def off(va, sec):
    return va - BASE - sec[0] + sec[1]


def table(f):
    """every entry as (address of the breakpoint, condition code, address the jump goes to)"""
    # TODO: read the count, then for entry i: key = (9E3779B9 * (i + 1)) ^ 4E414E4F, cut to 32 bits.
    # Each of the three dwords is xored with that key: offset of the breakpoint, condition code, offset of the target.
    raise NotImplementedError


def fix(f):
    f = bytearray(f)
    for site, cc, target in table(f):
        o = off(site, TEXT)
        assert f[o:o + 6] == bytes.fromhex('CC9090909090'), 'no nanomite at %X' % site
        # TODO: write the 6-byte jump here: 0F, then 80 + condition code, then the distance (4 bytes, signed),
        # counted from the end of the jump: target - (site + 6)
        raise NotImplementedError
    return bytes(f)


if __name__ == '__main__':
    f = open(sys.argv[1], 'rb').read()
    for site, cc, target in table(f):
        print('%X  %-3s %X' % (site, JCC[cc], target))
    open(sys.argv[2], 'wb').write(fix(f))
`,r=e=>"```\n"+e.replace(/^\n/,``).replace(/\n*$/,`
`)+"```",i={id:`s14`,title:`Nanomites`,target:`BlinkLock 2.0 (Blinksoft)`,binary:`nano64.exe`,minutes:90,xp:650,skills:[`nanomites`,`self-debugging`,`debug loop`,`Jcc encoding`],brief:`The serial check has no conditional jumps. Where they were there are breakpoints, and a second copy of the program, attached as debugger, decides every branch. Take the table from the parent and give the child its jumps back.`,status:`playable`,steps:[{kind:`chat`,title:`Two of them`,lines:[{who:`patchwork`,text:`BlinkLock 2.0. task manager shows it twice. i attach to the second one: x64dbg says no. i start it alone: it dies on the first instruction that matters.`},{who:`patchwork`,text:"and the check has no jumps. compare, then a `CC`, then five nops. compare, `CC`, five nops. seven times."},{who:`mov_eax`,text:"nanomites. the first copy debugs the second. every `CC` is a breakpoint that lands in the parent, and the parent knows what jump used to be there. it looks at the flags, moves the child’s RIP, lets it run."},{who:`kestrel`,text:`so the logic of the check is not in the check.`},{who:`mov_eax`,text:`half of it is in another process. and your debugger cannot attach, because the seat is taken. windows allows one debugger per process.`},{who:`kestrel`,text:`@handle: get the table out of the parent, put the jumps back, hand me a copy that runs alone. then a keygen.`}]},{kind:`read`,title:`What a nanomite is`,tldr:`A conditional jump replaced by a breakpoint. Condition and destination live in a table in another process, which is also the only debugger the child can have.`,body:`
A conditional jump is three facts: **where** it is, **when** it is taken, and **where it goes**. \`jne 14000108D\` at \`14000106D\` holds all three in six bytes.

A nanomite takes the six bytes away and leaves \`CC\`: the one-byte breakpoint instruction, \`int3\`. The three facts go into a table. The table goes into another process.

That other process starts the protected one **as its debugger**. From then on:

- the child runs into \`CC\`. The CPU raises a breakpoint exception.
- Windows stops the child and reports the exception to its debugger: the parent.
- the parent reads the child's registers, finds the address in its table, tests the flags the way the missing jump would have, and writes a new RIP into the child.
- the child continues, at the jump target or right behind the nanomite.

Two protections in one move:

- **The code is incomplete.** A dump of the child has holes where the decisions were. A disassembler shows straight-line code that makes no sense.
- **The debugger seat is taken.** A process can have one debugger. The parent has it. You cannot attach.

The idea and the name come from the Armadillo protector, which shipped it in the early 2000s. It is slow, since every branch costs two trips through the kernel, so protectors only use it on the code that matters.
`},{kind:`checklist`,title:`Set up`,intro:`See the three faces of the program before you open anything.`,items:["I downloaded `nano64.exe` into `C:\\ra`","In a console: `nano64.exe kestrel 11111111-22222222` prints `Wrong serial.`","The parent starts its child with one more argument, `#`. I did the same by hand: `nano64.exe kestrel 11111111-22222222 #`. Nothing is printed, and `echo %errorlevel%` shows `-2147483645`, which is `80000003`: a breakpoint nobody caught",'In x64dbg: `init "C:\\ra\\nano64.exe", "kestrel 11111111-22222222 #", "C:\\ra"`, F9 to the entry point `140001940`, F9 again. The Log says `First chance exception on 000000014000100E (80000003, EXCEPTION_BREAKPOINT)!`',"I looked at `140001000` in the disassembly: a loop with compares and no conditional jump anywhere"]},{kind:`read`,title:`The child without its parent`,tldr:`Straight-line code with seven holes. Each hole follows a compare, so you can see that a decision belongs there, not which.`,body:`
This is the whole check, at \`140001000\`. RCX is the name, EDX and R8D are the two halves of the serial:

${r(`
140001000  mov   r9d, 4E414E30
140001006  xor   r10d, r10d
140001009  movzx eax, byte ptr [rcx]
14000100C  test  al, al
14000100E  int3  + 5 nops                  ; ?
140001014  cmp   al, 61
140001016  int3  + 5 nops                  ; ?
14000101C  cmp   al, 7A
14000101E  int3  + 5 nops                  ; ?
140001024  sub   al, 20
140001026  xor   r9d, eax
140001029  imul  r9d, r9d, 1000193
140001030  rol   r9d, 7
140001034  test  r10d, 1
14000103B  int3  + 5 nops                  ; ?
140001041  add   r9d, 5F3759DF
140001048  jmp   140001051
14000104A  xor   r9d, DEADC0DE
140001051  inc   rcx
140001054  inc   r10d
140001057  jmp   140001009
140001059  cmp   r10d, 3
14000105D  int3  + 5 nops                  ; ?
140001063  mov   eax, r9d
140001066  xor   eax, 0FFB10C5
14000106B  cmp   eax, edx
14000106D  int3  + 5 nops                  ; ?
140001073  mov   eax, r9d
140001076  rol   eax, D
140001079  add   eax, r10d
14000107C  not   eax
14000107E  cmp   eax, r8d
140001081  int3  + 5 nops                  ; ?
140001087  mov   eax, 1
14000108C  ret
14000108D  xor   eax, eax
14000108F  ret
`)}

Read it as it stands and it is nonsense: a loop that can never end, a \`sub al, 20\` on every letter, both an \`add\` and nothing reaching the \`xor\`.

You can guess some of it. A compare with \`61\` and \`7A\` smells like “is it a lower-case letter”. Guessing is how people get a keygen that works for kestrel and fails for a name with a digit in it. The facts exist, exactly, in the parent.

Behind the function, at \`140001090\`, \`140001098\` and \`1400010A0\`, there are three more of the same holes in code that nothing jumps to. Keep them in mind.
`},{kind:`read`,title:`Debug the debugger`,tldr:`The parent is an ordinary program with a debug loop. One function in it answers “where does the child go now”. Break there and watch it decide.`,body:`
You cannot debug the child. Nothing stops you from debugging the **parent**: load the program normally, without the \`#\`.

A debugger, any debugger, is a loop around three Windows functions, and the parent's is at \`140001250\`:

${r(`
1400012EA  call CreateProcessA               ; start the child, with the flag DEBUG_ONLY_THIS_PROCESS
140001304  call WaitForDebugEvent            ; sleep until the child does something reportable
   ...     a breakpoint exception inside the check?
1400013E2  call GetThreadContext             ; the child's registers
1400013E8  mov  edx, dword ptr [rbp+14]      ; its EFLAGS
1400013EB  mov  ecx, r15d                    ; the breakpoint's address, as an offset from 140001000
1400013EE  call 140001480                    ; decide
1400013F3  cmp  eax, -1                      ; not in the table: not ours
   ...     RIP = 140001000 + eax
140001415  call SetThreadContext             ; write the registers back
140001456  call ContinueDebugEvent           ; let the child run
`)}

The function at \`140001480\` is the nanomite engine. In: an offset and the flags. Out: the offset to continue at. Watch it work:

${r(`
init "C:\\ra\\nano64.exe", "kestrel 11111111-22222222", "C:\\ra"
`)}

F9 to the entry point, then:

${r(`
bp 140001480
bp 1400013F3
`)}

At the first breakpoint ECX is the offset of the nanomite the child just hit and EDX its flags. At the second, EAX is the answer. Thirty stops by hand is no fun, so turn both into **log points**: a breakpoint with a log text and a break condition of 0 writes its line and never stops.

${r(`
bplog 140001480, "nanomite {x:ecx} flags {x:edx}"
bpcnd 140001480, 0
bplog 1400013F3, "-> {x:eax}"
bpcnd 1400013F3, 0
`)}

F9, and the Log tab fills up while the program runs to its end.

First lines of what you get for \`kestrel\` and a wrong serial:

${r(`
nanomite E flags 202   -> 14
nanomite 16 flags 206  -> 1C
nanomite 1E flags 283  -> 24
nanomite 3B flags 246  -> 41
`)}

Offset \`E\` is the hole at \`14000100E\`. The answer \`14\` is the instruction right behind it: this time the jump was **not taken**. Six bytes on: not taken always means offset + 6.

**Reading the flags.** EFLAGS is a set of bits. The ones a conditional jump looks at:

${r(`
bit 0   (value 1)     CF   carry: an unsigned subtraction went below zero
bit 6   (value 40)    ZF   zero: the result was 0, the two values were equal
bit 7   (value 80)    SF   sign: the result is negative
bit 11  (value 800)   OF   overflow: a signed result did not fit
`)}

\`202\` has neither CF nor ZF. \`246\` has ZF. \`283\` has CF and SF.
`},{kind:`hex`,title:`What the parent decided`,intro:"From your log of the parent, name `kestrel`, serial `11111111-22222222`.",rounds:[{ask:"How many times was the engine at `140001480` called before the child ended?",answer:`1F`,hint:"Count the `nanomite` lines. Seven letters with four decisions each, and three more at the end. In hex."},{ask:"The last time offset `E` comes up, the flags are `246` and the answer is not `14`. What is it?",answer:`59`,hint:"The end of the name: `test al, al` sets ZF, the jump is taken."},{ask:`The offset of the very last nanomite the child hit?`,answer:`6D`,hint:"The compare of the first half of the serial. It sends the child to `8D`, the bad exit."},{ask:`Which offset of the seven holes in the check never shows up in your log?`,answer:`81`,hint:`The one behind the second compare. With a wrong first half the child never gets there.`}],win:`Thirty-one decisions for one wrong serial. Now look at what the log did not tell you.`},{kind:`quiz`,title:`Is the log enough?`,question:`You have a log of every decision for one run. Why can you not rebuild all seven jumps from it?`,options:[`A decision only shows the target when the jump was taken, and a nanomite the run never reached shows nothing. Offset 81 never appeared, and for 16, 1E and 5D you only ever saw “not taken”`,`Because the flags in the log are encrypted`,`Because the parent decides at random`,`Because x64dbg cannot log two breakpoints at once`],answer:0,explain:`A run shows what ran. You could feed it more inputs until every hole has been taken once, and on a big program you would never be sure you had them all. The parent has the complete table. Take that.`},{kind:`read`,title:`Take the table`,tldr:`The engine decrypts one entry at a time with a key made from the entry’s number. Twelve bytes per entry: where, which condition, where to.`,body:`
The engine, \`140001480\`, start to first compare:

${r(`
140001489  mov  r8, qword ptr [14000F170]      ; the table: 14000F000
140001490  mov  r10d, dword ptr [r8+8]         ; number of entries
1400014A2  add  r8, 14
1400014A6  mov  r11d, 9E3779B9                 ; running value: 9E3779B9 * (i + 1)
1400014B0  mov  r9d, r11d
1400014B3  xor  r9d, 4E414E4F                  ; key of entry i
1400014BA  mov  esi, dword ptr [r8-8]          ; first dword of the entry
1400014BE  xor  esi, r9d                       ; decrypted: an offset
1400014C1  cmp  esi, ecx                       ; is it the one we were asked about?
   ...
1400014C5  add  r11d, 9E3779B9                 ; next entry
1400014CC  add  r8, C
   ...
1400014DB  mov  eax, dword ptr [r8-4]          ; second dword: xor with the same key
`)}

So the table is at \`14000F000\`: 8 bytes of nothing, the count at \`+8\`, then entries of three dwords from \`+C\`. Entry number \`i\`, counting from 0, is xored with

${r(`
key = (9E3779B9 * (i + 1)) ^ 4E414E4F        cut to 32 bits
`)}

and decrypts to: **offset of the breakpoint**, **condition code**, **offset of the target**. Both offsets count from \`140001000\`.

**The condition code** is a number from 0 to F, and it is not Blinksoft's invention. It is the number x86 itself uses in the opcode of a conditional jump:

${r(`
0 jo    1 jno   2 jb    3 jae   4 je    5 jne   6 jbe   7 ja
8 js    9 jns   A jp    B jnp   C jl    D jge   E jle   F jg
`)}

Odd numbers are the opposite of the even number before them. The rest of the engine is exactly that list: pick the flags for the code, flip the result if the code is odd.

Decrypt the table from the file. \`14000F000\` is in \`.rdata\`: file offset \`D800\`.

${r(n)}

Fill in \`table()\` first and run it. It prints one line per entry, then stops at \`fix()\`, which you fill in two steps from now.
`},{kind:`hex`,title:`Read the table`,intro:"From the output of your `table()`.",rounds:[{ask:`How many entries does the table have?`,answer:`A`,hint:`The dword at file offset D808. Ten.`},{ask:"The condition code of the nanomite at `14000105D`?",answer:`C`,hint:"After `cmp r10d, 3`. Code C is `jl`: jump if less, signed."},{ask:"Where does the nanomite at `14000101E` jump to when taken?",answer:`140001026`,hint:"After `cmp al, 7A` with code 7, `ja`: letters above `z` skip the `sub al, 20`."},{ask:"Where does the one at `140001081` go, the one your log never showed?",answer:`14000108D`,hint:"Code 5, `jne`, to the bad exit."},{ask:`How many entries describe holes in code that never runs?`,answer:`3`,hint:`The three behind the function: 140001090, 140001098, 1400010A0.`}],win:`Seven real ones, three decoys. The decoys cost Blinksoft thirty-six bytes and would cost you an afternoon if you tried to reach them by running the program.`},{kind:`read`,title:`Put the jumps back`,tldr:`A near conditional jump is 0F, then 80 plus the condition code, then a 4-byte distance. It is six bytes: exactly the size of the hole.`,body:`
A nanomite here is six bytes, \`CC 90 90 90 90 90\`. The long form of a conditional jump is six bytes too:

${r(`
0F 8x  dd dd dd dd
   x   the condition code, 0 to F
   dd  the distance, signed, lowest byte first, counted from the end of the jump
`)}

So for the nanomite at \`14000100E\` (code 4, target \`140001059\`):

${r(`
distance = 140001059 - (14000100E + 6) = 45
bytes    = 0F 84 45 00 00 00                je 140001059
`)}

That is why the hole is six bytes wide. Real protectors are less kind: they leave one \`CC\` in place of a two-byte short jump and shift nothing, so the jump fits back only in its short form, \`7x dd\`. The method is the same.

Fill in \`fix()\` in your script and run it:

${r(`
python nano64_fix.py nano64.exe nano64_fixed.exe
`)}

Then test the copy the way the parent would start it, with nobody debugging it:

${r(`
C:\\ra> nano64_fixed.exe kestrel 11111111-22222222 #
C:\\ra> echo %errorlevel%
1
`)}

Exit code 1 is “wrong serial”, said by a child that ran to the end on its own. No \`80000003\`.
`},{kind:`upload`,title:`Hand in the fixed copy`,intro:"Drop your `nano64_fixed.exe` here. The seven holes in the check must be conditional jumps again, each with the right condition and the right target. The three decoys can stay as they are.",accept:`.exe`,check:t,hints:[`The checker names the first address that is still wrong. File offset of a hole: address − 140001000 + 400.`,'Distance = target − (address of the hole + 6). For a backward jump it is negative: write it as 4 bytes, two’s complement. Python: `struct.pack("<i", distance)`.',"The second byte is `80 + code`: code 4 gives `84`, code C gives `8C`."],win:`Seven jumps, where they were before Blinksoft’s build step took them out. The child does not need a parent any more.`},{kind:`read`,title:`An ordinary program again`,tldr:`With the jumps back the check reads top to bottom, and the fixed child can be debugged like anything else.`,body:`
Load the fixed copy with the \`#\` and it is a program like any other:

${r(`
init "C:\\ra\\nano64_fixed.exe", "kestrel 11111111-22222222 #", "C:\\ra"
bp 14000106B
`)}

F9 until you stop there. At \`cmp eax, edx\` EAX holds the first half it wants.

And the listing finally says what it does:

${r(`
140001009  movzx eax, byte ptr [rcx]       ; next letter
14000100C  test  al, al
14000100E  je    140001059                 ; end of the name
140001014  cmp   al, 61
140001016  jb    140001026
14000101C  cmp   al, 7A
14000101E  ja    140001026
140001024  sub   al, 20                    ; only for a..z: make it A..Z
140001026  xor   r9d, eax
140001029  imul  r9d, r9d, 1000193
140001030  rol   r9d, 7
140001034  test  r10d, 1
14000103B  jne   14000104A
140001041  add   r9d, 5F3759DF             ; letters 0, 2, 4, ...
140001048  jmp   140001051
14000104A  xor   r9d, DEADC0DE             ; letters 1, 3, 5, ...
140001051  inc   rcx
140001054  inc   r10d                      ; count the letters
140001057  jmp   140001009
140001059  cmp   r10d, 3
14000105D  jl    14000108D                 ; fewer than three letters: no
140001063  mov   eax, r9d
140001066  xor   eax, 0FFB10C5
14000106B  cmp   eax, edx                  ; first half
14000106D  jne   14000108D
140001073  mov   eax, r9d
140001076  rol   eax, D
140001079  add   eax, r10d
14000107C  not   eax
14000107E  cmp   eax, r8d                  ; second half
140001081  jne   14000108D
`)}

The hash starts at \`4E414E30\`. Per letter: upper-case it if it is \`a\` to \`z\`, xor it in, multiply by \`01000193\`, rotate left 7, then add \`5F3759DF\` on even positions or xor \`DEADC0DE\` on odd ones. First half: hash xor \`0FFB10C5\`. Second half: \`not (rol(hash, D) + length)\`, a rotation by D hex, 13 decimal.
`},{kind:`serial`,title:`Keygen`,intro:"Write it from the listing, and check each serial on the untouched `nano64.exe` in a console.",names:[`offby1`,`mov_eax`,`nfo`],serialFor:e,ignoreCase:!0,hints:["For `kestrel` the serial is `726CE78A-01161046`. You fished the first half in the last step.","Positions count from 0: the first letter gets the `add`, the second the `xor`. Cut to 32 bits after the multiply and after the add.","Digits and `_` are not letters `a` to `z`: they go in unchanged. That is the case a guessed keygen gets wrong."],win:`Accepted by the original, parent and child and all. kestrel: “ship the keygen. keep the fixed exe for us.”`},{kind:`read`,title:`What you can do now`,tldr:`Self-debugging splits a program in two. Whatever one half is missing, the other half has to contain.`,body:`
The moves:

- **Two processes with the same name, and an attach that fails:** look for \`CreateProcess\` with a debug flag and a \`WaitForDebugEvent\` loop. That is a debug blocker.
- **Compares followed by a breakpoint byte**, \`CC\`: nanomites. The decisions are in the debugger process.
- **Debug the parent.** It is an unprotected program doing its job in the open. The function between \`GetThreadContext\` and \`SetThreadContext\` is the engine.
- **Take the table, not the log.** A log of decisions shows one run. The table has every entry, the decoys included.
- **Write the jumps back** and the problem is gone: no parent needed, attach works, the check is ordinary code.

What the real thing adds:

- **Hundreds or thousands of nanomites**, and decoy entries by the thousand, so that fixing by hand is out and a script is the only way.
- **One-byte holes.** Only the \`CC\`, with the bytes behind it being real code or junk, and the jump's length stored in the table too.
- **A table that is not a table.** Entries encrypted with keys that depend on the child's state, or computed, never stored.
- **The parent does more than branches.** It decrypts code pages of the child on demand, patches the child's memory, answers anti-debug probes. And the child checks that its parent is really there and really debugging it.
- **Both halves protected** with everything else from this act.
`}]};export{i as nanomites};