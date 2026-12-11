/* The stub of lena_shield.py (lesson 37): a protector in the style of MSLRH. It packs nothing: it
   encrypts the program's code and throws every anti-debugging trick of Lena's lesson at a debugger.
   - a fake "signature" at the entry point: pushes and an algorithm whose result nobody uses;
   - four kinds of junk code, everywhere: code that achieves nothing (the same bytes every time);
   - RDTSC timing checks, two kinds;
   - exceptions, caught by a vectored exception handler that reads the debug registers
     (hardware breakpoints) and hands them to the code, which uses them in a decryption key;
   - GetProcAddress found by hand, and checked for a breakpoint (CC);
   - layers: the code after each exception is decrypted just before it runs;
   - "one instance": if no other copy runs, it starts itself again, waits and quits;
   - FindWindowA / window titles, OutputDebugStringA, NtQueryInformationProcess(ProcessDebugPort),
     SetUnhandledExceptionFilter;
   - at the end two hashes: one of the stub's own code, one of the program's code (which the second
     loop decrypts). Their difference is the way to the OEP: a changed byte (a breakpoint, a nop)
     and the OEP is wrong;
   - VirtualProtect: the stub makes itself unreadable before it jumps to the OEP (anti-dump).
   lena_shield.py fills in the fields marked "packer" and encrypts the layers. */
    .intel_syntax noprefix
    .text
    .globl start, l2_start, l2_end, l3_start, l3_end, hash_end, DATA, tail, k2_imm, k3_imm, stub_end

/* ---- the junk: always the same bytes, so a script can find them */
/* offsets in the data (lena_shield.py checks them against the labels) */
.set O_d_text, 0x8
.set O_d_tdw, 0x10
.set O_d_delta, 0x18
.set O_d_tls, 0x20
.set O_d_base, 0x40
.set O_d_rsp0, 0x48
.set O_d_rsp2, 0x50
.set O_d_k32, 0x58
.set O_d_gpa, 0x60
.set O_d_veh, 0x68
.set O_d_armed, 0x70
.set O_d_uefrip, 0x78
.set O_d_olduef, 0x80
.set O_d_port, 0x88
.set O_d_detect, 0x90
.set O_p_api, 0x98
.set O_p_GetModuleHandleA, 0x98
.set O_p_LoadLibraryA, 0xA0
.set O_p_CreateMutexA, 0xA8
.set O_p_GetLastError, 0xB0
.set O_p_GetModuleFileNameA, 0xB8
.set O_p_CreateProcessA, 0xC0
.set O_p_Sleep, 0xC8
.set O_p_ExitProcess, 0xD0
.set O_p_OutputDebugStringA, 0xD8
.set O_p_VirtualProtect, 0xE0
.set O_p_SetUnhandledExceptionFilter, 0xE8
.set O_p_RemoveVectoredExceptionHandler, 0xF0
.set O_p_FindWindowA, 0xF8
.set O_p_FindWindowExA, 0x100
.set O_p_GetWindowTextA, 0x108
.set O_p_NtQueryInformationProcess, 0x110
.set O_d_si, 0x118
.set O_d_pi, 0x180
.set O_d_path, 0x198
.set O_d_title, 0x2A0

.macro JUNK1        /* two calls and a one-line jump, then the stack is put right again */
    .byte 0xE8,0,0,0,0, 0xE8,1,0,0,0, 0xE9, 0xEB,1, 0xC7, 0x48,0x83,0xC4,0x10
.endm
.macro JUNK2        /* pushfq, push rax, xor rax,rax, jz over a junk byte, pop rax, popfq */
    .byte 0x9C, 0x50, 0x48,0x31,0xC0, 0x74,1, 0xE8, 0x58, 0x9D
.endm
.macro JUNK3        /* a jump over two bytes that are never run */
    .byte 0xEB,2, 0x0F,0x0B
.endm
.macro JUNK4        /* pushfq, xchg rcx,rcx, xchg rdx,rdx, lea rsp,[rsp+0], popfq */
    .byte 0x9C, 0x48,0x87,0xC9, 0x48,0x87,0xD2, 0x48,0x8D,0x64,0x24,0x00, 0x9D
.endm
.macro JJ
    JUNK1
    JUNK4
    JUNK2
    JUNK3
.endm
.macro JA_DESTROY   /* always the long form: 0F 87 + 4 bytes */
    .byte 0x0F,0x87
    .long destroy - . - 4
