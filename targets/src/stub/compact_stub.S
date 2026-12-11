/* The stub of lena_compact.py (lesson 32): a small "compressor" in the style of PECompact 2.
   - the entry's first line puts the address of the real code in RAX, and jumps there;
   - the author's trick: the key for decrypting .text is written into an instruction further down
     just before it runs, so what you see in the debugger changes under your eyes;
   - while it works, it keeps its state in the bytes right after its final JMP RAX
     (PECompact's "decompression bytes"): a long jump assembled there gets overwritten;
   - between its last useful code and the POPs lies a block that is never executed.
   lena_compact.py fills in the fields marked "packer".
   Assembled with -DLENA_DLL (compact_dll.o, lesson 39) it can pack a DLL: Windows calls a DLL's entry
   point again for every thread, so it unpacks only on the first call; it keeps the entry point's three
   arguments for the DLL's own entry point; and before unpacking it checks the packed code (FNV-1a),
   and leaves its verdict in a variable of the DLL. */
    .intel_syntax noprefix
    .text
    .globl start
start:
    movabs rax, 0x1111111111111111      /* packer: VA of "main" */
    jmp rax

    /* "compressed data": filler, sized by the packer */
filler:
    .fill 64, 1, 0xA5

    /* the packer's data */
    .ascii "LCMPDATA"
d_text:  .quad 0                        /* packer: VA of .text */
d_size:  .quad 0                        /* packer: its VirtualSize */
d_oep:   .quad 0                        /* packer: original entry point (VA) */
d_base:  .quad 0                        /* packer: image base */
d_tls:   .quad 0, 0, 0, 0               /* packer: TLS callbacks to call after unpacking */
#ifdef LENA_DLL
d_crc:    .quad 0                       /* packer: FNV-1a of the packed .text */
d_crcvar: .quad 0                       /* packer: VA of the DLL's verdict variable */
d_done:   .quad 0                       /* 1 after the first call */
#define FRAME 0x48
#else
#define FRAME 0x28
#endif

main:
    push rbx
    push rsi
    push rdi
    push rbp
    sub rsp, FRAME
#ifdef LENA_DLL
    mov qword ptr [rsp + 0x28], rcx     /* DllMain's arguments, for later */
    mov qword ptr [rsp + 0x30], rdx
    mov qword ptr [rsp + 0x38], r8
    cmp qword ptr [rip + d_done], 0
    jne unpacked                        /* not the first call: nothing to unpack */
    /* check the packed code */
    mov rdi, qword ptr [rip + d_text]
    mov rcx, qword ptr [rip + d_size]
    mov eax, 0x811C9DC5
crc_loop:
    movzx edx, byte ptr [rdi]
    xor eax, edx
    imul eax, eax, 0x01000193
    inc rdi
    dec rcx
    jnz crc_loop
    xor edx, edx
    cmp eax, dword ptr [rip + d_crc]
    sete dl
    mov rcx, qword ptr [rip + d_crcvar]
    mov dword ptr [rcx], edx            /* 1 = intact: the DLL reads it */
    mov qword ptr [rip + d_done], 1
#endif
    /* the author's trick */
    lea rcx, [rip + key_ins]
    mov eax, 0x1E2D3C4B                 /* packer: the key */
    mov dword ptr [rcx + 1], eax        /* write it into the next instruction */
key_ins:
    mov eax, 0                          /* runs as: mov eax, <key> */
    mov ebx, eax
    /* decrypt .text */
    mov rdi, qword ptr [rip + d_text]
    mov rcx, qword ptr [rip + d_size]
dec_loop:
    xor byte ptr [rdi], bl
    rol ebx, 5
    add ebx, 0x3C6EF35F
    inc rdi
    mov qword ptr [rip + st_progress], rcx
    dec rcx
    jnz dec_loop
    /* TLS callbacks */
    lea rsi, [rip + d_tls]
    mov edi, 4
tls_loop:
    mov rax, qword ptr [rsi]
    test rax, rax
    jz tls_done
    mov rcx, qword ptr [rip + d_base]
    mov edx, 1
    xor r8d, r8d
    call rax
    add rsi, 8
    dec edi
    jnz tls_loop
tls_done:
#ifdef LENA_DLL
unpacked:
    mov rcx, qword ptr [rsp + 0x28]
    mov rdx, qword ptr [rsp + 0x30]
    mov r8, qword ptr [rsp + 0x38]
#endif
    mov rax, qword ptr [rip + d_oep]
    mov qword ptr [rip + st_oep], rax
    add rsp, FRAME
    jmp short pops
useless:
    /* never executed */
    .byte 0xE8, 0x00, 0x00, 0x00, 0x00, 0x5D, 0x81, 0xED, 0x47, 0x11, 0x40, 0x00, 0x8B, 0x85, 0x10, 0x20
    .byte 0x40, 0x00, 0x03, 0xC5, 0x50, 0xC3, 0x90, 0x90, 0x60, 0xE8, 0x00, 0x00, 0x00, 0x00, 0x5E, 0x83
    .byte 0xEE, 0x06, 0xB9, 0x5B, 0x00, 0x00, 0x00, 0x29, 0xCE, 0xBA, 0x6E, 0x7A, 0x2B, 0x31, 0xC1, 0xE9
    .byte 0x02, 0x83, 0xE9, 0x02, 0x83, 0xE9, 0x01, 0x89, 0xCF, 0x81, 0xF2, 0x11, 0x22, 0x33, 0x44, 0xD1
pops:
    pop rbp
    pop rdi
    pop rsi
    pop rbx
    jmp rax                             /* to the OEP */
st_progress: .quad 0                    /* written while decrypting */
st_oep:      .quad 0                    /* written just before the jump */
stub_end:
