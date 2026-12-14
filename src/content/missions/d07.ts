// Act 3: solvers. Target tumbler64.exe (source targets/src/tumbler64.c): a console program whose key check is a
// six-round mixing network with nothing to read out and no generator inside. Proof: targets/solutions/test_tumbler64.py
// (z3-solver 5.3.3 and angr 10.0.6 in a WSL venv, the program itself on Windows): the Z3 script's keys for six names
// and the angr script's for three were accepted by the real program, the signed-shift key was refused, and the
// angr-from-main run ended as quoted (tests/fixtures/tumbler/runs.txt). The pseudo-code is Ghidra 12.2's.
import { tumblerKey } from '@/lib/checks'
import type { Mission } from '../types'

export const d07: Mission = {
  id: 'd07',
  title: 'Let the solver do it',
  target: 'Tumbler 64',
  binary: 'tumbler64.exe',
  extras: ['tumbler_z3.py', 'tumbler_angr.py', 'tumbler_angr_main.py'],
  minutes: 55,
  xp: 600,
  skills: ['Z3', 'SMT solving', 'angr', 'symbolic execution', 'bit-vectors'],
  brief: 'No serial in memory to steal. No generator to lift. The program takes your key through six rounds of mixing and only checks where it lands. You write the rounds down once, forwards, say “make it land here”, and a machine runs them backwards for you.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Nothing to copy',
      lines: [
        { who: 'patchwork', text: 'Tumbler 64. i did everything we know. breakpoint on the compare: it compares two numbers with two constants. no “right key” anywhere, the program never makes one. emulating gets me yes or no. 64 bits of key, so no brute force either.' },
        { who: 'mov_eax', text: 'that is how a check should be built. the program only knows how to go forwards. to get a key you have to go backwards through the mixing.' },
        { who: 'kestrel', text: 'or hand the equation to something whose whole job is going backwards. today you meet Z3. then angr, which will not even ask you to write the equation.' },
      ],
    },
    {
      kind: 'read',
      title: 'The check',
      tldr: 'Two 32-bit halves, six rounds, two constants at the end. Everything in it is exact arithmetic on bits, and that is precisely what a solver eats.',
      body: `
\`tumbler64.exe NAME XXXXXXXX-XXXXXXXX\`. \`main\` parses the two hex halves, hashes the name (\`FUN_140001000\`: capitals, spaces skipped) and calls this with the hash and the halves. Ghidra:

\`\`\`c
bool FUN_140001050(uint param_1,uint param_2,uint param_3)
{
  uint uVar1;
  byte bVar2;
  byte bVar3;
  longlong lVar4;
  
  bVar3 = 0x1f;
  bVar2 = 1;
  lVar4 = 0;
  do {
    uVar1 = param_3;
    param_3 = (uVar1 >> 7 ^ (uVar1 << 5 | uVar1 >> 0x1b) * -0x61c8864f) +
              ((param_1 >> (bVar3 & 0x1f)) + (param_1 << (bVar2 & 0x1f)) ^
              *(uint *)((longlong)&DAT_14000e000 + lVar4)) ^ param_2;
    bVar3 = bVar3 - 5;
    bVar2 = bVar2 + 5;
    lVar4 = lVar4 + 4;
    param_2 = uVar1;
  } while (lVar4 != 0x18);
  return param_3 == 0xc0def00d && uVar1 == 0xffb1e55;
}
\`\`\`

Read it once slowly:

- \`param_1\` is the name hash, \`param_2\` and \`param_3\` are the halves of your key. Call them h, x, y
- the two shifts of \`param_1\` with counts 1F, 1A, 15… and 1, 6, B… are a rotate left by 1, 6, 11, 16, 21, 26: one round key per round, XORed with a dword from the table at \`14000E000\`
- \`(uVar1 << 5 | uVar1 >> 0x1b)\` is \`rol(y, 5)\`, and \`* -0x61c8864f\` is \`* 0x9E3779B1\` (the same 32 bits, printed signed)
- per round: the new y is \`x ^ f(y)\`, the new x is the old y
- at the end both must hit a constant: \`0FFB1E55\` and \`C0DEF00D\`

A multiply, a rotate, a shift, an add, XORs, six times over. You could try to undo that with pencil and paper. Or you could not.
`,
    },
    {
      kind: 'hex',
      title: 'Read the table',
      intro: 'The round table sits at file offset `D200`: `88 6a 3f 24 d3 08 a3 85 2e 8a 19 13 44 73 70 03 22 38 09 a4 d0 31 9f 29`. Six dwords, little-endian. Hex answers.',
      rounds: [
        { ask: 'The first round key?', answer: '243f6a88', hint: 'Four bytes, read backwards.' },
        { ask: 'The last one?', answer: '299f31d0', hint: 'The last four bytes, backwards.' },
        { ask: 'Round r rotates the name hash left by `r * 5 + 1`. By how much in the last round (r = 5)? Decimal.', answer: '26', hint: '5 * 5 + 1.' },
      ],
      win: 'Those six numbers go into the script as they are. That is all the “reversing” this key check gets.',
    },
    {
      kind: 'read',
      title: 'What a solver is',
      tldr: 'You declare unknowns, state facts about them, and ask “is there a value that makes all facts true?” It answers with the value.',
      body: `
**Z3** is an SMT solver: \`pip install z3-solver\`. You do not tell it how to compute anything. You describe:

- \`x = BitVec('x', 32)\`: an unknown of exactly 32 bits. Arithmetic on it wraps around like a register. This is the type for anything a CPU does
- \`x * 3 + 1\` on that unknown does not compute a number. It builds a **formula**
- \`s.add(formula == 0x1234)\`: a fact that must hold
- \`s.check()\` answers \`sat\` (there is a solution), and \`s.model()\` hands you one. Or \`unsat\`: proven that none exists

So the plan: run the six rounds in Python with x and y as unknowns. What falls out is not two numbers, it is two huge formulas in x and y. Say “formula one equals \`0FFB1E55\`, formula two equals \`C0DEF00D\`” and ask.

The name hash is different. The name is known, so that is ordinary arithmetic: compute it in plain Python and feed the result in as a constant. Keep the unknowns as few as the problem has; solvers get slow fast.
`,
    },
    {
      kind: 'read',
      title: 'The Z3 script',
      tldr: 'The rounds, written forwards exactly as Ghidra shows them. Two facts. One question.',
      body: `
\`tumbler_z3.py\`:

\`\`\`python
# usage: python tumbler_z3.py NAME [--signed-shift]
# Finds the key Tumbler 64 accepts for NAME with the Z3 solver (pip install z3-solver).
# check_key() is written down once, forwards, the way Ghidra shows it. Nobody inverts anything.
import sys
from z3 import BitVec, BitVecVal, RotateLeft, LShR, Solver, sat

ROUND_KEYS = [0x243F6A88, 0x85A308D3, 0x13198A2E, 0x03707344, 0xA4093822, 0x299F31D0]   # the 6 dwords at 14000E000

def name_hash(name):                       # FUN_140001000: plain arithmetic on a known input, so plain Python
    h = 0x811C9DC5
    for c in name.upper().encode():
        if c != 0x20: h = ((h ^ c) * 0x01000193) & 0xFFFFFFFF
    return h

def rounds(h, x, y, shift):                # FUN_140001050, with x and y as unknowns
    for r in range(6):
        k = ROUND_KEYS[r] ^ RotateLeft(h, r * 5 + 1)
        f = ((RotateLeft(y, 5) * 0x9E3779B1) ^ shift(y, 7)) + k
        x, y = y, x ^ f
    return x, y

name = sys.argv[1]
# the trap: on a Z3 bit-vector  >>  is the SIGNED shift. The program does shr, the unsigned one: LShR
shift = (lambda v, n: v >> n) if '--signed-shift' in sys.argv else LShR
x, y = BitVec('x', 32), BitVec('y', 32)    # the two halves of the key: 32 unknown bits each
end_x, end_y = rounds(BitVecVal(name_hash(name), 32), x, y, shift)

s = Solver()
s.add(end_x == 0x0FFB1E55, end_y == 0xC0DEF00D)          # the only thing the program checks
if s.check() != sat: sys.exit('no key exists')
m = s.model()
print('%08X-%08X' % (m[x].as_long(), m[y].as_long()))
s.add((x != m[x]) | (y != m[y]))                         # forbid that answer and ask again
print('another key exists' if s.check() == sat else 'and it is the only one')
\`\`\`

\`\`\`
> python tumbler_z3.py kestrel
41211F83-808234E3
and it is the only one
\`\`\`

Half a second on our machine, and the real program says “Key accepted. Licensed to kestrel.” Same for the five other names we tried.

The last two lines of the script are a habit worth keeping: add “and not the answer you just gave” and ask again. \`unsat\` means the key is proven unique. If it came back \`sat\` you would know the check accepts several keys, which matters when a second check waits further down.
`,
    },
    {
      kind: 'read',
      title: 'The trap in one character',
      tldr: 'On a Z3 bit-vector, >> is the signed shift. The program uses the unsigned one. The solver happily solves the wrong problem.',
      body: `
The script has a switch that writes \`y >> 7\` where it should say \`LShR(y, 7)\`:

\`\`\`
> python tumbler_z3.py kestrel --signed-shift
21249D6B-0F17EE8F
and it is the only one
\`\`\`

A confident answer, unique even, and the program says “Invalid key.” In Python on integers \`>>\` does what you mean. On Z3 bit-vectors \`>>\` copies the top bit down (\`sar\`), and \`shr\` is spelled \`LShR\`. Whenever y has its top bit set, the two disagree.

The same family, all on bit-vectors:

- \`<\`, \`>\`, \`/\`, \`%\` are **signed**. Unsigned: \`ULT\`, \`UGT\`, \`UDiv\`, \`URem\`
- a byte that gets widened: \`ZeroExt\` for \`movzx\`, \`SignExt\` for \`movsx\`
- widths must match; mixing a 32-bit and a 64-bit value is an error, which is the friendly case

A solver never tells you your model is wrong. It solves what you wrote. So the rule from the emulator applies double: the answer goes into the real program before you believe it.
`,
    },
    {
      kind: 'quiz',
      title: 'Which shift',
      question: 'The disassembly of the check has `shr r8d, 7`. Ghidra prints `uVar1 >> 7` with `uVar1` declared `uint`. How do you write it for Z3?',
      options: [
        '`y >> 7`, same as in the pseudo-code.',
        '`LShR(y, 7)`. In C the type of the variable decides which shift `>>` means; a Z3 bit-vector has no signedness, so the operator decides, and plain `>>` is the arithmetic one.',
        '`y / 128`.',
      ],
      answer: 1,
      explain: 'C hides the choice in the type: `uint >> 7` is `shr`, `int >> 7` is `sar`. When you port pseudo-code to Z3 you have to carry that information over by hand, for every shift, compare, division and widening. Check the instruction when in doubt: `shr`/`sar`, `ja`/`jg`, `movzx`/`movsx`, `div`/`idiv`. And `y / 128` is the signed division: wrong the same way.',
    },
    {
      kind: 'read',
      title: 'angr: skip the writing',
      tldr: 'angr executes the function straight from the file with symbols in the registers and builds the formula itself. You name the unknowns and the place you want to arrive.',
      body: `
Porting six rounds by hand was fine. Porting six hundred lines of virtualised junk is not. **angr** (\`pip install angr\`) does **symbolic execution**: it runs the machine code, but a register can hold a formula instead of a number. Every instruction extends the formulas. At a branch that depends on an unknown it follows both sides, each with its own condition attached. At the end you pick a state and ask its solver (Z3, underneath) for inputs that lead there.

\`tumbler_angr.py\`:

\`\`\`python
# usage: python tumbler_angr.py tumbler64.exe NAME
# The same key with angr (pip install angr): nobody writes the rounds down at all.
# angr runs check_key() from the file with symbols in place of the key and collects the formula itself.
import sys, logging
import angr
try: import claripy                    # angr 9: its own package
except ImportError: from angr import claripy   # angr 10 carries it inside (this ran on 10.0.6)
logging.getLogger('angr').setLevel(logging.ERROR); logging.getLogger('cle').setLevel(logging.ERROR)

NAME_HASH, CHECK_KEY, CHECK_KEY_RET = 0x140001000, 0x140001050, 0x1400010E2      # found in Ghidra

exe, name = sys.argv[1], sys.argv[2]
proj = angr.Project(exe, auto_load_libs=False)

# name_hash() has no unknowns: let angr simply run it, concretely
h = proj.factory.callable(NAME_HASH)(name.encode() + b'\\0')
h = h.concrete_value & 0xFFFFFFFF

# check_key(h, x, y): Windows passes the first three arguments in rcx, rdx, r8
x, y = claripy.BVS('x', 32), claripy.BVS('y', 32)
state = proj.factory.call_state(CHECK_KEY, h, x, y)
sim = proj.factory.simulation_manager(state)
sim.explore(find=CHECK_KEY_RET)
print('paths that reached the ret:', len(sim.found))
end = sim.found[0]
end.solver.add(end.regs.eax == 1)                         # "the function said yes"
print('%08X-%08X' % (end.solver.eval(x), end.solver.eval(y)))
\`\`\`

\`\`\`
> python tumbler_angr.py tumbler64.exe kestrel
paths that reached the ret: 1
41211F83-808234E3
\`\`\`

The same key, under two seconds, and this time nobody typed a rotate. No round keys copied, no shift to get wrong: angr read \`shr\` from the bytes.

One path reached the \`ret\`, because the loop always runs six times and the final compare is a \`sete\`, not a jump. That is why this function is a perfect meal. The constraint “\`eax\` is 1” is added afterwards, on the one state that arrived.
`,
    },
    {
      kind: 'read',
      title: 'The lazy way, again',
      tldr: 'Point angr at main with 17 unknown characters and it dies in zero seconds: 19 paths, all dead ends. Aim at the function, not the program.',
      body: `
Every angr tutorial starts at the program entry with symbolic input and searches for the good message. \`tumbler_angr_main.py\` does that from \`main\`:

\`\`\`
> python tumbler_angr_main.py tumbler64.exe kestrel 60
   0 s: 4 paths alive, 3 given up
   0 s: 0 paths alive, 19 given up
no key after 0 s
\`\`\`

Two things happened, and both are the daily bread of symbolic execution.

**Forking.** \`main\` calls \`strlen\` on the key. Every character might be the terminating zero, so each turn of the loop splits the state in two: 17 unknown characters, a path for every possible length. Harmless here. With a loop inside a loop it doubles until memory runs out. That is **path explosion**.

**Missing models.** angr does not execute Windows DLLs. Library calls are replaced by models written in Python (SimProcedures). For this program’s \`strtoul\` import it only had a placeholder: returns “anything”, touches nothing. But \`main\` checks the end pointer \`strtoul\` is supposed to write. Never written, check fails, every path ends in “A key looks like…”. No error message. Just no key.

You could write a proper model for \`strtoul\` and hook it in. Usually the better move is the one from the last two missions: do not make the tool digest the boring part. Parsing is trivial for you and poison for a solver. Start **after** it, at the function that holds the mathematics, with the unknowns exactly where the mathematics wants them.
`,
    },
    {
      kind: 'quiz',
      title: 'What stops a solver',
      question: 'Which check would Z3 and angr NOT get you through?',
      options: [
        'Ten rounds instead of six.',
        '`sha256(key) == constant`. A real cryptographic hash is designed so that going backwards is no easier than trying inputs, and a solver has no magic against that.',
        'A check split over five functions.',
      ],
      answer: 1,
      explain: 'A solver is a very clever search, and good cryptography is built to leave nothing to be clever about. Home-made mixing, linear maths, CRCs, table lookups, long chains of ifs: solved in seconds. Proper hashes and ciphers used correctly: no. That is “Why keygens died” seen from the other side. So the first thing you do with a check is decide which kind it is. Tumbler’s rounds were the home-made kind, and they were even built in a shape (two halves, swap, XOR) that can be run backwards by hand with no solver at all.',
    },
    {
      kind: 'serial',
      title: 'Keys on demand',
      intro: 'Run either script for each name and paste the key. `python tumbler_z3.py NAME` needs no file; the angr one wants `tumbler64.exe` next to it.',
      names: ['patchwork', 'Lena', '@handle'],
      serialFor: (n: string) => tumblerKey(n),
      ignoreCase: true,
      hints: [
        '`pip install z3-solver`, then `python tumbler_z3.py patchwork`.',
        '`kestrel` gives `41211F83-808234E3`. If yours differs, compare your rounds with the pseudo-code line by line.',
        'The name is hashed in capitals with spaces skipped, so `Lena` and `LENA` share a key.',
      ],
      win: 'Then the real judge: `tumbler64.exe NAME KEY` says “Key accepted.”',
    },
    {
      kind: 'chat',
      title: 'Forwards only',
      lines: [
        { who: 'patchwork', text: 'so i describe the lock and the machine cuts the key. feels like cheating.' },
        { who: 'mov_eax', text: 'it is leverage. the work moved from “invert the maths” to “state the maths without a single mistake”. one wrong shift and it cuts a key for a lock that does not exist.' },
        { who: 'kestrel', text: 'and it only works once you know WHICH function is the lock. in a big target that is the hard part. next: following your input through a program until it shows you.' },
      ],
    },
  ],
}
