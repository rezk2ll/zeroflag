import{at as e}from"./checks-BbUFMypo.js";var t=`// vmlock64: log every virtual instruction.
// Run while stopped at 14000139D, where RSI points to the VM context and its 16 handler pointers.
$i = 0
again:
bp [rsi+$i*8]
SetBreakpointCondition [rsi+$i*8], 0
SetBreakpointLog [rsi+$i*8], "pc={x:dword:[rcx+D4]-1} handler={p:cip} depth={d:dword:[rcx+D0]}"
inc $i
cmp $i, 10
jb again
`,n=`# Starter for the mission "Break a better VM". It finds the encrypted bytecode in vmlock64.exe,
# prints it, and decrypts the very first byte. Your job: the rolling key, the opcode table, the listing.
#   python vmlock64_starter.py vmlock64.exe
import struct, sys

BYTECODE_VA, BYTECODE_SIZE = 0x14000F0B0, 113


def read_va(path, va, size):
    """the bytes of the file that are loaded at virtual address va"""
    f = open(path, 'rb').read()
    pe = struct.unpack_from('<I', f, 0x3C)[0]
    base = struct.unpack_from('<Q', f, pe + 24 + 24)[0]
    nsec = struct.unpack_from('<H', f, pe + 6)[0]
    sec = pe + 24 + struct.unpack_from('<H', f, pe + 20)[0]
    for i in range(nsec):
        vsize, vaddr, rsize, raw = struct.unpack_from('<IIII', f, sec + 40 * i + 8)
        if vaddr <= va - base < vaddr + rsize:
            return f[raw + va - base - vaddr:][:size]
    raise ValueError('address not in the file')


# opcode (low 4 bits of the decrypted byte) -> (name, operand format). Formats: '' | 'imm8' | 'imm32' | 'rel16'
OPS = {
    0x4: ('PUSHI', 'imm32'),
    # TODO: the other fifteen, from the table in the VM context
}


def decode(code, pc):
    """decrypt the instruction that starts at offset pc -> (name, plain bytes)"""
    key = (pc * 0x6B + 0xC5) & 0xFF      # every instruction starts with a key made from its offset
    plain = bytearray()

    def fetch():
        nonlocal key
        b = code[pc + len(plain)] ^ key
        # TODO: roll the key on, the way the end of every handler does
        plain.append(b)
        return b

    name, fmt = OPS.get(fetch() & 15, ('?', ''))
    # TODO: fetch the operand bytes that fmt asks for
    return name, bytes(plain)


code = read_va(sys.argv[1], BYTECODE_VA, BYTECODE_SIZE)
print(code.hex(' ').upper())
name, plain = decode(code, 0)
print('0000  %s  %s' % (plain.hex(' ').upper(), name))
# TODO: loop over the whole program
`,r=`# Starter for the lifter of the mission "Break a better VM".
# The idea: run the stack machine, but with pieces of text on the stack where the numbers would be.
# What comes out of a STORE or a jump is then a whole expression.
#   python vmlock64_lift_starter.py

# the first eight instructions of the program, as (offset, name, operand): replace this with your disassembler
PROGRAM = [
    (0x00, 'PUSHI', 0xC0FFEE11), (0x05, 'STORE', 0), (0x07, 'PUSHI', 0), (0x0C, 'STORE', 1),
    (0x0E, 'LOAD', 1), (0x10, 'PUSHIN', 0), (0x12, 'SUB', None), (0x13, 'JZ', 0x36),
]

stack = []
for pc, name, arg in PROGRAM:
    if name == 'PUSHI':
        stack.append('0x%X' % arg if arg > 9 else str(arg))
    elif name == 'PUSHIN':
        stack.append(('len', 's0', 's1')[arg])
    elif name == 'LOAD':
        stack.append('r%d' % arg)
    elif name == 'SUB':
        b, a = stack.pop(), stack.pop()
        stack.append('(%s - %s)' % (a, b))
    elif name == 'STORE':
        print('%04X  r%d = %s' % (pc, arg, stack.pop()))
    elif name == 'JZ':
        print('%04X  if %s == 0: goto %04X' % (pc, stack.pop(), arg))
    else:
        raise SystemExit('%04X  %s: not lifted yet' % (pc, name))   # TODO: the other eight
`,i=e=>"```\n"+e.replace(/^\n/,``).replace(/\n*$/,`
`)+"```",a=[[0,`140001A50`,`XOR`],[1,`1400014E0`,`JMP`],[2,`140001920`,`STORE`],[3,`1400013B0`,`MUL`],[4,`140001770`,`PUSHI`],[5,`140001C40`,`JZ`],[6,`140001650`,`ADD`],[7,`140001AE0`,`LDB`],[8,`140001590`,`HALT`],[9,`1400019C0`,`XOR`],[10,`140001440`,`LOAD`],[11,`140001890`,`SUB`],[12,`140001D10`,`PUSHIN`],[13,`1400016E0`,`ADD`],[14,`140001B70`,`JNZ`],[15,`1400015C0`,`ROL`]],o={id:`m08`,title:`Break a better VM`,target:`BlinkVault 3.0 (Blinksoft)`,binary:`vmlock64.exe`,minutes:120,xp:1300,skills:[`threaded dispatch`,`rolling keys`,`lifting`],brief:`No dispatcher loop, encrypted bytecode, opcodes that never look the same twice. Trace it, decrypt it, lift it to formulas.`,status:`playable`,steps:[{kind:`chat`,title:`They read our NFO`,lines:[{who:`kestrel`,text:`**BlinkVault 3.0** is out. two weeks after our keygen. somebody at Blinksoft reads NFOs.`},{who:`patchwork`,text:"i tried the old way. there is no loop with a `call [table]` in it. there is no table in the file either. and the bytecode is garbage: the first bytes are `91 47 4A 30 CB` and none of it decodes."},{who:`mov_eax`,text:`three changes. the handlers chain into each other, so there is no dispatcher. the bytecode is encrypted with a key that changes with every byte. and the opcodes carry noise bits.`},{who:`mov_eax`,text:`none of it changes the plan. context, handlers, bytecode, disassembler. each step just costs more. and at the end we add one: we stop reading the listing ourselves and let a tool turn it into formulas.`},{who:`kestrel`,text:`same deliverable. keys for the crew.`}]},{kind:`read`,title:`What changed`,tldr:`Three defences: threaded dispatch, a rolling key, and more than one handler for the same job. Plus a stack where the registers were.`,body:`
The first VM had four weak points, and you used every one of them. This one closes all four.

- **You found one loop and put one breakpoint on it.** Now there is no loop. Each handler ends by fetching the next opcode itself and jumping straight to the next handler. This is called **threaded dispatch**.
- **You read the table of handlers out of the file.** Now the table is built at run time, inside the context. The file only holds the code that builds it.
- **You read the bytecode as it lay in the file.** Now every byte is stored encrypted, and the key **rolls**: it changes with each byte that is decrypted, and it starts again from a new value at each instruction.
- **One opcode meant one byte value.** Now only the low 4 bits of an opcode byte count. The high 4 are random. And two of the instructions have **two handlers each**, so the same operation shows up under different numbers.

The machine itself is different too. It is a **stack machine**: its instructions take their inputs from a stack and put their result back, the way a pocket calculator with an Enter key works. \`a + b\` becomes "push a, push b, ADD". Stack code is long and flat, and that is why this mission ends with a lifter.

What did not change: the context is still one block of memory, the handlers are still small pieces of plain x64, and the program still has to decrypt its own bytecode in front of you to run it.
`},{kind:`checklist`,title:`Set up`,intro:`
Same routine as last time, on your own box. Set the command line at the very first stop after loading, and again after every restart.
`,items:[`I downloaded **vmlock64.exe** (link at the top of this page) into my work folder`,"I ran it once in a terminal: `vmlock64.exe kestrel 11111111-22222222` prints `Invalid licence.`",'I opened it in x64dbg and, at the first stop, typed in the command bar: `setcommandline "vmlock64.exe kestrel 11111111-22222222"`. (No system breakpoint in my x64dbg? Then I started it with `init "C:\\ra\\vmlock64.exe", "kestrel 11111111-22222222"` instead)']},{kind:`read`,title:`A function with no loop`,tldr:`1400012A0 builds a 16-entry table inside the context, calls one handler at 14000139D, and returns.`,body:"\nWalk in from `Invalid licence.` like before. The reference is at `140001127`, the call to the check is at `14000111E`, the check is `140001180`. It has the same plain rules (name 3 to 32 characters, serial 17 characters, format `%8X-%8X%c`) and then calls `1400012A0` at `14000127B` with a zeroed block in RCX.\n\nNow read `1400012A0`. It is short, and it has no loop:\n"+i(`
1400012AE  lea  rax, [1400013B0]       ; sixteen pairs like this one:
1400012B5  mov  [rcx+18], rax          ;   an address, stored at +00 .. +78 of the context
   ...
140001352  lea  rax, [140001D10]
140001359  mov  [rcx+60], rax
14000135D  mov  dword [rcx+D0], 0
140001367  mov  dword [rcx+D8], 0C5
140001371  mov  rax, [rcx+E0]
140001378  mov  dword [rcx+D4], 1
140001382  movzx eax, byte [rax]       ; the first byte of the bytecode
140001385  xor  rax, 0C5               ;   xor C5
   ...
140001397  and  eax, 0F
14000139A  mov  rcx, rsi
14000139D  call [rsi+rax*8]            ; ONE call into a handler
1400013A0  mov  eax, [rsi+DC]          ; and when it comes back, the answer is ready
`)+`
Sixteen addresses are written into the context, in no visible order. That is the handler table, built at run time. One byte of bytecode is read and xored with C5, its low 4 bits pick an entry, and the function calls it once. When that single call returns, the whole virtual program has run.

So where does the rest happen? Inside the handlers.
`},{kind:`read`,title:`Threaded dispatch`,tldr:`Every handler ends with the same block: new key from pc, decrypt one byte, jump to the next handler.`,body:"\nStep into the call at `14000139D`. You land in a handler. Scroll to its end. Then look at the end of any other handler: apart from the registers used, it is the same block. Here it is from the handler at `1400013B0`:\n"+i(`
1400013E9  mov   eax, [rcx+D4]         ; pc
1400013EF  imul  edx, eax, 6B
1400013F2  add   edx, 0C5
1400013F8  movzx edx, dl               ; key = (pc * 6B + C5), one byte
1400013FB  mov   [rcx+D8], edx
140001401  mov   r8, [rcx+E0]          ; the bytecode
140001408  lea   r9d, [rax+1]
14000140C  mov   [rcx+D4], r9d         ; pc = pc + 1
140001413  movzx eax, byte [r8+rax]    ; the stored byte
140001418  xor   al, dl                ; plain = stored xor key
14000141A  add   dl, al
14000141C  add   dl, 3D                ; key = key + plain + 3D
14000141F  movzx edx, dl
140001422  mov   [rcx+D8], edx
140001428  and   al, 0F                ; opcode = the low 4 bits
14000142A  movzx eax, al
14000142D  pop   rbp
14000142E  jmp   [rcx+rax*8]           ; straight into the next handler
`)+"\nThe last line is what kills your old breakpoint. A handler does not return to a loop. It **jumps** into the next handler, which jumps into the next, until one of them, the one that ends the program, finally does a `ret`. That `ret` goes all the way back to `1400013A0`.\n\nEverything you need about the encryption is in this block too:\n\n- at the start of each instruction: `key = (pc * 6B + C5) & FF`, where pc is the offset of that instruction\n- for each byte: `plain = stored ^ key`, then `key = (key + plain + 3D) & FF`\n- of an opcode byte, only the low 4 bits are used\n\nIn handlers that have operand bytes the compiler has merged some of this arithmetic, so the constants you see can differ (`add …, 130` where you expect `C5`). The meaning is the same.\n\nAnd the context, from what the code touches:\n"+i(`
+00 .. +78   sixteen handler pointers, one per opcode
+80 .. +BC   the stack: sixteen 32-bit slots
+C0 .. +CC   four scratch registers, r0 .. r3
+D0          depth: how many values are on the stack
+D4          pc
+D8          key
+DC          result
+E0          pointer to the bytecode
+E8          pointer to the name
+F0          inputs: length of the name, first serial half, second serial half
`)},{kind:`quiz`,title:`Where is the breakpoint now?`,question:"Last time one logging breakpoint on the dispatch line showed every virtual instruction. Here fifteen handlers each end with their own `jmp [rcx+rax*8]`. What is the cheapest place to log from?",options:["The call at `14000139D`: it runs once per instruction",`The start of each of the sixteen handlers: every virtual instruction enters exactly one of them`,"The `ret` of the last handler",`Nowhere: threaded code cannot be traced`],answer:1,explain:`The call at 14000139D runs once in the whole program. But every virtual instruction, however it is reached, begins at the first byte of a handler, and there are only sixteen of those. Their addresses stand in the context. Sixteen breakpoints are too many to type and easy to script.`},{kind:`hex`,title:`Read the table`,intro:"Run to `14000139D` and stop there. RSI points to the context. Answer from what you see.",win:`The table that is not in the file is now on your screen. Copy all sixteen entries somewhere: you need them in a minute.`,rounds:[{ask:`Which opcode is in RAX? (the first instruction of the virtual program)`,answer:`4`,hint:"The first stored byte is `91`. `91 xor C5 = 54`, and the low 4 bits of 54 are 4."},{ask:"Which handler does opcode 0 have? (the pointer at `[rsi]`)",answer:`140001A50`,hint:'Follow RSI in the dump: the first 8 bytes. Or type `log "{p:[rsi]}"` in the command bar.'},{ask:"And opcode 4, the one about to run? (the pointer at `[rsi+20]`)",answer:`140001770`,hint:'Entry number 4 is at offset 4 × 8 = 20h. `log "{p:[rsi+20]}"`.'},{ask:"Where is the encrypted bytecode? (the pointer at `[rsi+E0]`)",answer:`14000F0B0`,hint:'`log "{p:[rsi+E0]}"`.'}]},{kind:`read`,title:`Trace sixteen handlers with one script`,tldr:`A ten-line x64dbg script walks the table and puts a logging breakpoint on every handler.`,body:`
x64dbg has a small script language: the same commands you type, plus variables, compares and jumps. This script reads the sixteen pointers from the context and gives each handler a breakpoint that logs and does not stop.
`+i(t)+`
Numbers in x64dbg scripts are hex, so \`cmp $i, 10\` compares with sixteen. At the start of a handler RCX is the context, and pc has just moved past the opcode byte, which is why the log subtracts 1.

Save it as a text file in your work folder, for example \`C:\\ra\\vmlock_log.txt\`. Then:

- restart, set the command line, and run until you stop at \`14000139D\`
- type in the command bar: \`scriptexec "C:\\ra\\vmlock_log.txt"\`
- press \`F9\` and open the Log tab

Every line is one virtual instruction:
`+i(`
pc=0 handler=0000000140001770 depth=0
pc=5 handler=0000000140001920 depth=1
pc=7 handler=0000000140001770 depth=0
pc=C handler=0000000140001920 depth=1
pc=E handler=0000000140001440 depth=0
pc=10 handler=0000000140001D10 depth=1
…
`)+"\n`depth` is the number of values on the stack before the instruction runs. Watch it: a handler that raises it by one is a push, one that lowers it by one takes two values and gives back one.\n\nFor `kestrel` with `11111111-22222222` the log has **154** lines. For `abc` with the same serial it has **78**. The correct serial for `kestrel` gives **165**.\n"},{kind:`table`,title:`Name the handlers`,label:`opcode`,intro:"\nSixteen entries again, but only fourteen different jobs: two instructions have two handlers each. Read each handler up to the point where the shared end block starts (`mov eax, [rcx+D4]` / `imul …, 6B`). The stack is at `[rcx+…*4+80]`, the scratch registers at `[rcx+…*4+C0]`.\n\nThe instruction set, in our names:\n\n- `PUSHI n`: push a 32-bit number (4 operand bytes)\n- `PUSHIN n`: push input n (1 operand byte): 0 = length of the name, 1 and 2 = the serial halves\n- `LOAD n` · `STORE n`: push scratch register n · pop into scratch register n (1 operand byte)\n- `LDB`: pop an index, push that character of the name\n- `ADD` · `SUB` · `XOR` · `MUL`: pop two values, push one\n- `ROL n`: rotate the top value left (1 operand byte)\n- `JMP` · `JZ` · `JNZ`: a signed 16-bit distance (2 operand bytes). JZ and JNZ pop a value and test it\n- `HALT`: pop the answer and return\n",rows:a.map(([e,t,n])=>({label:`${e.toString(16).toUpperCase()} · ${t}`,answer:n})),options:[...new Set(a.map(e=>e[2]))].sort(),hints:["HALT is the only handler with no `jmp` at its end: it stores to `[rcx+DC]` and does a `ret`. ROL has a `rol dword` in it, MUL an `imul` between two stack slots, SUB a `sub` between two stack slots.","The trace helps: a handler that always raises `depth` by one is a push (PUSHI, PUSHIN, LOAD). PUSHI is the long one: it decrypts four operand bytes and shifts them together with `shl …, 8`, `10`, `18`. LOAD reads from `[rcx+…*4+C0]`, PUSHIN from `[rcx+…*4+F0]`, and LDB goes through the name pointer at `[rcx+E8]`.","The jumps decrypt two operand bytes. Two of them compare a stack slot with 0 first: in JNZ the `je` skips the jump, in JZ a `jne` skips it. The one that never looks at the stack is JMP.","The doubles. Opcodes 0 and 9 are the same code twice: `xor` between two stack slots. Opcode 6 is a plain `add`. Opcode D computes `x xor y`, then `x and y`, then `lea …, [first + second*2]`. Work out what that gives for a few small numbers."],win:`Fourteen instructions under sixteen numbers. A disassembler that treats the doubles as different instructions still works. One that knows they are the same gives a cleaner listing.`},{kind:`quiz`,title:`The disguised one`,question:"The handler for opcode D computes `(x ^ y) + 2 * (x & y)`. What is that?",options:["`x - y`","`x | y`","`x + y`","`x * y`"],answer:2,explain:"It is addition, written out the way a circuit does it. `x ^ y` adds every bit position without carrying. `x & y` marks the positions where a carry appears, and a carry counts double, one position higher. That is the MBA identity from **Arithmetic that lies**, used here to make two handlers for one job look different."},{kind:`read`,title:`Decrypt one instruction by hand`,tldr:`Start key from the offset, xor a byte, roll the key, repeat. Five bytes give PUSHI C0FFEE11.`,body:`
Before you automate the decryption, do it once on paper. The program starts with the stored bytes \`91 47 4A 30 CB\`, at offset 0.

Start key: \`(0 * 6B + C5) & FF = C5\`.
`+i(`
stored  key   plain = stored ^ key    next key = (key + plain + 3D) & FF
  91    C5        54                    C5 + 54 + 3D = 156  ->  56
  47    56        11                    56 + 11 + 3D =  A4
  4A    A4        EE                    A4 + EE + 3D = 1CF  ->  CF
  30    CF        FF                    CF + FF + 3D = 20B  ->  0B
  CB    0B        C0
`)+"\nThe first plain byte is `54`. Its low 4 bits are 4: `PUSHI`. The high 4 bits, the 5, are noise. Then four operand bytes, lowest first: `11 EE FF C0`, the number `C0FFEE11`.\n\nWhy the key matters so much: one wrong plain byte makes the next key wrong, and from there everything is noise until the next instruction starts. That is also why the key is made fresh from pc at every instruction. A jump can land on any instruction, and the VM must be able to decrypt from there without knowing what ran before.\n"},{kind:`hex`,title:`Now you`,intro:"The second instruction starts at offset 5. Its stored bytes are `1E DB`. All answers in hex.",win:`STORE 0. You can decrypt this VM by hand, so you can make a program do it.`,rounds:[{ask:`What is the start key for offset 5?`,answer:`DC`,hint:"`5 * 6B = 217`, plus `C5` is `2DC`. Keep the low byte."},{ask:"What is the first plain byte? (`1E` xor the key)",answer:`C2`,hint:"`1E xor DC`."},{ask:`Which opcode is that?`,answer:`2`,hint:"The low 4 bits of `C2`."},{ask:"Roll the key and decrypt the operand byte `DB`. What comes out?",answer:`0`,hint:"Next key = `DC + C2 + 3D = 1DB`, low byte `DB`. And `DB xor DB` is 0: scratch register 0."}]},{kind:`read`,title:`Write the decrypting disassembler`,tldr:`113 bytes at 14000F0B0. Per instruction: fresh key, decrypt the opcode, decrypt its operands, print.`,body:`
The bytecode is 113 bytes at \`14000F0B0\`. The plan per instruction:

- make the start key from the offset
- decrypt one byte: its low 4 bits are the opcode
- decrypt as many operand bytes as that instruction has (0, 1, 2 or 4)
- print a line, and go on at the next offset

The key rolls through opcode and operands alike, so the function that decrypts a byte and the function that advances the key should be one function.

A starter in Python. It prints the stored bytes and decrypts the first one. The rest is yours.
`+i(n)+`
Run it as it is first: the second line it prints must be \`0000  54  PUSHI\`.

Check your finished listing against the trace from the debugger: for the first instructions the offsets must match line by line.
`},{kind:`hex`,title:`Ask your disassembler`,intro:`Offsets in hex, like in the trace.`,win:`The encryption is gone. What you have now is correct, complete, and hard to read.`,rounds:[{ask:`How many instructions does the program have? (a decimal number)`,answer:`49`,hint:`Count the lines. More than that means an operand length is wrong; garbage after a few lines means the key does not roll through the operand bytes.`},{ask:"The only `JMP` is at offset `33`. Where does it go?",answer:`E`,hint:"Its plain operand bytes are `D8 FF`: -40, counted from the end of the instruction at 36h."},{ask:"Which number does the `PUSHI` at offset `46` push?",answer:`5A17C3E1`,hint:"Four decrypted operand bytes, lowest first: `E1 C3 17 5A`."},{ask:"Two `JNZ` instructions jump to the failure exit. At which offset is it?",answer:`6B`,hint:"The `JNZ` at 4C has the distance 1Ch, counted from 4Fh. The one at 62 has 6, counted from 65h."}]},{kind:`read`,title:`Lift it`,tldr:`Run the stack with text in place of numbers. Each STORE and each jump then prints a whole formula.`,body:`
Look at a piece of your listing:
`+i(`
0016  LOAD   0
0018  LOAD   1
001A  LDB
001B  XOR
001C  ROL    9
001E  LOAD   1
0020  ADD
0021  PUSHI  0x45D9F3B
0026  MUL
0027  STORE  0
`)+"\nTen instructions, and you have to play the stack in your head to see what they compute. On 49 instructions that is a chore. On the thousands a commercial VM spits out, nobody does it.\n\nSo let a program play the stack. The trick is to push **text** where the VM pushes numbers. `LOAD 0` pushes the text `r0`. `XOR` pops two texts, say `r0` and `name[r1]`, and pushes `(r0 ^ name[r1])`. When a `STORE` or a jump takes a value off the stack, that value is a complete formula. This is called **lifting**: turning low-level steps back into expressions. It is a small form of symbolic execution, and the big deobfuscation tools are built around the same idea.\n\nA starter that lifts the first eight instructions:\n"+i(r)+`
Run it: it prints three lines. Then add the other instructions and feed it your disassembler's output. The ten instructions above must come out as one line:
`+i(`
0027  r0 = ((rol((r0 ^ name[r1]), 9) + r1) * 0x45D9F3B)
`)+`
One thing keeps this simple lifter correct for this program: at every jump the stack is empty, and no register is stored while an old copy of it still waits on the stack. A general lifter has to handle both.
`},{kind:`hex`,title:`Ask your lifter`,intro:`From the lifted program.`,win:`From 113 encrypted bytes to a handful of formulas.`,rounds:[{ask:`How many lines does the lifted program have? (a decimal number)`,answer:`10`,hint:`One line for every STORE, every jump and every HALT: 4 + 4 + 2.`},{ask:`In the first check, the first half of the serial is multiplied by a constant. Which?`,answer:`10DCD`,hint:"The line at offset 4C: `(s0 * …)`."},{ask:`In the second check something is rotated left. By how many bits? (a decimal number)`,answer:`5`,hint:"The line at offset 62: `rol((s1 ^ s0), …)`."}]},{kind:`read`,title:`The check, and a multiply you have to undo`,tldr:`A multiply by an odd number can be undone: multiply by its inverse modulo 2^32.`,body:`
The whole program, lifted:
`+i(`
0005  r0 = 0xC0FFEE11
000C  r1 = 0
0013  if (r1 - len) == 0: goto 0036
0027  r0 = ((rol((r0 ^ name[r1]), 9) + r1) * 0x45D9F3B)
0031  r1 = (r1 + 1)
0033  goto 000E
004C  if ((((s0 * 0x10DCD) + r0) ^ rol(r0, 13)) - 0x5A17C3E1) != 0: goto 006B
0062  if ((rol((s1 ^ s0), 5) - (r0 * 3)) - s0) != 0: goto 006B
006A  return 1
0070  return 0
`)+"\nA hash `h` of the name (r0), then two conditions. Written as equations, in 32 bits:\n\n- `(s0 * 10DCDh + h) ^ rol(h, 13)  ==  5A17C3E1h`\n- `rol(s1 ^ s0, 5) - h * 3  ==  s0`\n\nThe second is easy: add `h * 3` on both sides, rotate right by 5, xor with `s0`.\n\nThe first has a new problem. Undo the xor and the add and you are left with `s0 * 10DCDh == X`. You cannot divide: in 32-bit arithmetic the product wrapped around many times.\n\nBut you can undo it. For every **odd** number `m` there is exactly one number `m'` with `m * m' == 1` in 32 bits, its **modular inverse**. Multiply both sides by it and the `10DCDh` disappears: `s0 == X * m'`.\n\nIn Python, `pow(0x10DCD, -1, 2**32)` gives it: `A5E2A705h`. Check it: `(0x10DCD * 0xA5E2A705) & 0xFFFFFFFF` is 1.\n\nEven multipliers have no inverse: they lose the top bits for good. Authors of checks who want exactly one valid serial per name use odd ones.\n\nTo test your hash: stop at `1400013A0` and read r0 at `[rsi+C0]`. For `kestrel` it must be `E384B040`, for `abc` it must be `23E06ACA`.\n"},{kind:`quiz`,title:`Turn it around`,question:"Let `inv = A5E2A705h`. Which line gives `s0`?",options:["`s0 = ((5A17C3E1h ^ rol(h, 13)) - h) * inv`","`s0 = ((5A17C3E1h - h) ^ rol(h, 13)) * inv`","`s0 = ((5A17C3E1h ^ rol(h, 13)) - h) / 10DCDh`","`s0 = (5A17C3E1h * inv - h) ^ rol(h, 13)`"],answer:0,explain:`Undo from the outside in. The xor was last, so it goes first: xor both sides with rol(h, 13). Then subtract h. Then multiply by the inverse. Dividing does not work, because the product wrapped around.`},{kind:`serial`,title:`Keys for the crew`,intro:"Write the keygen and make a serial for each name: `XXXXXXXX-XXXXXXXX`.",names:[`kestrel`,`mov_eax`,`patchwork`],serialFor:e,ignoreCase:!0,hints:["Test with `abc` first: the right serial is `473A351F-AAACEEB4`. The real program accepts it.","The hash, per character with index i: `h = ((rol(h ^ c, 9) + i) * 0x45D9F3B) & 0xFFFFFFFF`, starting from `0xC0FFEE11`.","Second half: `s1 = ror((s0 + h * 3) & 0xFFFFFFFF, 5) ^ s0`. Rotate right by 5 is rotate left by 27."],win:`All three accepted. Threaded dispatch, a rolling key and doubled handlers cost Blinksoft a licence fee. They cost you an afternoon.`},{kind:`read`,title:`What you can do now`,tldr:`Find handlers without a dispatcher, undo a rolling key, and lift stack code to formulas.`,body:`
Look at what you did not need. You never patched the program. You never understood the x64 code as a whole. You found the few places where the VM has to be honest, and read everything from there:

- **It has to enter a handler for every instruction.** So the handler starts were your trace points, with or without a dispatcher.
- **It has to decrypt its bytecode to run it.** So the decryption routine was in front of you, complete, at the end of every handler.
- **It has to compute the real result.** So however the instructions are numbered, doubled or disguised, lifting brings back the formulas.

The commercial ones stack everything from this act on top: handlers whose arithmetic is MBA, handler code that is flattened and full of opaque predicates, bytecode that differs in every build. You have a tool for each layer now. What is left is the thing none of them covered: code that checks whether you put breakpoints into it. That is where the act goes next.
`}]};export{a as VM2_HANDLERS,o as vmlock};