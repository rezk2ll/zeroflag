// Act 4, mission "Ring 0 is watching", on ringwatch.sys + ring64.exe (+ the crew tool peek64.exe).
// Everything stated here was run in the lab VM (Windows 10 22H2, test-signing on) against the loaded driver:
// targets/solutions/test_ring64.py (keygen, handle guard, debugger key, patched copies), plus two sessions in
// x64dbg inside the VM with `hide` on. The listings are the shipped, signed ringwatch.sys.
import { checkRingPatch, ringSerial } from '@/lib/checks'
import type { Mission } from '../types'

const code = (text: string) => '```\n' + text.replace(/^\n/, '').replace(/\n*$/, '\n') + '```'

export const ring0: Mission = {
  id: 'm12',
  title: 'Ring 0 is watching',
  target: 'BlinkArena 1.0 + BlinkShield (Blinksoft)',
  binary: 'ring64.exe',
  extras: ['ringwatch.sys', 'peek64.exe'],
  minutes: 120,
  xp: 1300,
  skills: ['driver reversing', 'IOCTL', 'object callbacks', 'kernel debug port'],
  brief: 'The program is a shell. The serial check sits in a kernel driver, the driver weakens every handle you open to the program, and it knows about your debugger no matter what you hide. Load it in the VM, read the driver, write the keygen, then find the half they left in ring 3.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'It ships a driver',
      lines: [
        { who: 'patchwork', text: 'BlinkArena 1.0. two files: `ring64.exe` and `ringwatch.sys`. without the .sys loaded the exe prints one line and quits.' },
        { who: 'patchwork', text: 'with it loaded: breakpoint on every compare in the exe, none of them is the serial. the exe never looks at the serial. it sends it somewhere and gets a number back.' },
        { who: 'mov_eax', text: 'it sends it down. the check is in the driver. ring 0. your debugger lives in ring 3 and cannot step one instruction of that.' },
        { who: 'patchwork', text: 'also x64dbg `hide` does nothing here. scyllahide profile, nothing. it still knows.' },
        { who: 'mov_eax', text: 'because it does not ask the process. it asks the kernel about the process. everything you ever hid was a lie told to ring 3.' },
        { who: 'kestrel', text: '@handle: the driver is a PE like any other. read it cold, write the keygen. and tell me what this thing can actually see, because every game protection since 2015 is this idea with more money.' },
      ],
    },
    {
      kind: 'read',
      title: 'Two rings',
      tldr: 'Ring 3 is where programs and your debugger live. Ring 0 is the kernel and its drivers. A driver is a PE file loaded into the kernel, and it is judged by nobody above it.',
      body: `
The CPU runs code at a privilege level. Windows uses two of them.

- **Ring 3, user mode.** Every program, every DLL, x64dbg, ScyllaHide. A process sees its own memory and asks the kernel for everything else.
- **Ring 0, kernel mode.** \`ntoskrnl.exe\` and the drivers. One shared address space, all memory of all processes, no one to ask.

All the anti-debug you beat so far was ring 3 code asking questions: read the PEB, call \`NtQueryInformationProcess\`. You sat between the question and the answer and changed the answer.

A driver does not ask. The fact you were faking, "this process has a debugger", is a field in a kernel structure. The driver reads the field.

What a driver is, as a file:

- a normal PE. \`ringwatch.sys\` has \`.text\`, \`.rdata\`, \`.data\`, \`.reloc\`. Your disassembler opens it like an exe.
- subsystem **1** (native) in the optional header, where a console program has 3.
- one import module: \`ntoskrnl.exe\`. No kernel32, no ntdll. Those are ring 3.
- an entry point called \`DriverEntry\`. Windows calls it once when the driver starts.
- a signature. 64-bit Windows loads no driver without one. That is the next step.

You cannot put a breakpoint in it with x64dbg. That takes a kernel debugger on a second machine. For a driver this small you do not need one: it is 1062 bytes of code. You read it.
`,
    },
    {
      kind: 'checklist',
      title: 'Load it (VM only)',
      intro: 'In your lab VM, never on the machine you live on. A bug in a driver is a blue screen. All commands in a console started as administrator. This is the exact sequence we ran on Windows 10 22H2.',
      items: [
        'Put `ring64.exe`, `ringwatch.sys` and `peek64.exe` in one folder in the VM. Ours is `C:\\ra`.',
        'Run `ring64.exe kestrel 11111111-22222222`. It prints “BlinkShield is not running. BlinkArena cannot start without it.”',
        'Try the driver as Windows is: `sc create BlinkShield type= kernel start= demand binPath= C:\\ra\\ringwatch.sys` then `sc start BlinkShield`. It fails with error 577, “Windows cannot verify the digital signature for this file.”',
        'The file is signed, with a certificate nobody trusts. Windows has a switch for that: `bcdedit /set testsigning on`, then restart the VM. A real restart: until then the switch is only written down, not active.',
        'After the restart `sc start BlinkShield` says `STATE : 4 RUNNING`. No certificate to install, test mode takes any signature. (If `bcdedit` refuses, the VM has Secure Boot on. Ours does not, so that path is not one we walked.)',
        'Run `ring64.exe kestrel 11111111-22222222` again. Now: “Protected by BlinkShield, process N.”, a shield report, “Wrong serial.”',
        'When you are done with the mission: `sc stop BlinkShield`, `sc delete BlinkShield`, `bcdedit /set testsigning off`, restart.',
      ],
    },
    {
      kind: 'read',
      title: 'DriverEntry',
      tldr: 'It makes a device with a name ring 3 can open, fills a table of handlers, and registers a callback on process handles. The handler at slot E is the one that takes orders.',
      body: `
Entry point \`180001000\`. RCX is the driver object Windows made for it; the code keeps it in RSI.

${code(`
180001049  call IoCreateDevice            ; name: \\Device\\BlinkShield, type 22
18000105F  call IoCreateSymbolicLink      ; \\DosDevices\\BlinkShield -> \\Device\\BlinkShield
18000106D  lea rax, [180001140]
180001074  mov [rsi+70], rax
180001078  mov [rsi+80], rax
18000107F  lea rax, [180001170]
180001086  mov [rsi+E0], rax
18000108D  lea rax, [1800012A0]
180001094  mov [rsi+68], rax
180001098  mov rax, [PsProcessType]
...
1800010BA  lea rcx, [180001300]           ; the callback
1800010F5  call ObRegisterCallbacks
`)}

**The device.** A driver that wants to talk to programs creates a device object and gives it a second name under \`\\DosDevices\`. That second name is what ring 3 opens: \`CreateFile("\\\\.\\BlinkShield")\`. You find exactly that string in \`ring64.exe\`. Both names sit in the driver as UTF-16 text, so a string search for plain ASCII misses them.

**The table.** At offset 70 of the driver object begins \`MajorFunction\`: 28 slots of 8 bytes, one handler per kind of request. Slot 0 is "someone opened the device", slot 2 "someone closed it", slot E (14) is \`IRP_MJ_DEVICE_CONTROL\`: someone called \`DeviceIoControl\`. Offset 68, just in front, is the unload routine.

So from four \`mov\` instructions:

- \`180001140\` handles open and close. It is a dozen instructions that say "fine".
- \`180001170\` handles \`DeviceIoControl\`. Every order from ring 3 arrives here.
- \`1800012A0\` runs on \`sc stop\`.

**The callback.** \`ObRegisterCallbacks\` asks the kernel to call \`180001300\` every time anyone creates or duplicates a handle to a process. That is the guard. You get to it after the dispatcher.

This is the map of every driver you will ever open: find \`DriverEntry\`, find the write to \`+E0\`, and you have the door.
`,
    },
    {
      kind: 'hex',
      title: 'Slots',
      intro: 'From the listing. All answers in hex.',
      rounds: [
        { ask: '`MajorFunction` starts at offset 70, 8 bytes a slot. Which slot is offset `E0`?', answer: 'E', hint: '(E0 - 70) / 8.' },
        { ask: 'Which slot is offset `80`, the second place the small handler goes?', answer: '2', hint: '(80 - 70) / 8. Slot 2 is close, slot 0 is create.' },
        { ask: 'A driver wants a handler for `IRP_MJ_READ`, slot 3. Which offset of the driver object does it write?', answer: '88', hint: '70 + 3 * 8.' },
        { ask: 'The address of the handler that receives `DeviceIoControl`?', answer: '180001170', hint: 'The one written to `[rsi+E0]`.' },
      ],
      win: 'Any driver, same sum. The slot numbers are fixed by Windows; the offset 70 is fixed by the layout of the driver object on x64.',
    },
    {
      kind: 'read',
      title: 'The dispatcher',
      tldr: 'A request arrives as an IRP. The control code picks the order: 222000 register me, 222004 check this serial, 222008 report.',
      body: `
A request to a driver is a structure called an IRP. The handler gets it in RDX.

${code(`
180001181  mov rsi, rdx                   ; the IRP
180001184  mov rdi, [rdx+18]              ; the buffer, shared by input and output
180001188  mov rax, [rdx+B8]              ; this driver's part of the request
18000118F  mov ecx, [rax+18]              ; the control code
180001192  mov r14d, [rax+8]              ; output size
180001196  cmp ecx, 222008
18000119C  je  180001234
1800011A2  cmp ecx, 222004
1800011A8  je  1800011E6
1800011AA  cmp ecx, 222000
1800011B0  jne 180001269
`)}

Three codes, and \`ring64.exe\` sends exactly these three, in this order: \`mov edx, 222000\`, \`222004\`, \`222008\` in front of its three \`DeviceIoControl\` calls.

A control code is four fields packed in 32 bits:

${code(`
bits 31..16   device type     22 = "unknown device", what everyone uses
bits 15..14   access needed   0 = any
bits 13..2    function        800 and up are free for the vendor
bits  1..0    method          0 = buffered: the kernel copies the data in and out
`)}

\`222000\` is type 22, function 800, method 0. \`222004\` is function 801. Method 0 is why one pointer at \`[rdx+18]\` serves both directions: the kernel copied the caller's input into a kernel buffer, and copies it back out afterwards.

**222000, register.**

${code(`
1800011B6  call IoGetCurrentProcess
1800011C2  call ObfReferenceObject
1800011C8  xchg [180004058], rdi
`)}

The process that sent the request becomes the protected one. \`180004058\` holds a pointer to its EPROCESS, the kernel's record of a process. Remember that address, everything else reads it.

**222004, check.**

${code(`
1800011EB  cmp qword [180004058], 0       ; nobody registered: refuse
1800011F5  mov r15d, [rax+10]             ; input size
1800011F9  call IoGetCurrentProcess
1800011FF  cmp rax, [180004058]           ; only the protected process may ask
180001209  cmp r15d, 28                   ; input must be 28 bytes
180001212  cmp r14d, 4                    ; room for 4 bytes of answer
180001224  call 180001360                 ; the check
180001229  mov [rdi], eax                 ; the verdict goes back up
`)}

28 hex is 40 bytes: 32 for the name, 4 and 4 for the two halves of the serial. The answer is one number. \`180001360\` is where the serial is judged.

**222008, report.** Hands back two numbers: a counter at \`180004060\`, and the result of \`PsIsProcessBeingDebugged\` on the protected process. That is the "Shield report" line. Blinksoft left a status window into their own driver. Use it.
`,
    },
    {
      kind: 'hex',
      title: 'Control codes',
      intro: 'Decode by hand: code = type shl 16, access shl 14, function shl 2, method.',
      rounds: [
        { ask: 'The function number in `222008`?', answer: '802', hint: 'Low 16 bits are 2008. Shift right by 2.' },
        { ask: 'A driver uses type 22, function 900, method 0, any access. Its control code?', answer: '222400', hint: '900 shl 2 = 2400. Type 22 goes on top.' },
        { ask: 'How many bytes of input does the check demand? (the constant at `180001209`)', answer: '28', hint: '`cmp r15d, 28`. In decimal that is 40.' },
        { ask: 'The address of the variable that holds the protected process?', answer: '180004058', hint: 'Written by the `xchg` in the register branch.' },
      ],
      win: 'In a real driver the switch has forty cases instead of three. You find the interesting one the same way: by what the program sends before the thing you care about happens.',
    },
    {
      kind: 'read',
      title: 'The handle guard',
      tldr: 'To touch another process you need a handle with rights. The callback runs on every handle to the protected process and removes the rights that matter before the handle exists.',
      body: `
Everything a tool does to another process starts with \`OpenProcess(rights, pid)\`. Reading memory needs the right \`VM_READ\`. Writing, \`VM_WRITE\`. A debugger attaching, a DLL injector making a thread: each needs its bit in the handle's access mask.

\`ObRegisterCallbacks\` puts the driver in front of that. The callback sees each request before the handle is made, and may lower what was asked for.

${code(`
18000130C  mov rsi, [180004058]           ; the protected process
180001313  test rsi, rsi
180001316  je  180001350                  ; nobody registered: leave
180001318  cmp [rdx+8], rsi               ; is the handle to that process?
18000131C  jne 180001350
18000131E  test byte [rdx+4], 1           ; requested by the kernel itself?
180001322  jne 180001350
180001327  call IoGetCurrentProcess
18000132D  cmp rax, rsi                   ; the process opening itself?
180001330  je  180001350
180001332  mov rax, [rdi+20]
180001336  mov ecx, [rax]                 ; the rights asked for
180001338  test ecx, 83A
18000133E  je  180001350
180001340  and ecx, FFFFF7C5              ; take them away
180001346  mov [rax], ecx
180001348  lock add dword [180004060], 1  ; count it
180001350  xor eax, eax                   ; "go ahead"
`)}

The mask \`83A\`, bit by bit:

- \`2\` create a thread in it
- \`8\` change its memory layout or protection
- \`10\` read its memory
- \`20\` write its memory
- \`800\` suspend and resume, which attaching a debugger also needs

The callback never says no. The open succeeds and returns a handle; the handle is just worth nothing. A tool that only checks whether \`OpenProcess\` worked sees no problem until its first read comes back with error 5, access denied.

Three ways out of the callback are written right there, and each is a statement about what the guard does not cover:

- handles to any other process
- requests from kernel code
- the protected process opening itself

And one more that is not in the code at all: the callback runs when a handle is **made**. It knows nothing about handles that already exist.
`,
    },
    {
      kind: 'checklist',
      title: 'Poke it',
      intro: '`peek64.exe` is ours: it opens a process and reads the first two bytes of its image, which are `MZ`. Driver running. The third argument `wait` makes `ring64.exe` pause after registering until you press Enter.',
      items: [
        'Console 1: `ring64.exe kestrel 11111111-22222222 wait`. Note the process number it prints.',
        'Console 2: `peek64.exe N` with that number. Result: “fresh handle: read failed, error 5”. The open worked. The read did not.',
        'Console 2: `peek64.exe attach N`. Result: “attach failed, error 5”. You cannot attach a debugger to it either.',
        'Console 1: press Enter. The shield report counts the handles it weakened: every attempt from console 2 is in that number.',
        'Now `peek64.exe run ring64.exe kestrel 11111111-22222222 wait`. peek64 starts the program itself, so it holds a handle from before the program registered. Result: “handle from birth: read MZ”, then “fresh handle: read failed, error 5”.',
        'For contrast, any unprotected process: `peek64.exe attach` on the number of a spare `cmd.exe` says “attach worked”.',
      ],
    },
    {
      kind: 'quiz',
      title: 'What gets through',
      question: 'BlinkArena is running and registered. Which of these still reads its memory, with the driver exactly as it is?',
      options: [
        'Calling `OpenProcess` again and again until one handle comes back whole',
        'The handle its parent got from `CreateProcess`, before the program registered',
        'Attaching x64dbg to it and reading through the debugger',
        'Clearing `BeingDebugged` in its PEB first',
      ],
      answer: 1,
      explain: 'The callback runs when a handle is created or duplicated. The parent’s handle was created before `222000` arrived, with full rights, and nothing takes them back: peek64 `run` read `MZ` through it. Every later open is cut down, attaching fails with error 5, and the PEB has nothing to do with handles. This is why x64dbg still works when it starts the program itself: it is the parent.',
    },
    {
      kind: 'read',
      title: 'It sees the debugger',
      tldr: 'Start the program under x64dbg and debugging works. But the driver reads the debug port from the kernel’s own record, hide changes nothing, and the key for the serial is a different one.',
      body: `
The handle guard does not stop a debugger that starts the program. So Blinksoft added the second thing. First lines of the check:

${code(`
18000136E  mov rcx, [180004058]           ; the protected process
180001375  call PsIsProcessBeingDebugged
18000137B  test al, al
18000137D  mov eax, 30C0FFEE
180001382  mov ecx, E3709FEE
180001387  cmove ecx, eax                 ; no debugger: ECX = 30C0FFEE
`)}

\`PsIsProcessBeingDebugged\` looks at one field of the EPROCESS: the debug port. When a debugger starts or attaches to a process, the kernel creates a debug object and stores a pointer to it there. That pointer is how debug events reach your debugger at all. No pointer, no debugging.

Now compare with what you have hidden so far:

- \`BeingDebugged\` in the PEB: a byte in the process's own memory. A courtesy copy.
- \`NtQueryInformationProcess\`, class 7: a ring 3 function that asks the kernel for this same field. You changed its answer on the way back.

The driver takes neither road. It is already in the kernel and reads the field. There is nothing between the question and the answer for you to stand in.

Same trick as "Debugger detected", then: no message, no exit. Under a debugger the key is \`E3709FEE\` instead of \`30C0FFEE\`, and the right serial is simply wrong.

We ran it in x64dbg inside the VM, name \`kestrel\`, with \`hide\` typed at the entry point and a breakpoint at \`140001228\` in \`ring64.exe\`, where the verdict is compared:

- serial \`DFFB0D6D-CD2C0760\`, the right one: the verdict at \`[rbp-8]\` is \`0BADC0DE\`.
- serial \`0C4B6D6D-AFF96760\`, made with the debugger key: \`600DC0DE\`.
- on the first run we also read the PEB byte, 0, and the driver’s report field: debugger seen.

So when you fish under a debugger here, you are fishing in the wrong pond, and you now know by exactly how much.
`,
    },
    {
      kind: 'read',
      title: 'The check',
      tldr: 'A 32-bit hash of the name, then two compares against the key. All of it readable, none of it steppable.',
      body: `
RSI points at the 40 bytes from ring 3: name at 0, first half at \`+20\`, second half at \`+24\`. ECX is the key from the last step. The compiler unrolled the loop two letters per round; this is one letter:

${code(`
18000138A  mov r8d, 52494E47              ; h
...
1800013A0  movzx eax, byte [rsi+rdx]      ; next letter
1800013A4  test eax, eax
1800013A6  je  1800013EE                  ; end of name
1800013A8  add r8d, eax                   ; h = h + letter
1800013AB  imul eax, r8d, 1000193         ; h = h * 01000193
1800013B2  mov r8d, eax
1800013B5  shr r8d, F
1800013B9  xor r8d, eax                   ; h = h xor (h shr 15)
...
1800013DD  cmp rdx, 20                    ; at most 32 letters
`)}

Then the verdict. RDX is the number of letters:

${code(`
1800013EE  mov eax, 0BADC0DE
1800013F3  cmp rdx, 3                     ; under three letters: bad
1800013F7  jb  18000141F
1800013F9  mov r9d, r8d
1800013FC  xor r9d, ecx                   ; h xor key
180001404  cmp [rsi+20], r9d              ; first half
180001408  jne 18000141F
18000140A  rol r8d, 9
18000140E  imul edx, ecx                  ; letters * key
180001411  add edx, r8d
180001414  cmp [rsi+24], edx              ; second half
180001417  mov ecx, 600DC0DE
18000141C  cmove eax, ecx
`)}

In plain words:

- \`h\` starts at \`52494E47\`. Per letter: add it, multiply by \`01000193\`, xor with itself shifted right 15. Cut to 32 bits after the multiply.
- letters go in as they are. \`kestrel\` and \`KESTREL\` get different serials.
- first half: \`h xor 30C0FFEE\`.
- second half: \`rol(h, 9) + 30C0FFEE * letters\`, cut to 32 bits.

You cannot set a breakpoint on \`180001404\` and read R9. That was the whole point of putting it down there. You do not need to: the listing is the algorithm.
`,
    },
    {
      kind: 'serial',
      title: 'Keygen',
      intro: 'Write it from the listing. Test each serial in a plain console in the VM, driver running, no debugger: `ring64.exe NAME SERIAL`.',
      names: ['offby1', 'mov_eax', 'nfo'],
      serialFor: (name: string) => ringSerial(name),
      ignoreCase: true,
      hints: [
        'For `kestrel` the serial is `DFFB0D6D-CD2C0760`.',
        'Order inside the loop: add the letter, multiply, then xor with the shifted value. The shift is a logical one: no sign bit comes in from the left.',
        'Second half: rotate `h` left by 9 (not shift), then add key times the number of letters. In Python: `((h << 9) | (h >> 23)) & 0xFFFFFFFF`.',
        'If your serial only works under x64dbg, you used `E3709FEE`. That is the key for people who are being watched.',
      ],
      win: 'Registered, by a check you never saw run. kestrel: “keygen for a ring 0 check, written from a listing. put that in the nfo.”',
    },
    {
      kind: 'read',
      title: 'The weak half',
      tldr: 'The verdict is computed in ring 0 and then handed to ring 3 to act on. Whatever ring 3 decides, ring 3 can be made to decide otherwise.',
      body: `
Go back up. The driver wrote one number into the buffer: \`600DC0DE\` or \`0BADC0DE\`. Here is what \`ring64.exe\` does with it:

${code(`
140001195  call DeviceIoControl           ; 222004
...
140001228  cmp dword [rbp-8], 600DC0DE
14000122F  jne 140001289                  ; "Wrong serial."
140001231  mov rdx, [rsi+8]
140001235  lea rcx, ["Registered to %s. Thank you."]
`)}

A kernel driver, a signature, a handle guard, a debug port check. And at the end of the chain, a \`jne\` in a ring 3 exe on disk, with no check on the file.

The driver protects the running process. Nobody protects the file before it runs.

This is the real lesson about every driver-backed protection: the kernel half is only as strong as what the user half does with the answer. If the answer is "yes or no", the program can be told "yes". Strong designs do not send a verdict up. They send something the program cannot work without: a decryption key, the next piece of code. You met that idea in "Denuvo-style: bound to the machine".

File offset of the \`jne\`: \`62F\`. Bytes there: \`75 58\`.
`,
    },
    {
      kind: 'upload',
      title: 'Patch ring 3',
      intro: 'Make `ring64.exe` register with any serial. Leave the compare, kill the jump. Then run it in the VM with the driver loaded and `11111111-22222222`.',
      accept: '.exe',
      check: checkRingPatch,
      hints: [
        'File offset `62F`, two bytes: `75 58`.',
        '`90 90` removes the jump. `75 00` keeps it and makes it jump to the next instruction.',
        'It still needs the driver loaded: registering and the check call both have to succeed before the program gets to this compare.',
      ],
      win: 'It registers with any serial, driver and all. Two bytes in ring 3 against a thousand in ring 0. patchwork: “so the bouncer is real and the door behind him is open.”',
    },
    {
      kind: 'read',
      title: 'What you have now',
      tldr: 'How a driver is laid out, how ring 3 talks to it, what it can see that you cannot fake, and where such a design leaks.',
      body: `
What you did, on a real loaded driver:

- found the door: \`DriverEntry\`, the write to \`+E0\`, the control codes
- read an object callback and named every right it removes
- showed with a tool that an open succeeds and the read fails
- found the handle the guard never sees
- watched \`hide\` do nothing, and measured the difference in the key
- wrote a keygen for code you could not step
- beat the whole thing with two bytes in the half that runs in ring 3

**What BlinkShield does not do, and the big ones do.** This part is from public write-ups on commercial anti-cheat drivers, not from anything we ran:

- they load at boot, before any game, so nobody holds an older handle
- they walk existing handle tables and cut rights from handles already made
- they register for thread handles, process creation and image loads too
- they check the user half: hashes of the game's code, from the kernel
- they refuse to run with test mode on, which is one reason your lab is a VM

**What stays true anyway.** A driver sees more than you. It does not think more than you. It is a PE file with an entry point and a table at offset 70, and you can read it.

Clean up the VM: \`sc stop BlinkShield\`, \`sc delete BlinkShield\`, \`bcdedit /set testsigning off\`, restart.
`,
    },
  ],
}
