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
vendor, cpu_sig, volume = f(r'cpu vendor\s+(\S+)').encode(), int(f(r'cpu signature\s+(\w+)'), 16), int(f(r'volume serial\s+(\w+)'), 16)
computer, build, processors = f(r'computer name\s+(\S+)').encode(), int(f(r'windows build\s+(\d+)')), int(f(r'processors\s+(\d+)'))
major, minor = int(f(r'version (\d+)')), int(f(r'version \d+\.(\d+)'))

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
    else: uc.mem_write(rcx, computer + b'\0'); uc.mem_write(rdx, struct.pack('<I', len(computer))); result = 1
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
    print('licensed to:', bytes(uc.mem_read(G_NAME, 40)).split(b'\0')[0].decode())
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
