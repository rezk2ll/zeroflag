import{L as e,R as t}from"./checks-BbUFMypo.js";var n=`# OFFVM, the crew's virtual CPU (mission "Build a VM"): your build. Three things to write, marked TODO:
#   run()       the interpreter (three instructions are done)
#   CHECK       the serial check, in the VM's assembly
#   seal()      bytecode -> a container with shuffled opcode numbers and encrypted bytes
# assemble(), opcode_map() and unseal() are finished.
#
# The machine: a stack of at most 16 values of 32 bits, 4 registers, three inputs
# (in0 = length of the name, in1 = first half of the serial, in2 = second half).
#   00 halt          pop the result and stop. 1 = accept
#   01 pushi imm32   push a constant (4 bytes, lowest first)
#   02 pushin n      push input n (n % 3)
#   03 ldb           pop i, push letter i of the name (0 past the end)
#   04 add   05 sub   06 xor   07 mul     pop b, pop a, push a op b
#   08 rol n         rotate the top value left by n & 31
#   09 load r        push register r & 3
#   0A store r       pop into register r & 3
#   0B jmp rel16     relative to the byte after the operand, signed, lowest byte first
#   0C jz rel16      pop; jump if it was 0
#   0D jnz rel16     pop; jump if it was not 0
#   0E dup           push the top value again
#   0F eq            pop b, pop a, push 1 if a == b, else 0
import struct

M = 0xFFFFFFFF
OPS = ['halt', 'pushi', 'pushin', 'ldb', 'add', 'sub', 'xor', 'mul', 'rol', 'load', 'store', 'jmp', 'jz', 'jnz', 'dup', 'eq']
OPERAND = {'pushi': 4, 'pushin': 1, 'rol': 1, 'load': 1, 'store': 1, 'jmp': 2, 'jz': 2, 'jnz': 2}
MAX_CODE, MAX_STEPS = 1024, 100000


class VmError(Exception):
    pass


def run(code, name, a, b):
    """returns the value the program halts with. Raises VmError when the program breaks a rule."""
    stk, reg, pc, steps, inp = [], [0, 0, 0, 0], 0, 0, [len(name), a & M, b & M]

    def pop():
        if not stk:
            raise VmError('stack underflow at %X' % at)
        return stk.pop()

    def push(v):
        if len(stk) == 16:
            raise VmError('stack overflow at %X' % at)
        stk.append(v & M)

    def fetch(n):
        nonlocal pc
        if pc + n > len(code):
            raise VmError('ran off the end at %X' % at)
        v = int.from_bytes(code[pc:pc + n], 'little')
        pc += n
        return v

    while True:
        steps += 1
        if steps > MAX_STEPS:
            raise VmError('step limit')
        at = pc
        op = fetch(1)
        if op > 15:
            raise VmError('bad opcode %02X at %X' % (op, at))
        op = OPS[op]
        if op == 'halt':
            return pop()
        if op == 'pushi':
            push(fetch(4))
        elif op == 'add':
            y, x = pop(), pop()
            push(x + y)
        else:
            # TODO: the other thirteen. The table at the top of this file is the whole specification.
            # For the jumps: rel = fetch(2), make it signed, and check 0 <= pc <= len(code) after jumping.
            raise VmError('%s is not built yet (at %X)' % (op, at))


def assemble(text):
    """one instruction per line, 'name:' for a label, ';' starts a comment"""
    lines = [l.split(';')[0].split() for l in text.splitlines()]
    lines = [l for l in lines if l]
    labels, pc = {}, 0
    for l in lines:                                   # pass 1: where does every label land
        if l[0].endswith(':'):
            labels[l[0][:-1]] = pc
        else:
            pc += 1 + OPERAND.get(l[0], 0)
    out = bytearray()
    for l in lines:                                   # pass 2: bytes
        if l[0].endswith(':'):
            continue
        out.append(OPS.index(l[0]))
        n = OPERAND.get(l[0], 0)
        if l[0] in ('jmp', 'jz', 'jnz'):
            out += struct.pack('<h', labels[l[1]] - (len(out) + 2))
        elif n:
            out += (int(l[1], 0) & (256 ** n - 1)).to_bytes(n, 'little')
    return bytes(out)


def opcode_map(seed):
    """perm[byte in the file] = real opcode, a different shuffle for every seed"""
    perm, x = list(range(16)), seed & M
    for i in range(15, 0, -1):
        x = (x * 1103515245 + 12345) & M
        j = (x >> 16) % (i + 1)
        perm[i], perm[j] = perm[j], perm[i]
    return perm


def seal(code, seed):
    """the container: 'OVM1', the seed, the length, then the bytecode with renumbered opcodes, encrypted"""
    # TODO
    # 1. perm = opcode_map(seed). In the file, real opcode L is written as the byte E with perm[E] == L.
    #    Walk the program instruction by instruction and renumber the opcode bytes only, not the operands.
    # 2. Encrypt every byte: key starts as (seed ^ 0xA5) & 0xFF; out = plain ^ key; key = (key + plain + 0x3D) & 0xFF.
    # 3. Return b'OVM1' + seed (4 bytes) + length (2 bytes) + the encrypted bytes.
    # Test: unseal(seal(code, seed)) == code for any seed.
    raise NotImplementedError


def unseal(data):
    """what the host does when a file starts with OVM1. Returns plain bytecode with the real opcode numbers."""
    if len(data) < 10:
        raise VmError('container length is wrong')
    seed, n = struct.unpack_from('<IH', data, 4)
    if len(data) != 10 + n:
        raise VmError('container length is wrong')
    perm, key, body = opcode_map(seed), (seed ^ 0xA5) & 0xFF, bytearray()
    for c in data[10:]:
        p = c ^ key
        body.append(p)
        key = (key + p + 0x3D) & 0xFF
    pc = 0
    while pc < len(body):
        if body[pc] > 15:
            raise VmError('bad opcode %02X at %X' % (body[pc], pc))
        body[pc] = perm[body[pc]]
        pc += 1 + OPERAND.get(OPS[body[pc]], 0)
    return bytes(body)


def load(data):
    if len(data) > MAX_CODE + 10:
        raise VmError('program too long')
    return unseal(data) if data[:4] == b'OVM1' else bytes(data)


# ---- the job: the check kestrel wants inside the VM -------------------------------------------------
def right_serial(name):
    h = 0x1337C0DE
    for c in name.encode('latin-1'):
        v = h ^ c
        h = (((v << 5) | (v >> 27)) + 0x9E3779B9) & M
    return h, ((h ^ 0x0FFB10C5) * 0x01000193) & M


CHECK = '''
    ; TODO: the check, in OFFVM assembly. It must halt with 1 for the right serial and with anything else for a wrong one.
    ;   h = 0x1337C0DE
    ;   for every letter c of the name:  h = rol(h ^ c, 5) + 0x9E3779B9
    ;   right serial:  first half == h,  second half == (h ^ 0x0FFB10C5) * 0x01000193
    pushi 0
    halt
'''

# ---- three test programs for a freshly written interpreter (run with name kestrel, serial 11111111-22222222) ----
PUZZLES = ['''
    pushi 0x1234
    pushi 0x10
    mul
    dup
    rol 8
    xor
    pushi 0xFF
    sub
    halt
''', '''
    pushin 1
    pushin 2
    add
    store 2
    pushi 3
    ldb                     ; letter 3 of the name
    load 2
    xor
    pushin 0
    mul
    dup
    pushi 0
    eq
    add
    halt
''', '''
    pushi 0
    store 0                 ; r0 = sum
    pushin 0
    store 1                 ; r1 = i, counting down from the length
again:
    load 1
    jz out
    load 1
    pushi 1
    sub
    dup
    store 1
    ldb
    load 0
    rol 3
    add
    store 0
    jmp again
out:
    load 0
    halt
''']

if __name__ == '__main__':
    import sys
    for i, text in enumerate(PUZZLES):
        try:
            print('test program %d halts with %08X' % (i + 1, run(assemble(text), b'kestrel', 0x11111111, 0x22222222)))
        except VmError as e:
            print('test program %d: %s' % (i + 1, e))
    code = assemble(CHECK)
    open('check.bin', 'wb').write(code)
    print('check.bin: %d bytes' % len(code))
    try:
        open('check_sealed.bin', 'wb').write(seal(code, int(sys.argv[1], 0) if len(sys.argv) > 1 else 0xC0FFEE))
        print('check_sealed.bin written')
    except NotImplementedError:
        print('seal() is not built yet')
`,r=e=>"```\n"+e.replace(/^\n/,``).replace(/\n*$/,`
`)+"```",i={id:`m06`,title:`Build a VM`,target:`OFFVM host 1.0 (OFFBY1)`,binary:`vmhost64.exe`,minutes:120,xp:800,skills:[`code virtualisation`,`interpreters`,`bytecode`],brief:`Before you break Blinksoft’s virtual CPU, build the crew’s own: write the interpreter, write a serial check in its bytecode, then shuffle the opcodes and encrypt it.`,status:`playable`,steps:[{kind:`chat`,title:`Other side of the table`,lines:[{who:`kestrel`,text:`word is the next Blinksoft build runs its licence check inside a **virtual machine**. their own CPU, their own instruction set. our debugger shows the interpreter, never the check.`},{who:`patchwork`,text:`so we trace the interpreter until it makes sense?`},{who:`mov_eax`,text:`you could stare at one for a week. or you build one in an afternoon and never be scared of them again. every VM protector is the same five parts. once you have written them you recognise them in anybody’s binary.`},{who:`mov_eax`,text:"i wrote the host: `vmhost64.exe`. it runs bytecode files. the spec is one page."},{who:`kestrel`,text:`@handle: three things. your own interpreter for it. a serial check written in its bytecode. then harden it the way a protector would. when that works, Blinksoft’s VM is just somebody else’s homework.`}]},{kind:`read`,title:`The five parts of every VM`,tldr:`Bytecode, a program counter, a dispatcher, handlers, and the VM’s own state. A protector is those five plus a translator.`,body:`
A VM protector takes a piece of the program (the licence check, usually) and removes it. In its place it leaves:

**1. Bytecode.** The removed code, rewritten in an instruction set the vendor made up. Data, as far as your disassembler can tell.

**2. A virtual program counter.** A number that says which bytecode byte is next. The VM's own RIP.

**3. A dispatcher.** The loop: read the byte at the program counter, find the code for it, go there, come back, repeat.

**4. Handlers.** One small native routine per instruction: “add”, “load”, “jump if zero”. This is the only real x86 that runs.

**5. State.** The VM's registers and stack, kept in ordinary memory.

In a debugger you see parts 3 and 4, going round and round. The **logic** of the check is in part 1, and no native instruction ever compares your serial with anything you can recognise.

That is all of it. What separates a toy from a commercial protector is how each part is made ugly:

- instruction numbers shuffled, different in every build
- bytecode encrypted, decrypted a byte at a time
- several handlers for the same instruction
- handlers obfuscated with everything from the last three missions
- no dispatcher loop: every handler jumps straight to the next

You will build the plain version, then add the first two.
`},{kind:`read`,title:`OFFVM, the spec`,tldr:`A stack machine: 16 instructions, a stack of 16 values, 4 registers, 3 inputs.`,body:`
The crew's CPU is a **stack machine**. Instructions take their arguments from a stack and put the result back. \`add\` has no operands: it pops two values and pushes the sum. That keeps the bytecode tiny. VMProtect's machine is built the same way.

State:

- a **stack** of at most 16 values, 32 bits each
- 4 **registers**, \`r0\` to \`r3\`, all 0 at the start
- 3 **inputs**: \`in0\` = length of the name, \`in1\` = first half of the serial, \`in2\` = second half
- the **name**, readable one letter at a time

Sixteen instructions. One byte for the opcode, then the operand if there is one:

${r(`
00  halt           pop the result and stop. 1 means "serial accepted"
01  pushi imm32    push a constant (4 bytes, lowest byte first)
02  pushin n       push input n (n % 3)
03  ldb            pop i, push letter i of the name (0 if i is past the end)
04  add            pop b, pop a, push a + b
05  sub            pop b, pop a, push a - b
06  xor            pop b, pop a, push a ^ b
07  mul            pop b, pop a, push a * b
08  rol n          rotate the top value left by n & 31 bits
09  load r         push register r & 3
0A  store r        pop into register r & 3
0B  jmp rel16      jump: rel is signed, 2 bytes (lowest first), counted from the byte after the operand
0C  jz rel16       pop; jump if the value was 0
0D  jnz rel16      pop; jump if the value was not 0
0E  dup            push the top value a second time
0F  eq             pop b, pop a, push 1 if a == b, otherwise 0
`)}

All arithmetic is cut to 32 bits. Note the order for \`sub\`: the value pushed **first** is the left side.

The machine stops with an error when a program breaks a rule: popping an empty stack, pushing a 17th value, an opcode above \`0F\`, running or jumping past the end, or more than 100000 instructions.

By hand, once. This program:

${r(`
01 05 00 00 00      pushi 5
01 03 00 00 00      pushi 3
05                  sub
00                  halt
`)}

pushes 5, pushes 3, subtracts (5 - 3), halts with 2. The host calls anything but 1 “rejected”.
`},{kind:`checklist`,title:`Set up`,intro:`The host and a Python file. Everything you write in this mission goes into that one file.`,items:["I downloaded `vmhost64.exe` into `C:\\ra`","I saved the starter from the next step as `C:\\ra\\offvm.py` and ran it: three lines that say an instruction is not built yet",'I made a 12-byte file `sub.bin` with the bytes `01 05 00 00 00 01 03 00 00 00 05 00` (hex editor, or `open("sub.bin","wb").write(bytes.fromhex("..."))`)',"I ran `vmhost64.exe kestrel 11111111-22222222 sub.bin` and got `halt 00000002: rejected`"]},{kind:`read`,title:`Part one: the interpreter`,tldr:`A loop that fetches a byte and does what the table says. Thirteen instructions are yours to write.`,body:`
Here is your file. \`run()\` has the dispatcher and three handlers: \`halt\`, \`pushi\`, \`add\`. Write the other thirteen.

In Python the “handlers” are branches of an \`if\`. In a native VM each one is a few machine instructions at its own address, and the dispatcher is a jump through a table. Same thing.

Three places where people get it wrong:

- **Order of the pops.** For \`sub\` and \`eq\` the first pop is the right-hand value.
- **Signed jumps.** \`rel16\` values from \`8000\` up are negative: subtract \`10000\`. A loop needs to jump backwards.
- **Where a jump counts from.** From the program counter **after** the two operand bytes.

When you run the file it executes three test programs with the name \`kestrel\` and the serial \`11111111-22222222\`. The first one, to check against the real host:

${r(`
01 34 12 00 00  01 10 00 00 00  07  0E  08 08  06  01 FF 00 00 00  05  00
`)}

Save those 22 bytes as \`t1.bin\` and run \`vmhost64.exe kestrel 11111111-22222222 t1.bin\`. Your interpreter and the host must print the same value. If they differ, yours is wrong: the host is the specification.

${r(n)}
`},{kind:`hex`,title:`Does your CPU work`,intro:"What your `run()` halts with for the three test programs (name `kestrel`, serial `11111111-22222222`).",rounds:[{ask:`Test program 1?`,answer:`01226241`,hint:"It uses pushi, mul, dup, rol, xor, sub. `1234 * 10 = 12340`; rotated left by 8 that is `1234000`; xored with `12340` it is `1226340`; minus `FF`."},{ask:`Test program 2?`,answer:`666666F1`,hint:"pushin, add, store, ldb, load, xor, mul, eq. Letter 3 of `kestrel` is `t`. If you get a different last digit, check `eq`: it pushes 1 or 0."},{ask:`Test program 3?`,answer:`01EAA853`,hint:`A loop with jz and jmp, counting down from the length. If it never ends, your backward jump is not signed.`}],win:`You have a working virtual CPU: a dispatcher and sixteen handlers. Any OFFVM bytecode in the world runs on your code now.`},{kind:`read`,title:`Part two: the check, in bytecode`,tldr:`Write the serial check in the VM’s assembly. The assembler in your file turns it into bytes.`,body:`
This is the check kestrel wants protected. In C it would be:

${r(`
h = 0x1337C0DE;
for (i = 0; i < length; i++)
    h = rol(h ^ name[i], 5) + 0x9E3779B9;
ok = (first_half == h) && (second_half == (h ^ 0x0FFB10C5) * 0x01000193);
`)}

Compiled to x86, that is a loop anybody reads in a minute. Your job is to be the compiler, with OFFVM as the target.

\`assemble()\` in your file is finished. It takes one instruction per line, \`name:\` for a label, \`;\` for a comment, and it works out the jump distances. Write the program into \`CHECK\`.

How a loop looks on a stack machine. Keep \`h\` in \`r0\` and \`i\` in \`r1\`:

${r(`
    pushi 0
    store 1             ; i = 0
loop:
    load 1
    pushin 0
    eq                  ; i == length ?
    jnz done
    ...                 ; the body: update r0, add 1 to r1
    jmp loop
done:
`)}

And one expression, \`rol(h ^ name[i], 5)\`: push \`h\`, push \`i\`, \`ldb\` turns the \`i\` into the letter, \`xor\`, \`rol 5\`. The stack does the bookkeeping that registers do in x86.

Rules for the result: halt with **1** when both halves are right, with anything else when not. Every path must end in \`halt\` with exactly the result on the stack.

Run your file: it writes \`check.bin\`. Test it on the host. The right serial for \`kestrel\` is \`B726B85B-A2F070BA\`:

${r(`
C:\\ra> vmhost64.exe kestrel B726B85B-A2F070BA check.bin
halt 00000001: accepted
`)}
`},{kind:`upload`,title:`Hand in the bytecode`,intro:"Drop your `check.bin` here. The site runs it in the same VM, with six names: the right serial must be accepted, and four kinds of wrong serial rejected.",accept:`.bin`,check:e,hints:["The checker tells you the name and serial it failed on. Run exactly that on `vmhost64.exe` and on your own `run()`.","“Accepts a wrong first half” usually means you only compare the second half, or you combine the two results wrong. Check the first half, jump to a `bad:` label that halts with 0 if it differs, then let the second comparison be the result.",`A reference solution is 83 bytes. Yours can be longer or shorter: only what it answers counts.`],win:`Thirty runs, all correct. That file contains a licence check and not one x86 instruction.`},{kind:`quiz`,title:`What the debugger sees`,question:"Somebody opens the host in x64dbg while it runs your check.bin and puts a breakpoint on every `cmp` in the interpreter. Which comparison of the serial do they find?",options:["None that looks like one. The `eq` handler compares two values from the VM stack, and it is the same handler for the loop counter and for the serial",`The one in the dispatcher, where the opcode is compared`,"The `memcmp` at the end of the check",`The compare against 0x1337C0DE`],answer:0,explain:"This is why a VM works as protection. The native code is generic: one `eq`, used for everything. Which use matters is decided by the bytecode. To follow the check you have to follow the virtual program counter, which means you first have to understand the VM. You will do exactly that to Blinksoft in the next mission."},{kind:`read`,title:`Part three: seal it`,tldr:`Shuffle the opcode numbers with a seed, encrypt the bytes with a rolling key. Two cheap tricks that make every build look different.`,body:`
Your \`check.bin\` has a weakness: anybody who has seen one OFFVM program knows that \`01\` is \`pushi\`. They write a disassembler once and read every program the crew ever ships.

Protectors answer with two cheap tricks. The host already understands both: a file that starts with the letters \`OVM1\` is a **sealed container**.

${r(`
4F 56 4D 31       "OVM1"
ss ss ss ss       seed, 32 bits, lowest byte first
nn nn             length of the bytecode
...               the bytecode, renumbered and encrypted
`)}

**Trick 1: shuffle the opcode numbers.** The seed makes a permutation of 0 to 15. \`opcode_map(seed)\` in your file returns it as a list \`perm\`, where \`perm[byte in the file]\` is the real opcode. For seed \`C0FFEE\`:

${r(`
perm = [12, 13, 3, 15, 9, 7, 14, 2, 0, 8, 10, 4, 5, 1, 6, 11]
`)}

\`perm[13]\` is 1, so in this build \`pushi\` is written as \`0D\`. Another seed, another numbering. A disassembler written for one build prints garbage for the next.

Only **opcode** bytes are renumbered. Operands stay. So you cannot just map every byte: you have to walk the program instruction by instruction, the way the interpreter does.

**Trick 2: a rolling key.** Every byte is xored with a key, and the key changes with every byte:

${r(`
key = (seed ^ 0xA5) & 0xFF
for each plain byte p:
    write p ^ key
    key = (key + p + 0x3D) & 0xFF
`)}

The key for a byte depends on all plain bytes before it. Nobody can decrypt from the middle, and changing one byte ruins everything after it.

Check your work with seed \`C0FFEE\` on the reference check: the first bytecode byte is \`pushi\`, written as \`0D\`. The first key is \`EE ^ A5 = 4B\`. So the first encrypted byte is \`0D ^ 4B = 46\`, and the file starts \`4F 56 4D 31 EE FF C0 00\`, then the length, then \`46\`. (Your own check may start with a different instruction.)

Write \`seal()\`. Your file has \`unseal()\`, finished: \`unseal(seal(code, seed)) == code\` must hold for any seed. Then run the file with a seed of your choice, \`python offvm.py 0x1234\`, and test \`check_sealed.bin\` on the host like before.
`},{kind:`upload`,title:`Hand in the sealed build`,intro:"Drop your `check_sealed.bin` here: an OVM1 container, any seed. Same thirty runs.",accept:`.bin`,check:t,hints:["“bad opcode” after unsealing means the decryption is right but the renumbering is not: you may have renumbered operand bytes too, or used `perm` in the wrong direction. The file byte E stands for the real opcode `perm[E]`.",`“container length is wrong”: the two length bytes must be the number of bytecode bytes, without the 10 header bytes.`,`The rolling key is updated with the **plain** byte (after renumbering, before the xor), not with the encrypted one.`],win:`Same check, and past the header not one byte of the file looks like the plain one. Pick another seed and you have a third build.`},{kind:`read`,title:`What you built, and what comes next`,tldr:`You wrote all five parts and two hardening layers. The next two missions are the same thing with you on the other side.`,body:`
What you have now:

- an **interpreter**: dispatcher, sixteen handlers, state
- a **compiler by hand**: a check that exists only as bytecode
- a **per-build instruction set** and **encrypted bytecode**

And you know the cost of each from the inside. The shuffle took you ten lines and costs an attacker nothing once he reads the table set-up in the host. The rolling key took five lines and costs him five lines. That is the honest truth about these two tricks: they stop tools, not people.

So how would **you** break your own VM, if you only had the host and a sealed file?

- find the dispatcher: the place every handler comes back to
- log the virtual program counter and the opcode at that place, for one run
- match handlers to meanings, one at a time: this one pops two and pushes the sum
- write a disassembler from that table, and read the check

That list is the next mission, “Break a VM”, on a VM written by Blinksoft instead of by you. The one after it adds the uglier parts: no dispatcher loop, duplicate handlers, noise in the opcodes.

What commercial virtualisers add on top of what you built:

- **A translator.** Nobody writes bytecode by hand. The protector reads x86 machine code and emits bytecode for it, so any function can be virtualised with a mouse click. Its VM therefore has to model the x86 registers and flags, which is why those VMs have a hundred handlers and not sixteen.
- **A new VM per build, or per function.** Not just new opcode numbers: different handlers, different operand encodings, different stack layout.
- **Obfuscated handlers.** Each handler buried in junk, opaque branches and arithmetic that lies.
- **VMs inside VMs.** The interpreter of the first VM is itself bytecode for a second.

None of it changes the five parts. It changes how long it takes to find them.
`}]};export{i as buildvm};