.endm
/* RDTSC, two kinds: the time between two RDTSCs is tiny, unless someone steps through it */
.macro RDTSC_A
    rdtsc
    shl rdx, 32
    or rax, rdx
    push rax
    JUNK2
    JUNK4
    rdtsc
    shl rdx, 32
    or rax, rdx
    sub rax, [rsp]
    pop rdx
    cmp rax, 0xFFFFFF
    JA_DESTROY
.endm
.macro RDTSC_B
    rdtsc
    mov r8d, eax
    JUNK1
    JUNK3
    rdtsc
    sub eax, r8d
    cmp eax, 0xFFFFFF
    JA_DESTROY
.endm

/* ======================================================================================
   layer 1: plain in the file
   ====================================================================================== */
start:
    pushfq                              /* the fake signature: "pushad"... */
    push rax
    push rcx
    push rdx
    push rbx
    push rbp
    push rsi
    push rdi
    push r8
    push r9
    push r10
    push r11
    push r12
    push r13
    push r14
    push r15
    mov ecx, 0x40                       /* ...and an algorithm whose result nobody uses */
    mov eax, 0x7A3B
sig:
    rol eax, 3
    xor al, cl
    add eax, ecx
    loop sig
    JJ
    lea rbx, [rip + DATA]               /* rbx = the stub's data, all the way */
    lea rax, [rsp + 0x80]
    mov [rbx + O_d_rsp0], rax      /* rsp at the entry point (for later) */
    sub rsp, 0x58
    JJ
    RDTSC_A
    JJ
    /* kernel32's base: PEB -> Ldr -> InMemoryOrderModuleList: the exe, ntdll, kernel32 */
    mov rax, qword ptr gs:[0x60]
    mov rax, [rax + 0x18]
    mov rax, [rax + 0x20]
    mov rax, [rax]
    mov rax, [rax]
    mov r8, [rax + 0x20]
    mov [rbx + O_d_k32], r8
    JJ
    /* GetProcAddress, by hand: kernel32's export table */
    mov eax, [r8 + 0x3C]
    mov eax, [r8 + rax + 0x88]
    lea r9, [r8 + rax]
    mov ecx, [r9 + 0x18]                /* number of names */
    mov r10d, [r9 + 0x20]
    add r10, r8                         /* the names */
    movabs r11, 0x41636F7250746547      /* "GetProcA" */
find:
    dec ecx
    js destroy
    mov esi, [r10 + rcx * 4]
    add rsi, r8
    cmp [rsi], r11
    jne find
    cmp dword ptr [rsi + 10], 0x73736572 /* "ress" */
    jne find
    cmp byte ptr [rsi + 14], 0
    jne find
    mov eax, [r9 + 0x24]
    add rax, r8
    movzx ecx, word ptr [rax + rcx * 2]
    mov eax, [r9 + 0x1C]
    add rax, r8
    mov eax, [rax + rcx * 4]
    add rax, r8
    mov [rbx + O_d_gpa], rax
    cmp byte ptr [rax], 0xCC            /* a breakpoint on GetProcAddress? */
    je destroy
    JJ
    mov rcx, [rbx + O_d_k32]
    lea rdx, [rip + s_aveh]
    call [rbx + O_d_gpa]
    mov ecx, 1
    lea rdx, [rip + handler]
    call rax                            /* AddVectoredExceptionHandler(1, handler) */
    mov [rbx + O_d_veh], rax
    JJ
    lea rax, [rip + after_ex1]
    mov [rbx + O_d_armed], rax     /* on an exception: continue at after_ex1 */
    JJ
    xor eax, eax
    mov [rax], eax                      /* exception 1 */
    JUNK3
after_ex1:
    push rcx                            /* the handler put the debug registers in rcx... */
    JUNK2
    pop rdi                             /* ...and they go into the key */
    lea rsi, [rip + l2_start]
    mov ecx, offset L2SIZE
k2_imm:
    mov edx, 0x22222222                 /* packer: key 2 */
    add edx, edi
d2:
    xor [rsi], dl
    rol edx, 3
    add edx, ecx
    inc rsi
    loop d2
    jmp l2_start

