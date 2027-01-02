# Ghidra script: decrypts every string of whisper64.exe.
# Finds each call of the decryptor, reads the number it is called with, decrypts that string from the table
# and writes it next to the call as a comment. Run it from the Script Manager, or without the window:
#   python -c "import pyghidra; pyghidra.run_script('whisper64.exe', 'whisper_strings.py')"
# @category ZeroFlag
# @runtime PyGhidra
DECRYPT, TABLE, BLOB, COUNT = 0x1400011C0, 0x14000E280, 0x14000E010, 22
def at(va): return toAddr('%X' % va)                                    # a 64-bit number does not fit toAddr(int)

def decrypt(number):
    entry = getBytes(at(TABLE + 4 * number), 4)                      # offset (2 bytes), length, key
    offset, length, key = (entry[0] & 0xFF) | (entry[1] & 0xFF) << 8, entry[2] & 0xFF, entry[3] & 0xFF
    text = ''
    for i, e in enumerate(getBytes(at(BLOB + offset), length)):
        v = (e & 0xFF) ^ key ^ 0xA5
        v = (v << 3 | v >> 5) & 0xFF                                     # rol 3
        text += chr((v - key - i * 5) & 0xFF)
    return text

seen = set()
for ref in getReferencesTo(at(DECRYPT)):
    if not ref.getReferenceType().isCall(): continue
    call = ref.getFromAddress()
    before = getInstructionBefore(call)                                  # we want:  MOV ECX, number
    constant = before.getScalar(1)                                       # None when the second operand is no number
    if before.getMnemonicString() == 'MOV' and before.getDefaultOperandRepresentation(0) == 'ECX' and constant is not None:
        number = int(constant.getValue()); seen.add(number)
        setEOLComment(call, '"%s"' % decrypt(number))
        print('%s  %2d  "%s"' % (call, number, decrypt(number)))
    else:
        print('%s   ?  the number is not a constant here: %s' % (call, before))
for number in range(COUNT):
    if number not in seen: print('no constant call  %2d  "%s"' % (number, decrypt(number)))
