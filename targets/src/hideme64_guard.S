/* hideme64_guard.S: the sensitive code of lesson 40's HideMe 64, byte coded with obfuscation.
   - OB: every line is "EB 02 81 84" + the instruction, or "74 04 75 02 81 84" + the instruction (a JE and
     a JNE: one of them always jumps). 81 84 is never executed. A disassembler reading on from it sees
     "add dword ptr [..], imm32", 11 bytes long, which swallows the real instruction.
   - OJ (in the registration): "EB 01 E8": a jump over one byte, E8, the opcode of a call.
   - hm_start, the entry point: a trap against de-obfuscation. It reads 4 bytes of one OB line and adds
     what it finds minus what it expects to the jump into the C runtime. Zero, as long as the 81 84 is there.
   - prot (at start): a checksum of the sensitive code (breakpoints, patches), and RDTSC against the TLS
     callback's clock plus hardware breakpoints (a debugger). Each one hides the registration its own way.
   - regsite: wipes prot (XOR 31h), then calls the registration, behind a jump of zero bytes.
   - regcheck: the keyfile. build.sh runs hm_seal.py afterwards: it makes .text writable and sets the
     balance byte so that the checksum comes out right. */
    .intel_syntax noprefix

    .macro OB a:vararg
    .byte 0xEB, 0x02, 0x81, 0x84
    \a
    .endm
    .macro OBJ a:vararg
    .byte 0x74, 0x04, 0x75, 0x02, 0x81, 0x84
    \a
    .endm
    .macro OJ a:vararg
    .byte 0xEB, 0x01, 0xE8
    \a
    .endm

    .set LIMIT, 0x2000000              /* rdtsc ticks from the TLS callback to prot: more = debugged */
    .set KEYSUM, 0x3C1                 /* the keyfile's last 7 bytes must add up to this */

    .text
    .globl hm_start
    .globl prot
    .globl regsite
    .globl recover

/* ---------------------------------------------------------------- the entry point */
hm_start:
    mov eax, dword ptr [rip + trapline]
    mov ecx, eax
    sub ecx, 0xC0318481                /* the bytes 81 84 31 C0 */
    mov edx, ecx
    shl edx, 3
    mov r8d, edx
    add dword ptr [rip + trapjmp + 1], r8d
    xor r8d, r8d
    mov eax, ecx
trapjmp:
    jmp WinMainCRTStartup

    .ascii "HM40<"                     /* hm_seal.py: the checksummed code starts here */
sens_start:
/* ---------------------------------------------------------------- prot: called first thing in WinMain */
prot:
    OB push rbx
    OBJ push rsi
    OB sub rsp, 0x28
    /* the checksum */
    OB lea rcx, [rip + sens_start]
    OBJ lea rdx, [rip + sens_end]
    OB xor esi, esi
cs_loop:
    OB movzx eax, byte ptr [rcx]
    OBJ add esi, eax
    OB inc rcx
    OB cmp rcx, rdx
    OBJ jb cs_loop
    OB cmp sil, 0xAA
    OB je cs_ok
    OBJ mov byte ptr [rip + zj + 1], 5          /* changed: jump over the registration */
cs_ok:
    /* useless: two calls without returns, and the stack rebalanced */
    OB call u1
u1:
    OBJ call u2
u2:
    OB add rsp, 0x10
    /* the clock */
    OB rdtsc
    OBJ shl rdx, 32
    OB or rax, rdx
    .byte 0xEB, 0x02
trapline:
    .byte 0x81, 0x84
    xor eax, eax                                /* (the EP trap reads 81 84 31 C0 here) */
    OB rdtsc
    OB shl rdx, 32
    OBJ or rax, rdx
    OB sub rax, qword ptr [rip + t0]
    OB mov qword ptr [rip + hm_delta], rax
    OBJ cmp rax, LIMIT
    OB ja detected
    OB call hm_hwbp
    OBJ test eax, eax
    OB jz t_ok
detected:
    OB mov dword ptr [rip + callsite], 0x909003EB      /* the call becomes jumps */
    OBJ mov byte ptr [rip + callsite + 4], 0x90
t_ok:
    OB add rsp, 0x28
    OBJ pop rsi
    OB pop rbx
    OB ret
    .ascii "BAL"
balance:
    .byte 0                                     /* hm_seal.py: makes the checksum come out right */
prot_end:

/* ---------------------------------------------------------------- regsite: after the window is made */
regsite:
    OB push rbx
    OBJ sub rsp, 0x20
    /* the enxor: the code above is destroyed */
    OB lea rax, [rip + prot]
enx:
    OB xor byte ptr [rax], 0x31
    OBJ inc rax
    OB lea rcx, [rip + prot_end]
    OB cmp rax, rcx
    OBJ jb enx
park:
    xor ecx, ecx
zj:
    .byte 0xEB, 0x00                            /* a jump over zero bytes */
callsite:
    call regcheck
    OB add rsp, 0x20
    OBJ pop rbx
    OB ret

