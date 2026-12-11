# Starter for the lifter of the mission "Break a better VM".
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
