// Act 3: dynamic instrumentation. Target lockbox64.exe (source targets/src/lockbox64.c, values from targets/lockbox_gen.py):
// a console program with three gates (date, machine name, PIN) and a vault text keyed on the machine name and the PIN.
// Proof: targets/solutions/test_lockbox64.py in the lab VM with Frida 17.31: the program spawned under Frida with each
// of the four scripts below (tests/fixtures/lockbox/frida_runs.txt is what the program printed and the scripts logged),
// plus the first bytes of the hooked function before and after the hook. The frida and frida-trace command lines were
// run in the VM as written (frida_trace.txt). Every script and output line below is checked by tests/act3.test.ts.
import type { Mission } from '../types'

export const d05: Mission = {
  id: 'd05',
  title: 'Hook it live',
  target: 'Lockbox 64',
  binary: 'lockbox64.exe',
  extras: ['lockbox_look.js', 'lockbox_force.js', 'lockbox_pin.js', 'lockbox_open.js'],
  minutes: 45,
  xp: 500,
  skills: ['Frida', 'dynamic instrumentation', 'API hooking', 'NativeFunction', 'oracle brute force'],
  brief: 'A trial that ended, a licence tied to somebody else’s machine, a PIN behind a hash. You change no byte of the file. You change what the program is told, and then you make its own PIN check work for you 58,214 times in a blink.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Hands off the file',
      lines: [
        { who: 'kestrel', text: 'Lockbox 64. trial ran out in 2024, licence is bound to a machine in Blinksoft’s QA lab, and it wants a five-digit PIN. inside is a gate code we want.' },
        { who: 'patchwork', text: 'three jumps. i patch them and done?' },
        { who: 'mov_eax', text: 'you get “Vault damaged.” the text is decrypted with the machine name and the PIN. flip the checks and it decrypts with the wrong ones. the program has to believe it is in that lab. so we lie to it, live, from inside. Frida.' },
      ],
    },
    {
      kind: 'read',
      title: 'What Frida is',
      tldr: 'It injects a JavaScript engine into the target process. Your script runs in there, can hook any function, read and write any memory, and call any code.',
      body: `
A debugger watches a process from outside and stops it to look. **Frida** moves in: it injects an engine into the process and runs your JavaScript there, while the program keeps running at full speed.

Install: \`pip install frida-tools\` (that brings \`frida\` and \`frida-trace\`). Everything here ran on Frida 17. Older tutorials use \`Module.findExportByName\` and \`Memory.readUtf8String\`: both are gone in 17. You ask a module object for its export and a pointer for its content.

The three things you will use all the time:

- \`Interceptor.attach(address, { onEnter(args) {}, onLeave(result) {} })\`: run your code when a function is entered and when it returns. \`args[0]\` is the first argument, \`result.replace(x)\` changes the return value
- pointers: \`p.readU16()\`, \`p.writeU32(n)\`, \`p.readAnsiString()\`, \`p.add(8)\`
- \`new NativeFunction(address, 'int', ['pointer'])\`: turn an address in the target into a function you can call from JavaScript

Start a program under it:

\`\`\`
frida -f lockbox64.exe -l script.js -- 00000
\`\`\`

\`-f\` spawns the program suspended, the script is loaded, then the main thread is resumed: your hooks are in place before the first instruction of the program runs. What comes after \`--\` goes to the program. Add \`-q -t 3\` and Frida leaves by itself three seconds later instead of giving you its prompt.
`,
    },
    {
      kind: 'read',
      title: 'Look first',
      tldr: 'frida-trace shows which APIs get called. A logging script shows what they answered. Nothing is changed yet.',
      body: `
Alone, the program says its trial ended and quits. What did it ask Windows before it decided that? \`frida-trace\` hooks functions by name and prints every call:

\`\`\`
frida-trace -f lockbox64.exe -i GetLocalTime -i GetComputerNameA -i lstrcmpiA -- 00000
\`\`\`

From our run:

\`\`\`
Instrumenting...
Lockbox 64 - Blinksoft
Your trial ended on 31 December 2024. (Today: 2026-12-12)
Started tracing 5 functions.
    16 ms  GetLocalTime()
    16 ms     | GetLocalTime()
Process terminated
\`\`\`

It asked for the time, and nothing else: it quit before the machine name was ever read. (The call shows twice because \`kernel32\` only passes it on to \`kernelbase\`, and both got traced.)

To see the answers you write the hooks yourself. \`lockbox_look.js\`:

\`\`\`js
// lockbox_look.js - Frida 17. Watch what Lockbox 64 asks Windows, change nothing.
//   frida -f lockbox64.exe -l lockbox_look.js -- 00000
const k32 = Process.getModuleByName('kernel32.dll');

Interceptor.attach(k32.getExportByName('IsDebuggerPresent'), {
  onLeave(result) { console.log('IsDebuggerPresent ->', result.toInt32()); }
});

Interceptor.attach(k32.getExportByName('GetLocalTime'), {
  onEnter(args) { this.st = args[0]; },                       // SYSTEMTIME *: only filled when the call returns
  onLeave() { console.log('GetLocalTime -> year', this.st.readU16(), 'month', this.st.add(2).readU16(), 'day', this.st.add(6).readU16()); }
});

Interceptor.attach(k32.getExportByName('GetComputerNameA'), {
  onEnter(args) { this.buf = args[0]; },
  onLeave() { console.log('GetComputerNameA -> a name of', this.buf.readAnsiString().length, 'characters'); }
});

Interceptor.attach(k32.getExportByName('lstrcmpiA'), {
  onEnter(args) { console.log('lstrcmpiA( this machine ,', JSON.stringify(args[1].readAnsiString()), ')'); },
  onLeave(result) { console.log('lstrcmpiA ->', result.toInt32()); }
});
\`\`\`

\`\`\`
IsDebuggerPresent -> 0
\`\`\`

and then the date line. Note the first one: the program asks whether a debugger is attached, and the honest answer is no. Frida is not a debugger. Every anti-debug trick from **Debugger detected** looks straight past it.
`,
    },
    {
      kind: 'quiz',
      title: 'Why onLeave',
      question: '`GetLocalTime(&st)` fills a structure the caller passes in. The script saves `args[0]` in `onEnter` and reads the year in `onLeave`. Why not read it in `onEnter`?',
      options: [
        'In `onEnter` the function has not run yet: the structure still holds whatever was on the stack. And in `onLeave` the arguments are gone, so the pointer must be saved on `this` first.',
        'Because `onEnter` cannot read memory.',
        'It makes no difference; either works.',
      ],
      answer: 0,
      explain: 'Output parameters are the classic trap. `onEnter` sees inputs, `onLeave` sees outputs, and `this` is the bag that carries things from one to the other for the same call (also when several threads are inside the function at once). The same goes for writing: to fake an output you write it in `onLeave`, after the real function has done its work and before the caller looks.',
    },
    {
      kind: 'read',
      title: 'The lazy way, and why it fails',
      tldr: 'Force the year, force the compare to “equal”, force the PIN check to “right”. The program walks through all three gates and prints garbage’s polite cousin.',
      body: `
\`lockbox_force.js\`:

\`\`\`js
// lockbox_force.js - Frida 17. The lazy way: make every check say yes. Opens nothing; see what it prints.
//   frida -f lockbox64.exe -l lockbox_force.js -- 00000
const k32 = Process.getModuleByName('kernel32.dll');
const exe = Process.mainModule;

Interceptor.attach(k32.getExportByName('GetLocalTime'), {
  onEnter(args) { this.st = args[0]; },
  onLeave() { this.st.writeU16(2024); }                        // wYear is the first field
});

Interceptor.attach(k32.getExportByName('lstrcmpiA'), {
  onLeave(result) { result.replace(0); }                       // "the names are equal"
});

Interceptor.attach(exe.base.add(0x1000), {                     // check_pin, at 140001000
  onLeave(result) { result.replace(1); }                       // "the PIN is right"
});
\`\`\`

\`check_pin\` is not an export, it has no name. It is the function at \`140001000\` in the file, and the script reaches it as “base of the main module plus 1000”. That form survives ASLR; an absolute address does not.

The result, with any PIN and with the right one:

\`\`\`
Lockbox 64 - Blinksoft
Vault damaged.
\`\`\`

Forcing a check tells the program “yes”. It does not give the program the **data** that “yes” was supposed to guarantee. The vault key is computed from the machine name the program really read, and that is still your machine. This is how modern protections are built: the check and the secret are the same value, so skipping the check leaves you without the secret.
`,
    },
    {
      kind: 'read',
      title: 'Make it see',
      tldr: 'Let the compare run and read what it compares with. Then feed the program that name at the source.',
      body: `
Which name does it want? It is scrambled in the file. But the program has to unscramble it to compare, and the compare is an API call. With the year faked and \`lstrcmpiA\` only watched:

\`\`\`
lstrcmpiA( this machine , "BLINK-QA-07" )
lstrcmpiA -> 1
\`\`\`

The oldest trick there is: the right answer passes through a compare, so stand at the compare. Now lie at the source. \`lockbox_open.js\`:

\`\`\`js
// lockbox_open.js - Frida 17. Make Lockbox 64 see the year and the machine it wants. No byte of the file changes.
//   frida -f lockbox64.exe -l lockbox_open.js -- 58213
const k32 = Process.getModuleByName('kernel32.dll');

Interceptor.attach(k32.getExportByName('GetLocalTime'), {
  onEnter(args) { this.st = args[0]; },
  onLeave() { this.st.writeU16(2024); }
});

Interceptor.attach(k32.getExportByName('GetComputerNameA'), {
  onEnter(args) { this.buf = args[0]; this.size = args[1]; },
  onLeave() {
    this.buf.writeAnsiString('BLINK-QA-07');                   // the name lstrcmpiA was given to compare with
    this.size.writeU32(11);                                    // and its length, as the real call reports it
  }
});
\`\`\`

The real \`GetComputerNameA\` runs, fills the buffer with your machine’s name, and on the way out the script overwrites it. From there on everything in the program that uses the name gets \`BLINK-QA-07\`: the compare and the vault key.

\`\`\`
Lockbox 64 - Blinksoft
Wrong PIN.
\`\`\`

Two gates down, honestly this time.
`,
    },
    {
      kind: 'read',
      title: 'The oracle',
      tldr: 'You cannot read the PIN out of a hash. You can ask the program’s own check 100,000 questions. It answers all of them in under a tenth of a second.',
      body: `
\`check_pin\` hashes the five digits (64 rounds of mixing) and compares with one constant. Nothing to read out, and the vault needs the real PIN, so forcing the result is the lazy way again.

But the function is a pure yes/no machine sitting in a process you control. Call it. \`lockbox_pin.js\`:

\`\`\`js
// lockbox_pin.js - Frida 17. Use the program's own PIN check as an oracle: call it with every PIN there is.
//   frida -f lockbox64.exe -l lockbox_pin.js
const checkPin = new NativeFunction(Process.mainModule.base.add(0x1000), 'int', ['pointer']);
const text = Memory.alloc(8);
const started = Date.now();

for (let n = 0; n < 100000; n++) {
  const pin = String(n).padStart(5, '0');
  text.writeAnsiString(pin);
  if (checkPin(text) === 1) {
    console.log('PIN', pin, 'after', n + 1, 'calls,', Date.now() - started, 'ms');
    break;
  }
}
\`\`\`

\`\`\`
frida -f lockbox64.exe -l lockbox_pin.js
\`\`\`

On our machine:

\`\`\`
PIN 58213 after 58214 calls, ...
\`\`\`

in about 35 milliseconds. The loop runs while the script loads, before the program’s main thread has started. You never had to understand the hash. The program brought its own cracker; you only had to hold the handle.

That is why real schemes do not ship a function that says yes or no to a short secret. And why, when you find one, you stop reversing and start asking.
`,
    },
    {
      kind: 'hex',
      title: 'Open it',
      intro: 'Run it: `frida -f lockbox64.exe -l lockbox_open.js -- PIN` with the PIN you found. Text answers.',
      rounds: [
        { ask: 'The machine name the program wants?', answer: 'blink-qa-07', hint: 'The second argument of `lstrcmpiA`.' },
        { ask: 'The PIN?', answer: '58213', hint: 'What `lockbox_pin.js` printed.' },
        { ask: 'The gate code: the three groups after `VAULT:`.', answer: 'k7q2-mx4d-0ff1', hint: 'The program prints one line starting with `VAULT:`.' },
      ],
      win: '“VAULT: K7Q2-MX4D-0FF1 (gate code, building C)”. The file on disk is the one you downloaded, bit for bit.',
    },
    {
      kind: 'read',
      title: 'What a hook really is',
      tldr: 'Frida overwrites the first bytes of the function with a jump to its own code. That is five changed bytes, in memory, and a program can look for them.',
      body: `
We asked Frida to show the first 8 bytes of \`GetLocalTime\` before and after \`Interceptor.attach\`:

- the \`kernel32\` entry, before and after: \`48 ff 25 e9 4a 06 00 cc\`. Unchanged. It is only a \`jmp\` through a pointer into \`KERNELBASE.dll\`
- the real function in \`KERNELBASE.dll\`, before: \`48 89 5c 24 08 55 48 8b\`
- the same bytes after: \`e9\` and four bytes of distance, then \`55 48 8b\`

\`E9\` is a jump. Frida followed the stub to the real function, moved its first instruction (\`mov [rsp+8], rbx\`, five bytes) into a trampoline, and put a jump to its own code there. That is an **inline hook**: the same family as the inline patches you wrote by hand in Act 2, done for you in a microsecond.

So “without patching a byte” means the file. In memory Frida patches, and a protection can notice: compare the first bytes of the APIs it cares about with the copy on disk, checksum its own code (**It checks itself**), or call the system directly and skip the hooked function altogether. In our run the injected engine did not show up in the module list at all, so looking for a DLL with “frida” in its name finds nothing.

The counter-moves exist on both sides. For most targets you will meet, nobody is looking.
`,
    },
    {
      kind: 'quiz',
      title: 'Where to lie',
      question: 'You could fake the machine name in three places: at `GetComputerNameA`, at `lstrcmpiA`, or by patching the jump after the compare. Why is the first one right here?',
      options: [
        'It is the only one Frida can hook.',
        'The name is used twice, for the compare and for the vault key. A lie at the source reaches every use; a lie at one use leaves the others with the truth.',
        'Because it is called first.',
      ],
      answer: 1,
      explain: 'Find where a value enters the program and change it there. Every later use, including the ones you have not found yet, inherits the lie. Changing a decision downstream only fixes that one decision. The next mission needs the same instinct from the other side: cut a function out and feed it yourself.',
    },
    {
      kind: 'chat',
      title: 'Building C',
      lines: [
        { who: 'patchwork', text: 'the pin loop finished before i let go of the enter key.' },
        { who: 'mov_eax', text: 'remember the shape: a secret small enough to count, and a function that confirms it. reversing the hash would have been an evening. asking took nothing.' },
        { who: 'kestrel', text: 'next target lies to you the moment anything is attached. then you take the function out of the program and run it somewhere it cannot look back.' },
      ],
    },
  ],
}
