# usage: python sample_config.py dropper64.exe
# Decrypts the config of the sample straight from the file on disk. Nothing is run.
# The three numbers come from reading the RC4 function in the dump (140001150): key at 14000E000, 16 bytes;
# encrypted config at 14000E010, 8Ah bytes. Both are in .rdata, and the packer only encrypts code.
import struct, sys

data = open(sys.argv[1], 'rb').read()
pe = struct.unpack_from('<I', data, 0x3C)[0]
table = pe + 24 + struct.unpack_from('<H', data, pe + 20)[0]
def offset_of(rva):
    for i in range(struct.unpack_from('<H', data, pe + 6)[0]):
        vsize, start, rawsize, raw = struct.unpack_from('<IIII', data, table + 40 * i + 8)
        if start <= rva < start + rawsize: return raw + rva - start

key = data[offset_of(0xE000):offset_of(0xE000) + 16]
blob = data[offset_of(0xE010):offset_of(0xE010) + 0x8A]

s = list(range(256)); j = 0                              # RC4, as the sample does it
for i in range(256):
    j = (j + s[i] + key[i % 16]) & 255
    s[i], s[j] = s[j], s[i]
out = bytearray(); i = j = 0
for byte in blob:
    i = (i + 1) & 255; j = (j + s[i]) & 255
    s[i], s[j] = s[j], s[i]
    out.append(byte ^ s[(s[i] + s[j]) & 255])
print('key', key.hex(' '))
sys.stdout.write(out.decode('latin-1'))
