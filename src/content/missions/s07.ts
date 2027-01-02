// Act 2: loaders. Every way of patching described here was run against the real target in the lab VM by
// targets/solutions/test_regclean64.py: loader64 with five different ini files, its two error messages, Hold,
// the Python loader printed below (targets/tools/pyloader.py), a debug loader, and the encrypted file patch.
import { checkRegcleanLoader, regcleanSerial } from '@/lib/checks'
import type { Mission } from '../types'

export const s07: Mission = {
  id: 's07',
  title: 'Patch it while it runs',
  target: 'RegClean 64',
  binary: 'regclean64.exe',
  extras: ['loader64.exe'],
  minutes: 40,
  xp: 400,
  skills: ['loaders', 'WriteProcessMemory', 'timing', 'debug loaders', 'patching encrypted code'],
  brief: 'Two bytes need changing and they are encrypted in the file. Leave the file alone and change them in memory, right after the program has unpacked itself.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Two bytes',
      lines: [
        { who: 'kestrel', text: '**RegClean 64**. registry cleaner, “found 1,024 problems, register to fix them”. wrapped in the protector you just spent three missions on.' },
        { who: 'patchwork', text: 'so unpack it, fix the imports, patch the dump. an hour.' },
        { who: 'mov_eax', text: 'for a two-byte patch. no. let the stub do the unpacking every time the program starts, and change the two bytes in memory when it is done. the tool for that is a loader.' },
      ],
    },
    {
      kind: 'read',
      title: 'Find it in memory',
      tldr: 'Run it and the code is plain. The check is one `je` at 1400013F5, bytes `74 64`.',
      body: `
Run \`regclean64.exe\`: a name, a serial, a **Register** button. Name \`Lena\`, serial \`12345\`: “Invalid registration code.”

In x64dbg: entry point \`140019000\`, in \`.lena\`. Go to \`140001000\`: noise. The string search finds only the protector’s own strings. Same protector as the last three missions.

Now just run it (\`F9\`) and let the window come up. The program is unpacked in memory, and everything from Act 1 works again:

- search for strings in the current module: “Invalid registration code.” is there now
- or \`bp MessageBoxA\`, click Register, and when it stops, run to user code (\`Alt+F9\`)

Either way:

- \`1400013E1\` \`mov rcx, rsi\`: the name
- \`1400013E4\` \`mov rdx, rdi\`: the serial
- \`1400013E7\` \`call 140001490\`: check them
- \`1400013F3\` \`test eax, eax\`
- \`1400013F5\` \`je 14000145B\`: wrong → “Invalid registration code.”
- \`1400013F7\` \`lea rdx, [“Thank you for registering RegClean 64!”]\`

The oldest patch there is. Select the \`je\`, fill with NOPs, type junk, Register: “Thank you for registering RegClean 64!”. Close the program and it is gone, because you changed memory, not the file.

Write down the two bytes **before** your patch: \`74 64\`. You need them in a minute.
`,
    },
    {
      kind: 'read',
      title: 'What a loader does',
      tldr: 'Start the target, wait until the code is unpacked, write the patch into its memory, leave.',
      body: `
A **loader** is a small program the user starts instead of the target. Windows lets one process read and write another one’s memory if it has a handle with the right access, and the process that starts another gets a handle with full access for free. So:

1. \`CreateProcess\` starts the target. Its stub begins to unpack.
2. \`ReadProcessMemory\` looks at the patch address, again and again.
3. While the bytes there are not \`74 64\`, the code is still encrypted. Wait.
4. When they are \`74 64\`: \`VirtualProtectEx\` makes the page writable, \`WriteProcessMemory\` writes \`90 90\`, \`FlushInstructionCache\` tells the processor the code changed.
5. The loader exits. The patch lives until the target closes.

The bytes you wrote down do two jobs. They tell the loader **when** the code is ready. And they are a safety catch: if the vendor ships a new build and other code sits at that address, the bytes never match and the loader writes nothing, where a blind loader would put two NOPs into the middle of some other instruction.

The crew’s loader is \`loader64.exe\` (the second download). It reads \`loader.ini\` from its own folder:

\`\`\`
[Loader]
Target=regclean64.exe
Address1=...
Expect1=...
Patch1=...
\`\`\`

\`Address\` is hex, \`Expect\` and \`Patch\` are hex bytes with spaces and must be the same length. Up to nine patches: \`Address2\`, \`Expect2\`, \`Patch2\`, and so on. Put \`loader64.exe\`, \`loader.ini\` and \`regclean64.exe\` in one folder and start the loader, not the target.

If the bytes do not show up within five seconds it says “The expected bytes never appeared: wrong version of the target? Nothing was patched.” We tried it with \`Expect1=74 65\`: 5.1 seconds, that message, and RegClean running unpatched behind it.
`,
    },
    {
      kind: 'upload',
      title: 'Your loader.ini',
      intro: 'Write the `loader.ini` that makes RegClean accept any serial, and upload it. (A `regclean64.exe` patched on disk is accepted too. That is the step after next, and it is harder.)',
      accept: '.ini,.txt,.exe',
      check: checkRegcleanLoader,
      hints: [
        'Address `1400013F5`, the bytes there after unpacking are `74 64`.',
        '`Patch1=90 90`. `Expect1` must have two bytes too.',
        'The whole file: `[Loader]`, `Target=regclean64.exe`, `Address1=1400013F5`, `Expect1=74 64`, `Patch1=90 90`, each on its own line.',
      ],
      win: 'We ran exactly this: RegClean comes up looking as always, takes `Lena` / `12345`, and the title says Registered.',
    },
    {
      kind: 'read',
      title: 'Write one yourself',
      tldr: 'Forty lines of Python do the same as loader64. This is the whole trick.',
      body: `
Generators like dUP made loaders for people who could not write one. You can. This is the complete thing, with nothing left out. We ran this file next to \`regclean64.exe\`: junk serial accepted.

\`\`\`python
import ctypes, ctypes.wintypes as W, sys, time

TARGET = 'regclean64.exe'
ADDR = 0x1400013F5
EXPECTED = bytes.fromhex('74 64')        # the je, once the stub has unpacked it
PATCH = bytes.fromhex('90 90')           # two NOPs

kernel32 = ctypes.WinDLL('kernel32.dll')

class PI(ctypes.Structure):              # PROCESS_INFORMATION
    _fields_ = [('hProcess', W.HANDLE), ('hThread', W.HANDLE), ('pid', W.DWORD), ('tid', W.DWORD)]

for f in (kernel32.ReadProcessMemory, kernel32.WriteProcessMemory):
    f.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t, ctypes.c_void_p]

kernel32.VirtualProtectEx.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_size_t, W.DWORD, ctypes.c_void_p]
kernel32.FlushInstructionCache.argtypes = [W.HANDLE, ctypes.c_void_p, ctypes.c_size_t]

startup_info = (ctypes.c_ubyte * 104)()  # STARTUPINFO is 104 bytes,
startup_info[0] = 104                    # and only its size is filled in

process_info = PI()

if not kernel32.CreateProcessW(TARGET, None, None, None, False, 0, None, None, startup_info, ctypes.byref(process_info)):
    sys.exit('[-] cannot start %s' % TARGET)

now = ctypes.create_string_buffer(len(EXPECTED))
old = W.DWORD()

for _ in range(500):                     # look every 10 ms, give up after 5 s
    if kernel32.ReadProcessMemory(process_info.hProcess, ADDR, now, len(EXPECTED), None) and now.raw == EXPECTED:
        kernel32.VirtualProtectEx(process_info.hProcess, ADDR, len(PATCH), 0x40, ctypes.byref(old))   # 0x40 = read, write, execute
        kernel32.WriteProcessMemory(process_info.hProcess, ADDR, PATCH, len(PATCH), None)
        kernel32.VirtualProtectEx(process_info.hProcess, ADDR, len(PATCH), old.value, ctypes.byref(old))
        kernel32.FlushInstructionCache(process_info.hProcess, ADDR, len(PATCH))
        print('[+] process patched in memory')
        sys.exit(0)

    time.sleep(0.01)

sys.exit('[-] the expected bytes never showed up: nothing patched')
\`\`\`

The addresses are fixed numbers because this program is built with ASLR switched off and always loads at \`140000000\`. For a program with ASLR you read its real base first and add the offset.

Game trainers, cheat tools and half of all malware injectors are this program with a different payload.
`,
    },
    {
      kind: 'read',
      title: 'The loader’s weak spot',
      tldr: 'Polling loses the race when the check runs right after unpacking. Freeze the target at the stub’s last jump, or be its debugger.',
      body: `
Your patch sits behind a button. Between “unpacked” and “user clicks Register” there are seconds, and the loader looks every 10 ms. Easy.

Now picture a check that runs at **start-up**, the instant the stub hands over. The loader’s next look may come 10 ms after that, and 10 ms is millions of instructions. The program has already decided it is unregistered. The loader patches a check that will not run again.

Two ways to never lose.

**Hold the target at the door.** The stub’s jump to the OEP is at \`140019622\`: \`jmp rcx\`, bytes \`48 FF E1\`. The stub itself is not encrypted, so the loader can change it before anything runs:

1. start the target **suspended** (\`CREATE_SUSPENDED\`)
2. write \`EB FE\` over the stub’s last jump. \`EB FE\` is a jump to itself: an endless loop.
3. resume. The stub unpacks everything and then spins in the loop, one step before the program starts.
4. patch at leisure, put \`48 FF E1\` back, done.

\`loader64\` does this when the ini has two more lines:

\`\`\`
Hold=140019622
HoldBytes=48 FF E1
\`\`\`

We ran it with those lines: same result, and no race.

**Be the debugger.** A process started with the flag \`DEBUG_ONLY_THIS_PROCESS\` reports every exception to its parent and waits for an answer. So a loader can set a hardware breakpoint on the OEP (\`140001560\` here: write the address into debug register \`Dr0\` of the main thread and enable it in \`Dr7\`), let the target run, get woken up exactly when the unpacked program is about to execute its first instruction, patch, clear the breakpoint and detach (\`DebugActiveProcessStop\`). We built one: before the stub ran, the bytes at \`1400013F5\` were not \`74 64\`. At the breakpoint they were. Patched, detached, junk serial accepted.

A debug loader is the most powerful kind, because it can react to things: break on an API, on a memory write, on the third time some code runs. It is also the easiest to detect. Everything from **Debugger detected** fires on it.
`,
    },
    {
      kind: 'read',
      title: 'Or patch the file after all',
      tldr: 'XOR undoes itself. Write the bytes that decrypt to your patch, and the stub installs it for you.',
      body: `
“You cannot patch a packed file” is what everybody says. Try it: write \`90 90\` at \`1400013F5\` in the file (file offset \`7F5\`), where the encrypted bytes \`D8 DF\` sit.

We did. The program starts, and it accepts a junk serial. Why would that work?

The stub decrypts with XOR: memory = file XOR key. It does not know or care what the file bytes “should” be. So your \`90 90\` went through the same XOR and came out as something else: \`3C 2B\`. Look that up: \`cmp al, 2B\`. A two-byte instruction that harms nothing. The \`je\` is gone, execution falls through to “Thank you”. **Luck.**

Write \`EB 00\` the same way and memory gets \`47 BB\`, which starts a six-byte instruction that swallows the next four bytes. We ran that too: you click Register and nothing happens at all.

Now do it on purpose. You do not even need to read the stub’s decryption loop, because you know one byte in both forms:

- in the file: \`D8\`
- in memory, after unpacking: \`74\`
- so the key for that position is \`D8\` XOR \`74\`

That is a **known-plaintext attack**, and it breaks every XOR scheme ever shipped. With the key byte for each position, encrypt your patch: file byte = wanted byte XOR key byte. The stub decrypts it into exactly what you wanted.

This works here because this protector does not checksum the file. One that does is two missions away.
`,
    },
    {
      kind: 'hex',
      title: 'Encrypt your patch',
      intro: 'All numbers hex. File bytes at `1400013F5`: `D8 DF`. The same two bytes in memory after unpacking: `74 64`.',
      rounds: [
        { ask: 'Key byte for the first position? (D8 XOR 74)', answer: 'AC', hint: '1101 1000 XOR 0111 0100.' },
        { ask: 'Key byte for the second position? (DF XOR 64)', answer: 'BB', hint: 'The key grows by 0F per byte: AC + 0F.' },
        { ask: 'You want `90 90` in memory. Which two bytes go into the file?', answer: '3C 2B', hint: '90 XOR AC, 90 XOR BB.' },
        { ask: 'And for `EB 00` in memory?', answer: '47 BB', hint: 'EB XOR AC, and 00 XOR anything is that thing.' },
      ],
      win: 'We wrote `3C 2B` into the file: memory had `90 90` and the junk serial went through. `47 BB` the same. Notice those are the two pairs from the luck story, the other way round.',
    },
    {
      kind: 'serial',
      title: 'The real thing',
      intro: 'A patch makes it accept anything. The crew wants real serials too. Break inside the check at `140001490` on the `lstrcmpA`: the serial the program built for your name is in a register. Then read the routine and write the keygen. Names need at least four characters.',
      names: ['kestrel', 'patchwork', 'OFFBY1'],
      serialFor: regcleanSerial,
      hints: [
        'The routine starts with `x = 1505` (hex), then for each character of the name: `x = (x * 31) XOR c`, kept to 32 bits. The 31 is decimal: x64dbg shows it as `shl 5` and a `sub`.',
        'The serial is `RC-`, then `x % 100000` as five decimal digits, a dash, and the letter `A` + `x % 26`. Both numbers are decimal here: x64dbg shows 100000 as `186A0`.',
        'Python: `x = 0x1505`, loop `x = ((x * 31) ^ c) & 0xFFFFFFFF`, then `f"RC-{x % 100000:05d}-{chr(65 + x % 26)}"`. `Lena` gives `RC-84935-F`.',
      ],
      win: 'All three register in the untouched program, no loader running.',
    },
    {
      kind: 'chat',
      title: 'Shipped',
      lines: [
        { who: 'patchwork', text: 'loader plus original exe in one folder. works on a clean box. released.' },
        { who: 'kestrel', text: 'and the file on disk is the vendor’s own, byte for byte. remember that when a program starts checking its own file.' },
        { who: 'mov_eax', text: 'next one does not check itself. it asks somebody else: a licence server.' },
      ],
    },
  ],
}