/* the exception handler: only for the exceptions the stub makes itself */
handler:
    mov rdx, [rcx + 8]                  /* CONTEXT */
    lea r9, [rip + DATA]
    mov r10, [r9 + O_d_armed]
    test r10, r10
    jz h_pass
    mov qword ptr [r9 + O_d_armed], 0
    mov rax, [rdx + 0x48]               /* Dr0 */
    or rax, [rdx + 0x50]                /* Dr1 */
    or rax, [rdx + 0x58]                /* Dr2 */
    or rax, [rdx + 0x60]                /* Dr3 */
    mov [rdx + 0x80], rax               /* -> Rcx */
    test rax, rax
    jz h_ok
    or byte ptr [r9 + O_d_detect], 1   /* hardware breakpoint detected */
h_ok:
    mov [rdx + 0xF8], r10               /* Rip = where to continue */
    mov eax, -1                         /* EXCEPTION_CONTINUE_EXECUTION */
    ret
h_pass:
    xor eax, eax                        /* EXCEPTION_CONTINUE_SEARCH */
    ret

/* the unhandled-exception filter: Windows only calls it when no debugger is attached */
uef:
    mov rdx, [rcx + 8]
    lea r9, [rip + DATA]
    mov rax, [r9 + O_d_uefrip]
    test rax, rax
    jz u_pass
    mov qword ptr [r9 + O_d_uefrip], 0
    mov [rdx + 0xF8], rax               /* Rip */
    mov rax, [r9 + O_d_rsp2]
    mov [rdx + 0x98], rax               /* Rsp */
    mov eax, -1
    ret
u_pass:
    xor eax, eax
    ret

destroy:
    xor esp, esp                        /* no stack: Windows can't even report the crash */
    push rax

s_aveh: .asciz "AddVectoredExceptionHandler"

/* ======================================================================================
   layer 2: encrypted with key 2 (+ the debug registers)
   ====================================================================================== */
l2_start:
    JJ
    RDTSC_B
    JJ
    lea rsi, [rip + k32_names]          /* the APIs: GetProcAddress(kernel32, name) */
    lea rdi, [rbx + O_p_api]
r1:
    cmp byte ptr [rsi], 0
    je r1_done
    mov rcx, [rbx + O_d_k32]
    mov rdx, rsi
    call [rbx + O_d_gpa]
    mov [rdi], rax
    add rdi, 8
r1_skip:
    lodsb
    test al, al
    jnz r1_skip
    jmp r1
r1_done:
    JJ
    lea rcx, [rip + s_user32]
    call [rbx + O_p_LoadLibraryA]
    mov r12, rax
    lea rsi, [rip + u32_names]
r2:
    cmp byte ptr [rsi], 0
    je r2_done
    mov rcx, r12
    mov rdx, rsi
    call [rbx + O_d_gpa]
    mov [rdi], rax
    add rdi, 8
r2_skip:
    lodsb
    test al, al
    jnz r2_skip
    jmp r2
r2_done:
    lea rcx, [rip + s_ntdll]
    call [rbx + O_p_GetModuleHandleA]
    mov rcx, rax
    lea rdx, [rip + s_ntqip]
    call [rbx + O_d_gpa]
    mov [rbx + O_p_NtQueryInformationProcess], rax
    JJ
    call check_instance
    JJ
    lea rsi, [rip + l3_start]           /* decrypt layer 3 */
    mov ecx, offset L3SIZE
k3_imm:
    mov edx, 0x33333333                 /* packer: key 3 */
d3:
    xor [rsi], dl
    ror edx, 7
    xor edx, ecx
    inc rsi
    loop d3
    JJ
    jmp l3_start

/* is another copy of me running? if not: start one, wait a little, and quit */
check_instance:
    push rbp
    mov rbp, rsp
    sub rsp, 0x60
    and rsp, -16
    JJ
    xor ecx, ecx
    xor edx, edx
    lea r8, [rip + s_mutex]
    call [rbx + O_p_CreateMutexA]
    call [rbx + O_p_GetLastError]
    cmp eax, 183                        /* ERROR_ALREADY_EXISTS */
    je ci_done
    xor ecx, ecx
    lea rdx, [rbx + O_d_path]
    mov r8d, 260
    call [rbx + O_p_GetModuleFileNameA]
    mov dword ptr [rbx + O_d_si], 0x68
    lea rcx, [rbx + O_d_path]
    xor edx, edx
    xor r8d, r8d
    xor r9d, r9d
    mov qword ptr [rsp + 0x20], 0
    mov qword ptr [rsp + 0x28], 0
    mov qword ptr [rsp + 0x30], 0
    mov qword ptr [rsp + 0x38], 0
    lea rax, [rbx + O_d_si]
    mov [rsp + 0x40], rax
    lea rax, [rbx + O_d_pi]
    mov [rsp + 0x48], rax
    call [rbx + O_p_CreateProcessA]
    mov ecx, 3000
    call [rbx + O_p_Sleep]
    xor ecx, ecx
    call [rbx + O_p_ExitProcess]
