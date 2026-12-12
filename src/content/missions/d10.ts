// Act 3: patch diffing. Targets notes64_v10.exe and notes64_v11.exe (one source, targets/src/notes64.c, built without
// and with the fix). Proof: targets/solutions/test_notes64_diff.py in the lab VM with Ghidra 12.2 through PyGhidra:
// the byte compare, the diff tool below (its whole output is tests/fixtures/notes/diff.txt), and files with titles of
// 31, 32, 33 and 200 bytes given to both versions (tests/fixtures/notes/runs.txt). The other diffing tools named at the
// end were not run here.
import { checkNotesPoc } from '@/lib/checks'
import type { Mission } from '../types'

export const d10: Mission = {
  id: 'd10',
  title: 'What did they fix?',
  target: 'Notes 64 v1.0 and v1.1',
  binary: 'notes64_v10.exe',
  extras: ['notes64_v11.exe', 'welcome.bnote', 'ghidra_diff.py'],
  minutes: 55,
  xp: 650,
  skills: ['patch diffing', 'function fingerprints', 'PyGhidra', 'reading a fix', 'from patch to proof'],
  brief: 'Blinksoft shipped Notes 1.1. The changelog says “stability improvements”. Two files, 48,595 different bytes, and one of those differences is a hole they hoped nobody would notice. You find the one function that really changed, read the fix, and turn it around on every copy of 1.0 still out there.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Stability improvements',
      lines: [
        { who: 'kestrel', text: 'Notes 64 got an update overnight. 1.0 to 1.1. changelog is one line: “stability improvements”. nobody ships a silent update at 2am for stability.' },
        { who: 'patchwork', text: 'i compared the two files. almost fifty thousand bytes are different. they rewrote the whole thing?' },
        { who: 'mov_eax', text: 'they changed five instructions. the rest is the same code that slid a little. a patch is the vendor pointing at their own bug. you just have to see where the finger is.' },
      ],
    },
    {
      kind: 'read',
      title: 'Why the bytes lie',
      tldr: 'One function grew, everything behind it moved, and every instruction that refers to something by distance changed with it.',
      body: `
The plain compare, on our two files:

\`\`\`
74752 bytes each, 48595 bytes differ
\`\`\`

Two thirds of the file. And yet the programs behave the same on every normal document.

x64 code is full of **distances**. \`call\`, \`jmp\` and \`lea rcx, [rip + …]\` do not store where their target is, they store how far away it is. Add a few instructions to one function and it may need more room; the functions behind it start later; and every call or data reference that crosses the gap has a new distance in its bytes. Thousands of instructions that do exactly what they did before now look different.

So the question “which bytes changed” is the wrong one. The right one: **which functions do something different?** To answer it you compare functions with the addresses taken out.
`,
    },
    {
      kind: 'read',
      title: 'Fingerprints',
      tldr: 'Reduce every function to its instructions without addresses, hash that, pair off equal hashes. What is left over is the patch.',
      body: `
\`ghidra_diff.py\`, with the PyGhidra you set up in **Script the tools**:

\`\`\`python
# usage: python ghidra_diff.py OLD.exe NEW.exe      (pip install pyghidra, GHIDRA_INSTALL_DIR set)
# Which functions did a patch change? Ghidra analyses both files, every function is reduced to a fingerprint that
# ignores addresses, equal fingerprints are paired off, and what is left over is shown side by side.
import difflib, hashlib, os, sys
import pyghidra
pyghidra.start()
from ghidra.app.decompiler import DecompInterface
from ghidra.util.task import ConsoleTaskMonitor

def shape(ins):
    """one instruction without its addresses: the mnemonic, and for each operand either its text or just 'ADDR'"""
    parts = [ins.getMnemonicString()]
    for i in range(ins.getNumOperands()):
        parts.append('ADDR' if len(ins.getOperandReferences(i)) else ins.getDefaultOperandRepresentation(i))
    return ' '.join(parts)

def load(path, keep):
    """every function of the file: its fingerprint, its address-free listing, its pseudo-code"""
    ctx = pyghidra.open_program(path); flat = ctx.__enter__(); keep.append(ctx)
    prog = flat.getCurrentProgram(); dec = DecompInterface(); dec.openProgram(prog)
    out = []
    for f in prog.getFunctionManager().getFunctions(True):
        if f.isThunk() or f.isExternal(): continue
        lines = [shape(i) for i in prog.getListing().getInstructions(f.getBody(), True)]
        def c(f=f):
            r = dec.decompileFunction(f, 60, ConsoleTaskMonitor())
            return r.getDecompiledFunction().getC().replace('\\r', '').strip().split('\\n') if r.decompileCompleted() else []
        out.append({'at': f.getEntryPoint().getOffset(), 'lines': lines, 'print': hashlib.sha1('\\n'.join(lines).encode()).hexdigest(), 'c': c})
    return out

keep = []
old, new = load(sys.argv[1], keep), load(sys.argv[2], keep)

# 1. pair off equal fingerprints, in address order (the same fingerprint can occur several times)
waiting = {}
for f in new: waiting.setdefault(f['print'], []).append(f)
same, left_old = 0, []
for f in old:
    if waiting.get(f['print']): waiting[f['print']].pop(0)['paired'] = True; same += 1
    else: left_old.append(f)
left_new = [f for f in new if not f.get('paired')]
moved = sum(1 for a, b in zip(sorted(x['at'] for x in old), sorted(x['at'] for x in new)) if a != b)
print('%d functions in the old file, %d in the new one' % (len(old), len(new)))
print('%d have the same fingerprint in both' % same)
print('%d functions start at another address in the new file' % moved)
print('%d left over in the old file, %d in the new one' % (len(left_old), len(left_new)))

# 2. what is left over: pair by likeness of the listings
for f in left_old:
    best = max(left_new, key=lambda g: difflib.SequenceMatcher(None, f['lines'], g['lines']).ratio(), default=None)
    if best is None: print('\\nonly in the old file: %X' % f['at']); continue
    left_new.remove(best)
    ratio = difflib.SequenceMatcher(None, f['lines'], best['lines']).ratio()
    print('\\n==== changed: %X (old)  ->  %X (new)   %d%% alike, %d -> %d instructions' % (f['at'], best['at'], round(ratio * 100), len(f['lines']), len(best['lines'])))
    print('-- instructions')
    for l in difflib.unified_diff(f['lines'], best['lines'], 'old', 'new', lineterm='', n=2): print(l)
    print('-- pseudo-code')
    name = lambda c, at: [l.replace('FUN_%08x' % at, 'FUN') for l in c]
    for l in difflib.unified_diff(name(f['c'](), f['at']), name(best['c'](), best['at']), 'old', 'new', lineterm='', n=2): print(l)
for g in left_new: print('\\nonly in the new file: %X' % g['at'])
sys.stdout.flush(); os._exit(0)          # both programs are still open in Ghidra: leave without the long goodbye
\`\`\`

The whole trick is \`shape()\`: an operand that Ghidra knows to be a reference (a call target, a jump target, a global) is written as \`ADDR\`. \`CALL 0x140001260\` in one file and \`CALL 0x140001270\` in the other both become \`CALL ADDR\`. Registers, constants and stack offsets stay.

\`\`\`
python ghidra_diff.py notes64_v10.exe notes64_v11.exe
\`\`\`

\`\`\`
40 functions in the old file, 40 in the new one
39 have the same fingerprint in both
36 functions start at another address in the new file
1 left over in the old file, 1 in the new one
\`\`\`

Forty functions. Thirty-six of them moved, which is where the fifty thousand bytes come from. Thirty-nine are the same code. **One** is not.
`,
    },
    {
      kind: 'read',
      title: 'The finger',
      tldr: 'Three new instructions at the top of one function: compare a length with 1F, load 1F, keep the smaller. Somebody forgot a limit.',
      body: `
\`\`\`
==== changed: 140001210 (old)  ->  140001210 (new)   82% alike, 20 -> 19 instructions
\`\`\`

The instructions, old against new (\`-\` only in 1.0, \`+\` only in 1.1):

\`\`\`
--- old
+++ new
@@ -1,10 +1,11 @@
 PUSH RBP
 MOV RBP RSP
+CMP EDX 0x1f
+MOV EAX 0x1f
+CMOVC EAX EDX
 TEST EDX EDX
 JZ ADDR
-MOV EAX EDX
 XOR EDX EDX
 LEA R8 ADDR
-NOP word ptr CS:[RAX + RAX*0x1]
 NOP dword ptr [RAX]
 MOVZX R9D byte ptr [RCX + RDX*0x1]
@@ -13,6 +14,4 @@
 CMP RAX RDX
 JNZ ADDR
-JMP ADDR
-XOR EAX EAX
 LEA RCX ADDR
 MOV ADDR 0x0
\`\`\`

And Ghidra’s pseudo-code for the same pair:

\`\`\`
--- old
+++ new
@@ -5,9 +5,9 @@
   ulonglong uVar2;
   
-  if (param_2 == 0) {
-    uVar1 = 0;
+  uVar1 = 0x1f;
+  if (param_2 < 0x1f) {
+    uVar1 = (ulonglong)param_2;
   }
-  else {
-    uVar1 = (ulonglong)param_2;
+  if (param_2 != 0) {
     uVar2 = 0;
     do {
\`\`\`

The new part is \`CMP EDX, 0x1f\` / \`MOV EAX, 0x1f\` / \`CMOVC EAX, EDX\`: take the second argument, and if it is not below \`1F\` use \`1F\` instead. Then the same copy loop as before runs with that number as its count.

The rest of the diff is the compiler tidying up around it (a different \`NOP\` for alignment, one jump less). Real patches always come with that kind of dust. You learn to look for the line that adds a **compare**.

So 1.1 says: never copy more than 31 bytes. Which means 1.0 copies as many as it is told.
`,
    },
    {
      kind: 'hex',
      title: 'Read the fix',
      intro: 'From the diff. Decimal where it says so.',
      rounds: [
        { ask: 'Address of the one changed function?', answer: '140001210', hint: 'The line that starts with `==== changed`.' },
        { ask: 'The new limit `0x1f` in decimal?', answer: '31', hint: '16 + 15.' },
        { ask: 'A limit of 31 characters plus one terminating zero. How big is the buffer they are protecting? Decimal.', answer: '32', hint: '31 + 1.' },
        { ask: 'How many of the 40 functions have the same fingerprint in both files? Decimal.', answer: '39', hint: 'Second line of the tool’s output.' },
      ],
      win: 'A 32-byte buffer and a length nobody checked. Now find out what lies behind the buffer.',
    },
    {
      kind: 'read',
      title: 'From fix to bug',
      tldr: 'The copy writes to 140015030. The “is this copy licensed” flag lives at 140015050. That is 32 bytes further.',
      body: `
Open **v1.0** in Ghidra at \`140001210\`:

\`\`\`
14000121C  lea r8, [0x140015030]
140001230  movzx r9d, byte ptr [rcx + rdx]
140001235  mov byte ptr [rdx + r8], r9b
14000124D  mov byte ptr [rax + rcx], 0
\`\`\`

It copies \`edx\` bytes from the file to a global at \`140015030\`, then writes a zero behind them. Its one caller is the file parser, in the branch for record type 1, and the count is a byte straight out of the file: anything from 0 to 255.

What sits behind those 32 bytes? Look for code that touches \`140015050\`. There is a function at \`140001330\` that starts with

\`\`\`
14000133A  cmp dword ptr [0x140015050], 0
140001341  je  0x14000137d
\`\`\`

and prints either a text it unscrambles or “[locked page: this copy of Notes is not licensed]”. The only instruction in the program that sets that dword to 1 is at \`140001317\`, behind a SHA-256 comparison of a 16-byte licence seal. No seal, no page. That was the plan.

But a title of 33 bytes writes its last byte exactly onto that flag.
`,
    },
    {
      kind: 'read',
      title: 'The file',
      tldr: 'BN01, then records: one byte type, one byte length, the data. Type 1 is the title, type 4 the locked page.',
      body: `
\`welcome.bnote\` comes with the program. Its first bytes:

\`\`\`
42 4e 30 31 01 10 57 65 6c 63 6f 6d 65 20 74 6f 20 4e 6f 74 65 73 02 25 54 68 61 6e 6b …
\`\`\`

- \`42 4e 30 31\`: the magic, “BN01”
- \`01 10\` and 16 bytes: record type 1 (title), length \`10\`, “Welcome to Notes”
- \`02 25\` …: type 2, a line of text
- the file ends with \`04 00\`: type 4, length 0: “print the locked page”

Both versions print the same for it:

\`\`\`
Blinksoft Notes 64 v1.0
== Welcome to Notes ==
Thank you for trying Blinksoft Notes.
The next page needs a licence.
[locked page: this copy of Notes is not licensed]
(4 records)
\`\`\`

Now the experiment. Same layout, a longer title. With 32 \`A\`s:

\`\`\`
Blinksoft Notes 64 v1.0
== AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA ==
[locked page: this copy of Notes is not licensed]
(2 records)
\`\`\`

Still locked. With 33:

\`\`\`
Blinksoft Notes 64 v1.0
== AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA ==
staff door code: 7731-OFFBY1
(2 records)
\`\`\`

And the same 33-byte file in v1.1:

\`\`\`
Blinksoft Notes 64 v1.1
== AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA ==
[locked page: this copy of Notes is not licensed]
(2 records)
\`\`\`

One byte too many and the page opens. With 200 bytes the damage is easier to see: v1.0 ends its output with “(1111638595 records)”. That number is \`42424243\`: the record counter lives behind the flag and got painted over with \`B\`s too.
`,
    },
    {
      kind: 'quiz',
      title: 'Why not 32',
      question: 'A title of exactly 32 bytes already writes past the buffer. Why does the page stay locked?',
      options: [
        'Because 32 is still inside the limit.',
        'The 32 title bytes fill the buffer exactly; the one byte that goes past is the terminating zero the function adds. It lands on the flag, and writing 0 over a flag that is 0 changes nothing.',
        'Because v1.0 checks for 32.',
      ],
      answer: 1,
      explain: 'That is an off-by-one: the classic bug of forgetting the room for the terminator. Here it happens to be harmless, in other programs a single stray zero has been enough. With 33 bytes, byte 33 lands on the flag and the zero lands one further. And if byte 33 is itself zero the flag stays 0 again: we tried that file too.',
    },
    {
      kind: 'upload',
      title: 'Prove it',
      intro: 'Build a `.bnote` file that makes v1.0 print the locked page, and drop it here. A hex editor or three lines of Python will do. The site runs it through both versions’ logic.',
      accept: '.bnote,.bin',
      check: checkNotesPoc,
      hints: [
        '`BN01`, then a type 1 record longer than 32 bytes, then `04 00`.',
        'The title record: `01`, the length as one byte (`21` for 33), then that many bytes. The 33rd must not be zero.',
        'Python: `open("poc.bnote","wb").write(b"BN01" + bytes([1, 33]) + b"A"*33 + bytes([4, 0]))`',
      ],
      win: 'v1.0: “staff door code: 7731-OFFBY1”. v1.1: locked. Check it on the real files.',
    },
    {
      kind: 'read',
      title: 'The same job at full size',
      tldr: 'Real patches touch dozens of functions in binaries with tens of thousands. The idea stays the same; the matching gets smarter.',
      body: `
Our script pairs functions by one exact fingerprint. That works when the compiler and its settings did not change between the two builds. In the wild they often do, and then every function looks a little different. The tools people use for that job match in several rounds: by name and exported symbol, by the shape of the control-flow graph, by which functions call which, by constants and strings, and they give each pair a similarity score instead of yes or no.

Names to know:

- **BinDiff**: the classic, works on exports from IDA, Ghidra or Binary Ninja
- **Diaphora**: an IDA plugin, strong on pseudo-code diffs
- **Version Tracking**: built into Ghidra, its own tool in the project window (the footprints icon)
- **ghidriff**: a command-line differ on top of Ghidra, makes a report much like ours

Whatever the tool, the reading is the part that stays with you: sort by “changed”, skip the pairs that differ only in dust, and look for the added compare, the added call to a length or bounds function, the changed constant, the new early return. Then ask what the old version does without it.
`,
    },
    {
      kind: 'quiz',
      title: 'Quiet fixes',
      question: 'Blinksoft fixed the hole without telling anyone. Who did that protect?',
      options: [
        'Everyone: no announcement, no attackers.',
        'Nobody who had not updated yet. The patch itself publishes the bug to anyone who diffs it, usually within hours, while users who see “stability improvements” have no reason to hurry.',
        'Only users of v1.1.',
      ],
      answer: 1,
      explain: 'This is why the day security updates come out is followed by a busy night: the fix is the map. Bugs found this way are called 1-days or n-days: known to the vendor, patched, and still open on every machine that has not installed the patch. Diffing is how attackers find them, and how defenders find out what an update really was about.',
    },
    {
      kind: 'chat',
      title: 'Off by one',
      lines: [
        { who: 'patchwork', text: 'a door code behind one missing compare. and our name on it.' },
        { who: 'kestrel', text: 'someone at Blinksoft has a sense of humour. or reads our nfos.' },
        { who: 'mov_eax', text: 'that was the last tool i had to show you. ghidra, scripts, frida, the emulator, the solver, tracing, time travel, diffing. you have the whole bench now. what is left is a target that needs all of it at once.' },
      ],
    },
  ],
}
