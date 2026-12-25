import{n as e}from"./checks-BbUFMypo.js";var t=`// antidebug64.exe, mission "Debugger detected": the whole stealth routine as one x64dbg script.
// Start it at the entry point (1400017E0), command line: kestrel 11111111-22222222
// It stops at the compare and logs the right serial. Pad each half to 8 digits: the log drops leading zeros.
// Stopped halfway? Then buff and class still exist and "var" fails: type vardel buff and vardel class first.
hide                                // PEB: BeingDebugged, NtGlobalFlag, the two heap flag fields
bp NtQueryInformationProcess
bp NtSetInformationThread
bp 14000113e                        // the compare. Software breakpoint: a hardware one would be seen

var buff                            // where the kernel puts its answer
var class                           // which question was asked

next:
	run
	cmp cip, 14000113e
	je done
	cmp cip, NtSetInformationThread
	je handleNtSetInformationThread
	cmp cip, NtQueryInformationProcess
	jne next                        // any other stop is not ours

	mov class, rdx
	mov buff, r8                    // R8 is only good on the way in
	rtr                             // let the kernel answer

handleNtQueryInformationProcess:
	cmp class, 7
	je handleClass7
	cmp class, 0x1e
	je handleClass1E
	cmp class, 0x1f
	je handleClass1F
	jmp next                        // a class nobody cares about: leave the answer alone

handleClass7:                       // ProcessDebugPort: say 0
	memset buff, 0, 8
	jmp next
handleClass1E:                      // ProcessDebugObjectHandle: no handle, STATUS_PORT_NOT_SET
	memset buff, 0, 8
	mov rax, 0xc0000353
	jmp next
handleClass1F:                      // ProcessDebugFlags: say 1
	memset buff, 0, 4
	memset buff, 1, 1
	jmp next

handleNtSetInformationThread:
	cmp rdx, 0x11                   // ThreadHideFromDebugger: return 0 without doing it
	jne next
	mov rax, 0
	mov cip, [csp]
	mov csp, csp+8
	jmp next

done:
log "serial: {x:edx}-{x:ecx}"
vardel buff                         // so the script can run again in this session
vardel class
ret
`,n=e=>"```\n"+e.replace(/^\n/,``).replace(/\n*$/,`
`)+"```",r={id:`s02`,title:`Debugger detected`,target:`BlinkTimer 1.2 (Blinksoft)`,binary:`antidebug64.exe`,minutes:75,xp:500,skills:[`anti-debug`,`PEB`,`NtQueryInformationProcess`,`hidden threads`,`timing`],brief:`One check that shouts and seven that stay quiet. The quiet ones do not stop you: they make the program lie to you while you watch. Find all eight and go invisible.`,status:`playable`,steps:[{kind:`chat`,title:`It works on my box`,lines:[{who:`patchwork`,text:"BlinkTimer 1.2. it had a debugger check, i killed it. fished the serial for kestrel straight out of the compare. `12001040-7F093173`."},{who:`kestrel`,text:`typed it in. “Wrong serial.”`},{who:`patchwork`,text:`impossible. i watched the program compare against exactly that.`},{who:`mov_eax`,text:`you watched it under a debugger. it knew. the check you killed is the one they wanted you to find.`},{who:`mov_eax`,text:`the others say nothing. each one that notices you bends the key a little. so the program you debug computes a different serial than the program kestrel runs.`},{who:`kestrel`,text:`@handle: find every way it sees us. i want a serial that works when nobody is watching.`}]},{kind:`read`,title:`Loud and quiet`,tldr:`A loud check tells you where it is. A quiet one changes the result and lets you carry on with wrong data.`,body:`
A program can ask “am I being debugged?” in dozens of ways. What it does with the answer matters more than how it asks.

**Loud:** a message and an exit. Annoying for one minute. The message leads you straight to the check.

**Quiet:** no message. The answer is mixed into something the program needs later: a key, a table, a pointer. Clean run, right value. Debugged run, wrong value. Everything you read in the debugger is then true for the debugged run only.

BlinkTimer keeps one number, the **key**, at \`140015000\`. It starts as \`B11C50F7\`. Seven quiet checks each fold what they saw into it, built so that a clean answer changes nothing:

${n(`
key ^= (NtGlobalFlag & 70) * 01010101        ; clean: flag is 0, so nothing changes
key += ForceFlags * 9E3779B1                 ; clean: 0
key ^= rol(DebugPort, 7)                     ; clean: 0
   ...
`)}

No branch, no “if debugger”. Nothing to NOP. Then the right serial is computed from the name **and the key**.

The eight checks, in the order they run:

- **0, loud:** \`IsDebuggerPresent\`
- **1:** \`NtGlobalFlag\` in the PEB
- **2:** the flags of the process heap
- **3, 4, 5:** three questions to the kernel through \`NtQueryInformationProcess\`
- **6:** a stopwatch around the name hash
- **7:** the hardware breakpoint registers
- **8:** not a check. The thread hides itself from the debugger.
`},{kind:`checklist`,title:`Set up`,intro:`A console program: name and serial on the command line.`,items:["I downloaded `antidebug64.exe` into `C:\\ra`","In a normal console: `antidebug64.exe kestrel 11111111-22222222` says `Wrong serial.`",'In x64dbg I loaded it with `init "C:\\ra\\antidebug64.exe", "kestrel 11111111-22222222", "C:\\ra"` and pressed F9 until I stood at the entry point `1400017E0`',"I pressed F9 once more. The program printed `A debugger is running. Close it and start BlinkTimer again.` and ended"]},{kind:`read`,title:`Check 0: the flag everybody knows`,tldr:`IsDebuggerPresent reads one byte: offset 2 of the PEB. Three more fields in the same block give you away too.`,body:`
The loud one is at the top of \`main\`:

${n(`
140001022  call qword ptr [IsDebuggerPresent]
140001028  test eax, eax
14000102A  je   140001042                    ; 0: carry on
14000102C  lea  rcx, "A debugger is running..."
`)}

\`IsDebuggerPresent\` does not ask anybody. It returns one byte from the **PEB**, the Process Environment Block: a structure in the process's own memory where Windows keeps facts about it. The byte at offset 2 is \`BeingDebugged\`. Windows sets it to 1 when a debugger attaches.

It lives in your process, so you can simply overwrite it. x64dbg knows where the PEB is: \`peb()\`.

Restart, go to the entry point, and look before you touch anything:

${n(`
log "{x:byte:[peb()+2]} {x:dword:[peb()+BC]} {x:dword:[[peb()+30]+74]}"
`)}

Three values. The first is \`BeingDebugged\`. The other two are checks 1 and 2, and no API reads them for the program. It reads them itself:

${n(`
140001164  mov rax, qword ptr gs:[60]        ; the PEB: GS points at the thread block, +60 holds the PEB address
14000116D  mov ecx, dword ptr [rax+BC]       ; NtGlobalFlag
140001173  mov rax, qword ptr [rax+30]       ; the process heap
14000117A  imul eax, dword ptr [rax+74], ... ; the heap's ForceFlags
`)}

- **NtGlobalFlag** (PEB + \`BC\`). When a debugger **creates** a process, Windows switches on three heap-checking options for it. They show up here as the bits \`70\`.
- **ForceFlags** (heap + \`74\`). Because of those options, the heap itself is created in debug mode, and says so in its header. A normal heap has 0 here.

A breakpoint on \`IsDebuggerPresent\` would never have shown you these two. \`gs:[60]\` in a program's own code is the thing to look for.

One command fixes all three, and the heap's \`Flags\` field next to them:

${n(`
hide
`)}

Run the \`log\` line again after it to see what changed.
`},{kind:`hex`,title:`What the PEB says about you`,intro:"From your `log` line at the entry point, before `hide`.",rounds:[{ask:"`BeingDebugged`, the byte at PEB + 2?",answer:`1`,hint:`First value of the log line.`},{ask:"`NtGlobalFlag`, the dword at PEB + BC?",answer:`70`,hint:`Second value. Three bits: 10, 20 and 40.`},{ask:"The heap’s `ForceFlags`?",answer:`40000060`,hint:"Third value. After `hide` it is 0."},{ask:"After `hide`: what is `NtGlobalFlag` now?",answer:`0`,hint:`Run the same log line again.`}],win:`Four fields, all in memory you own. This family of checks is the weakest: whoever can write to the process can make them say anything.`},{kind:`read`,title:`Check 8 first: the thread goes dark`,tldr:`One call makes Windows stop reporting this thread to the debugger. Your next breakpoint then kills the program.`,body:`
With \`hide\` done, do what patchwork did: put a breakpoint on the compare and run.

${n(`
bp 14000113E
`)}

F9. No stop. The program is gone, and the Log says it ended with exit code \`80000003\`.

\`80000003\` is the code of a breakpoint exception. Your breakpoint **was** hit. Nobody was told.

Just before the compare the program calls this:

${n(`
1400013EA  call qword ptr [GetCurrentThread]
1400013F3  mov  edx, 11
   ...     NtSetInformationThread(thread, 11, 0, 0)
`)}

Information class \`11\` is **ThreadHideFromDebugger**. After that call, Windows no longer sends the debugger any event from this thread. A breakpoint is an event: an exception that the debugger is supposed to catch. With nobody catching it, it goes to the program, the program has no handler, and Windows ends it.

The setting cannot be taken back. So the call must not happen. Restart, go to the entry point, \`hide\`, then:

${n(`
bp NtSetInformationThread
`)}

F9. You stop at the first instruction of the function inside ntdll. RDX holds the class. Return to the caller without running the function:

${n(`
mov rax, 0
mov cip, [csp]
mov csp, csp+8
`)}

That is a \`ret\` done by hand: put the result 0 (success) in RAX, take the return address from the stack, drop it from the stack. \`cip\` and \`csp\` are x64dbg's names for the instruction and stack pointer.

Now \`bp 14000113E\` and F9 stops where you wanted. At this instruction the right serial is in two registers: first half in **EDX**, second half in **ECX**.
`},{kind:`hex`,title:`The serial patchwork saw`,intro:"Session so far: `hide`, the thread call skipped, stopped at `14000113E`. Name `kestrel`.",rounds:[{ask:`What exit code did the program end with when your breakpoint was hit in the dark?`,answer:`80000003`,hint:`The Log tab: “Process stopped with exit code …”.`},{ask:"Where does the `NtSetInformationThread` call return to? (the value on top of the stack when you stop in it)",answer:`140001123`,hint:'At the stop, look at the first entry of the stack panel, or `log "{p:[csp]}"`.'},{ask:"At `14000113E`: EDX, the first half of the “right” serial?",answer:`12001040`,hint:"If you see `6103C230` you have already fixed more than this step asks. If you see `692C310E`, `hide` did not run."},{ask:"The key the program used: the dword at `140015000`?",answer:`8925D11E`,hint:'`log "{x:dword:[140015000]}"`. It started as B11C50F7.'}],win:"`12001040-7F093173`. That is the serial kestrel typed, and outside the debugger it is wrong. The key is no longer B11C50F7: three checks are still talking."},{kind:`read`,title:`Checks 3, 4, 5: asking the kernel`,tldr:`The kernel knows a debugger is attached and you cannot edit the kernel. But the answer has to come back through user mode, and there you can change it.`,body:`
The PEB fields are copies. The truth sits in the kernel: the process object has a **debug port**, and it is set while a debugger is attached. A program can ask about it with \`NtQueryInformationProcess(process, class, buffer, size, 0)\`, where the class number says what you want to know.

BlinkTimer asks three times:

- **class 7, ProcessDebugPort.** Answer: \`FFFFFFFFFFFFFFFF\` when debugged, 0 when not. This is what \`CheckRemoteDebuggerPresent\` uses inside.
- **class 1E, ProcessDebugObjectHandle.** Debugged: the call succeeds (returns 0) and gives a handle to the debug object. Not debugged: it fails with \`C0000353\`, STATUS_PORT_NOT_SET. Here the **return value** is the tell, not the buffer.
- **class 1F, ProcessDebugFlags.** Backwards on purpose: **0** when debugged, **1** when not.

\`hide\` does nothing about these. You cannot change what the kernel knows from a user-mode debugger. But the program only gets the answer after the function returns, and by then the answer is a few bytes in the program's memory and a number in RAX.

So: stop at the function, note the class (RDX) and the buffer (R8), let it run to its return, then rewrite the answer.

${n(`
bp NtQueryInformationProcess
`)}

Once, before the first stop, make a variable to keep the buffer address in. A variable stays until you close x64dbg, and a second \`var buf\` is refused:

${n(`
var buf
`)}

Then at each stop:

${n(`
log "class {x:rdx}"
mov buf, r8
rtr
`)}

R8 is only good at the first instruction: the function uses the register for its own work, so the address has to be noted on the way in. \`rtr\` runs to the function's \`ret\`. Now fix what this class needs:

${n(`
class 7:    memset buf, 0, 8
class 1E:   memset buf, 0, 8      and      mov rax, C0000353
class 1F:   memset buf, 0, 4      then     memset buf, 1, 1
`)}

\`memset address, byte, count\` fills memory. For class \`1F\` the buffer is only 4 bytes: do not write 8 there, the saved RSI sits right behind it.

Doing that by hand, three times per run, on every restart, gets old. This is where you start scripting the debugger. The whole routine of this mission as one x64dbg script (Script tab, right-click, **Load Script**, then Space to run):

${n(t)}

Read it once from top to bottom. It contains nothing you have not done by hand.
`},{kind:`quiz`,title:`Why hide was not enough`,question:"`hide` cleared four fields in the PEB and the heap, and the program still computed a wrong key. Why can a debugger command not fix `ProcessDebugPort` the same way?",options:[`The debug port is a field of the process object in kernel memory. A user-mode debugger cannot write there. It can only change the answer after it has been copied back to the program`,`Because the debug port is encrypted`,`Because x64dbg forgot to implement it`,`Because the program reads it before the entry point`],answer:0,explain:`PEB and heap live in the process, so they can be edited in place, once. Kernel answers have to be forged on the way back, every time they are asked for. That is why anti-anti-debug tools hook the query functions.`},{kind:`read`,title:`Checks 6 and 7: the ones that watch how you work`,tldr:`A stopwatch punishes you for stopping in the wrong place. A look at the debug registers punishes hardware breakpoints. Both are beaten by where and how you break.`,body:`
The last two do not ask Windows whether a debugger exists. They look for the **traces of using one**.

**The stopwatch.** The name hash is wrapped in two calls to \`QueryPerformanceCounter\`:

${n(`
14000128D  call qword ptr [QueryPerformanceCounter]     ; start
   ...     the hash: 64 rounds per letter
140001314  call qword ptr [QueryPerformanceCounter]     ; stop
   ...     milliseconds / 200, times C2B2AE35, added to the key
`)}

The hash takes a few microseconds. A human who single-steps through it, or just sits on a breakpoint inside it for a moment, takes far longer than the 200 milliseconds allowed. Every fifth of a second adds one penalty to the key.

The hash is exactly the code you would want to step through. That is why the stopwatch is there and not somewhere boring.

How to live with it: **do not stop between the two calls.** Break before \`14000128D\` or after \`140001314\`. If you must step through the hash, do it in one session to learn the algorithm, and fish the serial in another.

**The debug registers.** A hardware breakpoint is not a byte in the code. The address goes into one of four CPU registers, DR0 to DR3, and those belong to the thread. A thread can read its own:

${n(`
140001395  mov  dword ptr [rbp-30], 100010               ; CONTEXT_DEBUG_REGISTERS
1400013A8  call qword ptr [GetThreadContext]
   ...     Dr0 ^ Dr1 ^ Dr2 ^ Dr3, times 85EBCA6B, xored into the key
`)}

No hardware breakpoint set: all four are 0, nothing happens. One set anywhere: the key is wrong.

You have been told that hardware breakpoints are the invisible kind, because they do not change the code. That holds against checksums. It does not hold against a program that reads the registers. This program has no checksum, so here the plain software breakpoint is the invisible one. Which kind is safe depends on which check is present, and a serious protection has both.

Try it: run the script once as it is, and once with \`bp 14000113e\` replaced by \`bph 14000113e, x\`.
`},{kind:`hex`,title:`Invisible`,intro:"Name `kestrel`. Run the script from the entry point.",rounds:[{ask:`With the script as it is: the first half of the serial it logs?`,answer:`6103C230`,hint:"The Log shows `serial: 6103C230-…`. If you get `12001040`, the three kernel fixes did not run."},{ask:`The second half, as the program wants it?`,answer:`02D73E3C`,hint:`The log prints seven digits: it drops leading zeros. A half is always eight.`},{ask:"With a hardware breakpoint on `14000113E` instead of the software one: the first half?",answer:`7942179F`,hint:"Change `bp 14000113e` to `bph 14000113e, x` in the script, restart and run it again."}],win:"Outside the debugger: `antidebug64.exe kestrel 6103C230-02D73E3C` says `Registered to kestrel. Thank you.` The debugged program and the real one finally agree."},{kind:`serial`,title:`Fish three more`,intro:"Same routine, other names: change the name in the `init` line, run to the entry point, run the script, read the serial. Check each one in a normal console before you paste it.",names:[`offby1`,`mov_eax`,`nfo`],serialFor:e,ignoreCase:!0,hints:["Format `XXXXXXXX-XXXXXXXX`, eight digits each side. The script logs the two halves without leading zeros: pad each one to eight digits.","A serial that the program accepts under the debugger and refuses in a console means one check still fires. The key at `140015000` must still be `B11C50F7` at the compare.","For `offby1` the first half is `01A30AD5`."],win:`Three for three. kestrel: “nfo goes out tonight. and patchwork tests in a console from now on.”`},{kind:`read`,title:`What you can do now`,tldr:`Know the four families, fix them at the right layer, and never trust a value you only saw under a debugger.`,body:"\nThe four families, and where each is beaten:\n\n- **Flags in your own memory** (BeingDebugged, NtGlobalFlag, heap flags). Overwrite them once. `hide`.\n- **Questions to the kernel** (`NtQueryInformationProcess` and friends). Forge the answer on the way back, every time.\n- **Traces of your work** (time, debug registers, changed code bytes). Change how you work, or forge the clock and the context.\n- **Cutting the debugger off** (`ThreadHideFromDebugger`). Stop the call before it happens.\n\nAnd the rule that cost patchwork a release: **a value read under a debugger is a claim, not a fact.** Check it on a clean run.\n\n**The tool that does all of this for you** is ScyllaHide, a plugin for x64dbg. It injects a library into the debugged program and hooks the functions you just handled by hand. Its options carry the same names: `PebBeingDebugged`, `PebNtGlobalFlag`, `PebHeapFlags`, `NtQueryInformationProcessHook`, `NtSetInformationThreadHook`, `NtGetContextThreadHook` for the debug registers, `NtQueryPerformanceCounterHook` and `GetTickCountHook` for the clocks. It ships with ready profiles for VMProtect, Themida and Obsidium. Now you know what each checkbox does, and what to look for when a program gets past it. It works in user mode, like you did, so it has the same limit: a check that never goes through a function it hooks is not seen.\n\n**Two routes that skip the whole fight:**\n\n- **Do not debug.** The key starts as `B11C50F7`, in plain sight at `140015000`, and clean answers change nothing. Read the hash and the two formulas at `140001123` statically and write a keygen. No check ever runs.\n- **Patch the checks out.** Every quiet check ends in one 6-byte instruction that writes to `140015000`: at `140001187`, `14000118D`, `1400011F1`, `140001224`, `140001258`, `140001357` and `1400013CF`. NOP those seven, NOP the 5-byte call at `14000111E` that hides the thread, and turn the `74` at `14000102A` into `EB`. That copy is blind: no `hide`, no script, hardware breakpoints and stops inside the hash all allowed.\n\n**What this mission did not cover**, because each is its own subject later: code checksums (“It checks itself”), exceptions used as tests, a second process that debugs the first (“Nanomites”), calling the kernel directly so that no ntdll function exists to break on (“No imports, no strings”), and checks from a driver (“Ring 0 is watching”).\n"}]};export{r as stealth};