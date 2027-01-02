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
    uc.mem_write(PEB + 2, b'\x01' if '--debugged' in flags else b'\x00')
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
    uc.mem_write(SCRATCH, name.encode() + b'\0')
    call(MAKE_SERIAL, SCRATCH, SCRATCH + 0x100)
    print(bytes(uc.mem_read(SCRATCH + 0x100, 14)).decode())
except UcError as e:
    print('emulation stopped at %X: %s' % (uc.reg_read(UC_X86_REG_RIP), e))
