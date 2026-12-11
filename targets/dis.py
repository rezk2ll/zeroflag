import sys,struct,capstone
f=sys.argv[1]; b=open(f,'rb').read(); pe=struct.unpack_from('<I',b,0x3c)[0]
nsec=struct.unpack_from('<H',b,pe+6)[0]; osz=struct.unpack_from('<H',b,pe+20)[0]
base=struct.unpack_from('<Q',b,pe+24+24)[0]; ep=struct.unpack_from('<I',b,pe+24+16)[0]
secs=[]
for i in range(nsec):
    o=pe+24+osz+40*i; name=b[o:o+8].rstrip(b'\0').decode(); vs,va,rs,ro=struct.unpack_from('<IIII',b,o+8); secs.append((name,va,vs,ro,rs))
def rd(va,n):
    for nm,sva,vs,ro,rs in secs:
        if sva<=va<sva+max(vs,rs): return b[ro+va-sva:ro+va-sva+n]
# imports
imp={}
idir=struct.unpack_from('<I',b,pe+24+112+8)[0]
i=0
while True:
    d=rd(idir+20*i,20); oft,_,_,name,ft=struct.unpack('<IIIII',d)
    if not name: break
    dll=rd(name,64).split(b'\0')[0].decode(); j=0
    while True:
        th=struct.unpack('<Q',rd((oft or ft)+8*j,8))[0]
        if not th: break
        if not th>>63: imp[base+ft+8*j]=dll.split('.')[0]+'.'+rd((th&0x7fffffff)+2,64).split(b'\0')[0].decode()
        j+=1
    i+=1
print('base',hex(base),'EP',hex(base+ep), [(s[0],hex(base+s[1])) for s in secs])
text=[s for s in secs if s[0]=='.text'][0]
code=b[text[3]:text[3]+text[2]]; md=capstone.Cs(capstone.CS_ARCH_X86,capstone.CS_MODE_64); md.detail=False
start=int(sys.argv[2],16) if len(sys.argv)>2 else base+ep
n=int(sys.argv[3]) if len(sys.argv)>3 else 80
for ins in md.disasm(code[start-base-text[1]:],start,n):
    c=''
    if 'rip' in ins.op_str:
        import re
        m=re.search(r'rip \+ (0x[0-9a-f]+)',ins.op_str)
        if m:
            t=ins.address+ins.size+int(m.group(1),16)
            if t in imp: c=imp[t]
            else:
                s=rd(t-base,60)
                if s and s.split(b'\0')[0].isascii() and len(s.split(b'\0')[0])>3: c='"'+s.split(b'\0')[0].decode()[:50]+'"'
                else: c=hex(t)
    print(f'{ins.address:016X}  {ins.bytes.hex(" "):<30} {ins.mnemonic} {ins.op_str}   {c}')
