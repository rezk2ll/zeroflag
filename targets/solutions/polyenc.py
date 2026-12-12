# lesson 35 helpers: read lena_poly's loop 1 from a file and make the bytes that loop 1 turns into what we want
import struct,capstone
md=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64)
def sec(b):
    pe=struct.unpack_from('<I',b,0x3c)[0]; n=struct.unpack_from('<H',b,pe+6)[0]; osz=struct.unpack_from('<H',b,pe+20)[0]
    o=pe+24+osz+40*(n-1); vs,va,rs,ro=struct.unpack_from('<IIII',b,o+8); return va,ro,vs
def loop1(b):
    va,ro,vs=sec(b); s=b[ro:ro+0x80]; ins=list(md.disasm(s,0x140000000+va))
    lea=ins[1]; src=lea.address+lea.size+struct.unpack_from('<i',lea.bytes,3)[0]
    cnt=struct.unpack_from('<I',ins[3].bytes,1)[0]; body=[]; i=5
    while ins[i].mnemonic!='stosb': body.append((ins[i].mnemonic,ins[i].op_str)); i+=1
    return src,cnt,body
def dec1(body,a,cl):
    for m,op in body:
        sec_=op.split(',')[1].strip() if ',' in op else ''
        v=cl if sec_=='cl' else (int(sec_,0) if sec_ else None)
        if m=='add': a=(a+v)&0xFF
        elif m=='sub': a=(a-v)&0xFF
        elif m=='xor': a^=v
        elif m=='rol': a=((a<<v)|(a>>(8-v)))&0xFF
        elif m=='ror': a=((a>>v)|(a<<(8-v)))&0xFF
        elif m=='not': a^=0xFF
        elif m=='neg': a=(-a)&0xFF
    return a
def encrypt_at(b,va_addr,plain):
    """the file bytes that loop 1 decrypts into `plain` at va_addr"""
    src,cnt,body=loop1(b); out=bytearray()
    for i,p in enumerate(plain):
        cl=(cnt-(va_addr+i-src))&0xFF
        out.append([x for x in range(256) if dec1(body,x,cl)==p][0])
    return bytes(out)
def put(b,va_addr,data):
    va,ro,vs=sec(b); o=ro+va_addr-0x140000000-va; b[o:o+len(data)]=data
def crc_fix(b):
    import zlib; b[-4:]=struct.pack('<I',zlib.crc32(bytes(b[:-4]))&0xFFFFFFFF)
