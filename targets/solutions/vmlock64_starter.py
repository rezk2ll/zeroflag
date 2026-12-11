# Starter for the mission "Break a better VM". It finds the encrypted bytecode in vmlock64.exe,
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