ci_done:
    leave
    ret

k32_names:
    .asciz "GetModuleHandleA"
    .asciz "LoadLibraryA"
    .asciz "CreateMutexA"
    .asciz "GetLastError"
    .asciz "GetModuleFileNameA"
    .asciz "CreateProcessA"
    .asciz "Sleep"
    .asciz "ExitProcess"
    .asciz "OutputDebugStringA"
    .asciz "VirtualProtect"
    .asciz "SetUnhandledExceptionFilter"
    .asciz "RemoveVectoredExceptionHandler"
    .byte 0
u32_names:
    .asciz "FindWindowA"
    .asciz "FindWindowExA"
    .asciz "GetWindowTextA"
    .byte 0
s_user32: .asciz "user32.dll"
s_ntdll:  .asciz "ntdll.dll"
s_ntqip:  .asciz "NtQueryInformationProcess"
s_mutex:  .asciz "LenaShield37"
l2_end:

/* ======================================================================================
   layer 3: encrypted with key 3
   ====================================================================================== */
l3_start:
    JJ
    lea rax, [rip + after_ex2]
    mov [rbx + O_d_armed], rax
    JJ
    xor ecx, ecx
    div ecx                             /* exception 2: divide by zero */
    JUNK3
after_ex2:
    JJ
    lea rsi, [rip + win_classes]        /* debuggers' window classes */
w1:
    cmp byte ptr [rsi], 0
    je w2
    mov rcx, rsi
    xor edx, edx
    call [rbx + O_p_FindWindowA]
    test rax, rax
    jnz destroy
w1_skip:
    lodsb
    test al, al
    jnz w1_skip
    jmp w1
w2:
    JJ
    xor edi, edi                        /* every window's title: "x64dbg" or "x32dbg" in it? */
w3:
    xor ecx, ecx
    mov rdx, rdi
    xor r8d, r8d
    xor r9d, r9d
    call [rbx + O_p_FindWindowExA]
    test rax, rax
    jz w_done
    mov rdi, rax
    mov rcx, rax
    lea rdx, [rbx + O_d_title]
    mov r8d, 128
    call [rbx + O_p_GetWindowTextA]
    lea rsi, [rbx + O_d_title]
w4:
    cmp byte ptr [rsi], 0
    je w3
    mov eax, [rsi]
    cmp eax, 0x64343678                 /* "x64d" */
    je w5
    cmp eax, 0x64323378                 /* "x32d" */
    jne w6
w5:
    cmp word ptr [rsi + 4], 0x6762      /* "bg" */
    jne w6
    or byte ptr [rbx + O_d_detect], 2
w6:
    inc rsi
    jmp w4
w_done:
    JJ
    lea rcx, [rip + s_fmt]
    call [rbx + O_p_OutputDebugStringA]  /* the string that crashed OllyDbg 1.10 */
    JJ
    mov rcx, -1
    mov edx, 7                          /* ProcessDebugPort */
    lea r8, [rbx + O_d_port]
    mov r9d, 8
    mov qword ptr [rsp + 0x20], 0
    call [rbx + O_p_NtQueryInformationProcess]
    cmp qword ptr [rbx + O_d_port], 0
    je np
    or byte ptr [rbx + O_d_detect], 4
np:
    JJ
    lea rcx, [rip + uef]
    call [rbx + O_p_SetUnhandledExceptionFilter]
    mov [rbx + O_d_olduef], rax
    mov [rbx + O_d_rsp2], rsp
    lea rax, [rip + after_uef]
    mov [rbx + O_d_uefrip], rax
    mov rsp, [rbx + O_d_rsp0]      /* so Windows can find its way back to its own code */
    ud2                                 /* exception 3: nobody handles it... except the filter */
after_uef:
    mov rcx, [rbx + O_d_olduef]
    call [rbx + O_p_SetUnhandledExceptionFilter]
    JJ
    xor ecx, ecx
    call [rbx + O_p_GetModuleHandleA]
    mov [rbx + O_d_base], rax
    JJ
    cmp byte ptr [rbx + O_d_detect], 0
    jne destroy                         /* "Detected !!!" */
    jmp final

win_classes:
    .asciz "OLLYDBG"
    .asciz "WinDbgFrameClass"
    .asciz "ID"
    .byte 0