/* ---------------------------------------------------------------- regcheck: the registration */
regcheck:
    OJ push rbx
    OJ push rsi
    OJ push rdi
    OJ push rbp
    OJ push r12
    OJ sub rsp, 0x40
    /* "a SEH" */
    OJ mov ecx, 1
    OJ lea rdx, [rip + hm_veh]
    OJ call qword ptr [rip + __imp_AddVectoredExceptionHandler]
    OJ mov qword ptr [rip + veh_handle], rax
    /* hide the important call: ret + int3 over push rsi / pop rcx */
    OJ mov ax, 0xCCC3
    OJ mov word ptr [rip + hidden], ax
    /* the keyfile */
    OJ call hm_keyname
    OJ mov rcx, rax
    OJ mov edx, 0x80000000                       /* GENERIC_READ */
    OJ mov r8d, 1                                /* FILE_SHARE_READ */
    OJ xor r9d, r9d
    OJ mov qword ptr [rsp + 0x20], 3             /* OPEN_EXISTING */
    OJ mov qword ptr [rsp + 0x28], 0x80
    OJ mov qword ptr [rsp + 0x30], 0
    OJ call qword ptr [rip + __imp_CreateFileA]
    OJ mov rbx, rax
    OJ call hm_keyname_wipe
    OJ cmp rbx, -1
    OJ je the_end
    OJ mov rcx, rbx
    OJ xor edx, edx
    OJ call qword ptr [rip + __imp_GetFileSize]
    OJ mov esi, eax
    OJ cmp esi, 0x0C                             /* at least 12 bytes */
    OJ jb close_end
    OJ cmp esi, 0x100
    OJ jae close_end
    OJ mov rcx, rbx
    OJ lea rdx, [rip + kbuf]
    OJ mov r8d, esi
    OJ lea r9, [rsp + 0x38]
    OJ mov qword ptr [rsp + 0x20], 0
    OJ call qword ptr [rip + __imp_ReadFile]
close_end:
    OJ mov rcx, rbx
    OJ call qword ptr [rip + __imp_CloseHandle]
    OJ cmp esi, 0x0C
    OJ jb the_end
    OJ cmp esi, 0x100
    OJ jae the_end
    /* the algo: where is the CC byte? (xor'ed with markkey first) */
    OJ lea rdi, [rip + kbuf]
    OJ xor ecx, ecx
find:
    OJ movzx eax, byte ptr [rdi + rcx]
    OJ xor al, byte ptr [rip + markkey]
    OJ cmp al, 0xCC
    OJ je found
    OJ inc ecx
    OJ cmp ecx, esi
    OJ jb find
    OJ jmp the_end
found:
    OJ mov dword ptr [rip + markpos], ecx
    /* the name: the bytes before the CC byte, byte i xor'ed with 5Ah + i */
    OJ lea rsi, [rip + namebuf]
    OJ xor edx, edx
dn:
    OJ cmp edx, ecx
    OJ jae dn_done
    OJ cmp edx, 0x3F
    OJ jae the_end
    OJ movzx eax, byte ptr [rdi + rdx]
    OJ lea r8d, [rdx + 0x5A]
    OJ xor eax, r8d
    OJ mov byte ptr [rsi + rdx], al
    OJ inc edx
    OJ jmp dn
dn_done:
    OJ mov byte ptr [rsi + rdx], 0
    OJ test edx, edx
    OJ jz the_end
    /* the machine: computer name chars 2 and 3, volume serial bytes 3 and 4 */
    OJ call hm_machine
    OJ mov r12, rax
    OJ mov ecx, dword ptr [rip + markpos]
    OJ movzx eax, word ptr [rdi + rcx + 1]
    OJ cmp ax, word ptr [r12]
    OJ jne the_end
    OJ movzx eax, word ptr [rdi + rcx + 3]
    OJ cmp ax, word ptr [r12 + 2]
    OJ jne the_end
    /* the last 7 bytes: their sum */
    OJ lea rax, [rdi + rcx + 5]
    OJ xor edx, edx
    OJ xor r8d, r8d
sum:
    OJ movzx r9d, byte ptr [rax + r8]
    OJ add edx, r9d
    OJ inc r8d
    OJ cmp r8d, 7
    OJ jb sum
    OJ cmp edx, KEYSUM
    OJ jne the_end
    OJ lea rbx, [rip + hidden]
    OJ mov qword ptr [rip + saved_rsp], rsp
    OJ mov byte ptr [rip + in_keycode], 1
    OJ jmp rax                                   /* into the keyfile */
hidden:
    push rsi                                    /* overwritten by C3 CC at the start */
    pop rcx
    call show_registered
    OJ mov byte ptr [rip + in_keycode], 0
recover:
the_end:
    OJ mov rcx, qword ptr [rip + veh_handle]
    OJ call qword ptr [rip + __imp_RemoveVectoredExceptionHandler]
    OJ add rsp, 0x40
    OJ pop r12
    OJ pop rbp
    OJ pop rdi
    OJ pop rsi
    OJ pop rbx
    OJ ret
sens_end:
    .ascii ">HM40"                     /* hm_seal.py: the end of the checksummed code */

    .p2align 4
kbuf:                                  /* the keyfile is read here (.text is writable) */
    .fill 256, 1, 0

    .data
markkey:    .byte 0x3D
    .p2align 3
markpos:    .long 0
    .p2align 3
veh_handle: .quad 0
namebuf:    .fill 64, 1, 0
