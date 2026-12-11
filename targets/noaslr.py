# Clear DYNAMIC_BASE and HIGH_ENTROPY_VA so the program always loads at its preferred address.
import sys,struct
for f in sys.argv[1:]:
    b=bytearray(open(f,'rb').read()); pe=struct.unpack_from('<I',b,0x3c)[0]
    off=pe+24+70; dc=struct.unpack_from('<H',b,off)[0]
    struct.pack_into('<H',b,off,dc & ~0x60); open(f,'wb').write(b)
    print(f, 'ImageBase', hex(struct.unpack_from('<Q',b,pe+24+24)[0]), 'DllChar', hex(dc),'->',hex(dc&~0x60))