s_fmt: .asciz "%s%s%s%s%s%s%s%s%s%s%s%s%s%s%s%s"
l3_end:

/* ======================================================================================
   the final calculation: no junk, no tricks, just two hashes
   ====================================================================================== */
final:
    lea rsi, [rip + start]              /* hash 1: the stub's own code */
    mov ecx, offset HASHDW
    xor r12d, r12d
f1:
    lodsd
    add r12d, eax
    dec ecx
    jnz f1
    mov rdi, [rbx + O_d_text]      /* hash 2: the program's code, decrypted with hash 1 */
    mov ecx, [rbx + O_d_tdw]
    mov edx, r12d
    xor r13d, r13d
f2:
    mov eax, [rdi]
    xor eax, edx
    mov [rdi], eax
    add r13d, eax
    rol edx, 1
    add rdi, 4
    dec ecx
    jnz f2
    mov eax, r13d                       /* the way to the OEP */
    sub eax, r12d
    add eax, [rbx + O_d_delta]
    add rax, [rbx + O_d_base]
    mov [rip + t_oep], rax
    lea rsi, [rbx + O_d_tls]       /* the program's TLS callbacks */
    mov edi, 4
f3:
    lodsq
    test rax, rax
    jz f4
    mov rcx, [rbx + O_d_base]
    mov edx, 1
    xor r8d, r8d
    call rax
    dec edi
    jnz f3
f4:
    mov rcx, [rbx + O_d_veh]
    call [rbx + O_p_RemoveVectoredExceptionHandler]
    mov rax, [rbx + O_p_VirtualProtect]
    mov [rip + t_vp], rax
    jmp tail
    .p2align 2
hash_end:

/* ======================================================================================
   data (not hashed: it changes while the stub runs)
   ====================================================================================== */
    .p2align 4
DATA:
    .ascii "LSHDDATA"
d_text:   .quad 0                       /* packer: VA of .text */
d_tdw:    .quad 0                       /* packer: its size in dwords */
d_delta:  .quad 0                       /* packer: OEP - (hash 2 - hash 1) */
d_tls:    .quad 0, 0, 0, 0              /* packer: TLS callbacks */
d_base:   .quad 0
d_rsp0:   .quad 0
d_rsp2:   .quad 0
d_k32:    .quad 0
d_gpa:    .quad 0
d_veh:    .quad 0
d_armed:  .quad 0
d_uefrip: .quad 0
d_olduef: .quad 0
d_port:   .quad 0
d_detect: .quad 0
p_api:
p_GetModuleHandleA:               .quad 0
p_LoadLibraryA:                   .quad 0
p_CreateMutexA:                   .quad 0
p_GetLastError:                   .quad 0
p_GetModuleFileNameA:             .quad 0
p_CreateProcessA:                 .quad 0
p_Sleep:                          .quad 0
p_ExitProcess:                    .quad 0
p_OutputDebugStringA:             .quad 0
p_VirtualProtect:                 .quad 0
p_SetUnhandledExceptionFilter:    .quad 0
p_RemoveVectoredExceptionHandler: .quad 0
p_FindWindowA:                    .quad 0
p_FindWindowExA:                  .quad 0
p_GetWindowTextA:                 .quad 0
p_NtQueryInformationProcess:      .quad 0
d_si:     .fill 0x68, 1, 0
d_pi:     .fill 0x18, 1, 0
d_path:   .fill 264, 1, 0
d_title:  .fill 132, 1, 0

/* ======================================================================================
   the tail: its own page, the only part of the stub still readable at the end
   ====================================================================================== */
    .p2align 12
tail:
    lea rcx, [rip + start]
    mov edx, offset PROTSIZE
    mov r8d, 1                          /* PAGE_NOACCESS */
    lea r9, [rip + t_old]
    call [rip + t_vp]
    add rsp, 0x58
    pop r15
    pop r14
    pop r13
    pop r12
    pop r11
    pop r10
    pop r9
    pop r8
    pop rdi
    pop rsi
    pop rbp
    pop rbx
    pop rdx
    pop rcx
    pop rax
    popfq
    push qword ptr [rip + t_oep]        /* the OEP */
    ret
t_oep: .quad 0
t_vp:  .quad 0
t_old: .quad 0
stub_end:

.set L2SIZE, l2_end - l2_start
.set L3SIZE, l3_end - l3_start
.set HASHDW, (hash_end - start) / 4
.set PROTSIZE, tail - start
