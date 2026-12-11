"""Apply byte patches given as VA:hexbytes to a copy of a PE file."""
import struct,sys
def va2off(b,va):
    pe=struct.unpack_from('<I',b,0x3c)[0]; n=struct.unpack_from('<H',b,pe+6)[0]; osz=struct.unpack_from('<H',b,pe+20)[0]
    base=struct.unpack_from('<Q',b,pe+24+24)[0]; rva=va-base
    for i in range(n):
        o=pe+24+osz+40*i; vs,sva,rs,ro=struct.unpack_from('<IIII',b,o+8)
        if sva<=rva<sva+rs: return ro+rva-sva
    raise ValueError(hex(va))
def patch(src,dst,patches):
    b=bytearray(open(src,'rb').read())
    for va,hx in patches:
        o=va2off(b,va); new=bytes.fromhex(hx); b[o:o+len(new)]=new
    open(dst,'wb').write(b)
if __name__=='__main__':
    patch(sys.argv[1],sys.argv[2],[(int(a,16),h) for a,h in (p.split(':') for p in sys.argv[3:])])
