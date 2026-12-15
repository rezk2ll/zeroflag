// Act 5: malware analysis on a sample we wrote. Target dropper64.exe (source targets/src/dropper64.c, config from
// targets/dropper_gen.py, packed by targets/lena_protect.py with "imports"). It is harmless: it decrypts its config,
// takes a mutex, looks for one file and reads four bytes of it. Proof: targets/solutions/test_dropper.py in the lab VM
// (Frida 17.31, YARA 4.5.4), 80 runs, output in tests/fixtures/dropper/runs.txt: the four exit codes, the triage, the
// trace with its dump (code equal to the build before packing, config in clear at 140014030), the static decrypt,
// and the two YARA rules against the sample, its dump and the 69 other programs of this site.
import { checkDropperConfig } from '@/lib/checks'
import type { Mission } from '../types'

export const h03: Mission = {
  id: 'h03',
  title: 'Sample from the wild',
  target: 'scan_0412.exe',
  binary: 'dropper64.exe',
  extras: ['triage.py', 'sample_trace.js', 'dump_dis.py', 'sample_config.py', 'blnk_dropper.yar'],
  minutes: 90,
  xp: 900,
  skills: ['triage', 'unpacking a sample', 'import recovery', 'spotting RC4', 'config extraction', 'YARA', 'writing the report'],
  brief: 'A file is going round the channel as a Glasshouse crack. It is not ours. Same skills, other job: what is it, what does it do, what does it want, and how does everyone else spot it. You answer with evidence, not with a patch.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Not ours',
      lines: [
        { who: 'patchwork', text: 'someone is posting “glasshouse crack by OFFBY1” in three channels. scan_0412.exe. no window, no output, nothing. and it is packed with OUR packer.' },
        { who: 'kestrel', text: 'our packer leaked a year ago. our name on a file we did not make is new. nobody runs it on a real machine. rookie takes it apart in the lab and tells me what it is.' },
        { who: 'mov_eax', text: 'different job, same hands. you are not trying to make it work. you are trying to say what it does, what it would do, and what it cannot do. and every sentence needs something you can show.' },
      ],
    },
    {
      kind: 'read',
      title: 'Before you touch it',
      tldr: 'An unknown file runs in a VM with a snapshot and no network, or it does not run. Then look without running.',
      body: `
The file on this page is \`dropper64.exe\`. We wrote it for this mission and it is harmless. Treat it as if you did not know that. The habits are the lesson.

- a virtual machine, never your own system
- a snapshot before the first run, so that “undo everything” is one click
- network off, or host-only. You decide later what the sample may talk to
- the sample never leaves the VM with a name that runs on a double-click

Then the first look. No libraries, the file is only read:

\`\`\`python
# usage: python triage.py FILE
# First look at an unknown Windows program, without running it and without any library.
import hashlib, math, re, struct, sys

data = open(sys.argv[1], 'rb').read()
u16 = lambda o: struct.unpack_from('<H', data, o)[0]
u32 = lambda o: struct.unpack_from('<I', data, o)[0]

def entropy(chunk):
    """bits per byte: 0 = one value repeated, 8 = no pattern at all (compressed or well encrypted)"""
    if not chunk: return 0.0
    counts = [0] * 256
    for byte in chunk: counts[byte] += 1
    return abs(-sum(c / len(chunk) * math.log2(c / len(chunk)) for c in counts if c))

print('sha256   ', hashlib.sha256(data).hexdigest())
print('size     ', len(data))
pe = u32(0x3C); opt = pe + 24; count = u16(pe + 6); table = opt + u16(pe + 20)
print('machine  ', {0x8664: 'x64', 0x14C: 'x86'}.get(u16(pe + 4), hex(u16(pe + 4))))
print('subsystem', {2: 'windows (no console)', 3: 'console'}.get(u16(opt + 68), u16(opt + 68)))
entry = u32(opt + 16)
print('sections  name      size  entropy  flags')
for i in range(count):
    h = table + 40 * i
    name = data[h:h + 8].rstrip(b'\\0').decode('latin-1')
    vsize, rva, rawsize, raw = struct.unpack_from('<IIII', data, h + 8)
    flags = u32(h + 36)
    marks = ''.join(letter for bit, letter in ((0x20000000, 'X'), (0x40000000, 'R'), (0x80000000, 'W')) if flags & bit)
    here = '   <- entry point' if rva <= entry < rva + max(vsize, rawsize) else ''
    print('          %-8s %5X  %.2f     %s%s' % (name, rawsize, entropy(data[raw:raw + rawsize]), marks, here))
import_rva, import_size = u32(opt + 112 + 8), u32(opt + 112 + 12)
print('imports  ', 'none: the import directory is empty' if not import_rva else 'directory at RVA %X' % import_rva)
texts = re.findall(rb'[\\x20-\\x7e]{6,}', data)
print('strings  ', len(texts), 'of 6 or more characters')
for word in (b'http', b'.dll', b'pack', b'debug', b'cmd', b'Software\\\\'):
    hits = [t.decode() for t in texts if word.lower() in t.lower()]
    if hits: print('   with %-10s %s' % (word.decode(), ' | '.join(hits[:4])[:110]))
\`\`\`

\`\`\`
sha256    93899f4c310f12a4a91ee934c120911825a5d07cfd664aa08a34b729ff73b02a
size      79360
machine   x64
subsystem windows (no console)
sections  name      size  entropy  flags
          .text     CE00  7.99     XRW
          .rdata    4600  5.59     RW
          .buildid   200  0.10     R
          .data      200  0.35     RW
          .pdata     200  3.25     R
          .tls       200  0.00     RW
          .reloc     200  1.17     R
          .lena     1400  4.18     XRW   <- entry point
imports   none: the import directory is empty
strings   296 of 6 or more characters
   with .dll       api-ms-win-crt-heap-l1-1-0.dll | api-ms-win-crt-locale-l1-1-0.dll | api-ms-win-crt-private-l1-1-0.dll | api-ms
   with pack       This program is protected by lena_pack. | lena_pack
   with debug      Debugger detected!
\`\`\`

Read it like a doctor reads a chart:

- the entry point is in the last section, \`.lena\`, and that section is writable code
- \`.text\` has an entropy of 7.99 bits per byte. Compiled code sits near 6. Close to 8 means compressed or encrypted
- no imports at all. A Windows program cannot open a file without them, so something builds them at run time
- the subsystem is “windows”, so no console opens: made to run unseen
- the strings name the packer. You know that stub better than its author does
`,
    },
    {
      kind: 'quiz',
      title: 'Packed?',
      question: 'Which single line of the triage would NOT be enough to call a file packed?',
      options: [
        'The entry point is in the last section, which is not .text',
        'The import directory is empty',
        'The code section has entropy 7.99',
        'The subsystem is “windows”',
      ],
      answer: 3,
      explain: 'Every program with a window has that subsystem. The other three are each strong, and together they settle it: code that cannot be read, no imports to call, and a start address outside the code.',
    },
    {
      kind: 'read',
      title: 'Let it undress itself',
      tldr: 'The stub has to look up every import by name. Listen to GetProcAddress and you get the import table the file does not have. Dump at the first real call.',
      body: `
You could undo the packer by hand, you have done it. An analyst with forty samples in the queue lets the sample do the work and watches. Three things in one run:

\`\`\`js
// frida -f dropper64.exe -l sample_trace.js -q -t 5        (in a VM. Always in a VM.)
// Lets a packed sample unpack itself and tell us three things on the way:
//  1. its imports. The file has none, so its stub must look every function up by name with GetProcAddress
//  2. what it asks Windows for: mutex, environment strings, files
//  3. itself: at the first of those calls the code is decrypted, so that is the moment to copy the image out
const exe = Process.mainModule;
const k32 = Process.getModuleByName('kernel32.dll');
const inExe = (address) => address.compare(exe.base) >= 0 && address.compare(exe.base.add(exe.size)) < 0;
const imports = {};
let dumped = false;

Interceptor.attach(k32.getExportByName('GetProcAddress'), {
  onEnter(args) {
    if (!inExe(this.returnAddress) || args[1].compare(0x10000) < 0) return;      // not ours, or by ordinal
    const dll = Process.findModuleByAddress(args[0]);
    const name = dll === null ? '?' : dll.name.toLowerCase();
    (imports[name] = imports[name] || []).push(args[1].readUtf8String());
  }
});

function report() {
  if (dumped) return;
  dumped = true;
  let total = 0;
  const lines = [];
  for (const dll of Object.keys(imports).sort()) {
    total += imports[dll].length;
    lines.push(dll + ': ' + imports[dll].sort().join(' '));
    console.log('imports  ' + dll + ': ' + imports[dll].length);
  }
  const t = new File('sample_imports.txt', 'w');
  t.write(lines.join('\\n') + '\\n');
  t.close();
  console.log('imports  ' + total + ' names in sample_imports.txt');
  const f = new File('sample_dump.bin', 'wb');
  f.write(exe.base.readByteArray(exe.size));
  f.close();
  console.log('dumped   ' + exe.size + ' bytes to sample_dump.bin');
}

function watch(name, describe) {
  Interceptor.attach(k32.getExportByName(name), {
    onEnter(args) {
      if (!inExe(this.returnAddress)) return;
      report();
      console.log('call     ' + name + '(' + describe(args) + ')');
    }
  });
}
watch('CreateMutexA', (a) => JSON.stringify(a[2].readUtf8String()));
watch('ExpandEnvironmentStringsA', (a) => JSON.stringify(a[0].readUtf8String()));
watch('CreateFileA', (a) => JSON.stringify(a[0].readUtf8String()) + ', access ' + a[1].toString(16) + ', disposition ' + a[4].toInt32());
watch('ReadFile', (a) => a[2].toInt32() + ' bytes');
\`\`\`

In the VM:

\`\`\`
imports  kernel32.dll: 15
imports  ucrtbase.dll: 29
imports  44 names in sample_imports.txt
dumped   106496 bytes to sample_dump.bin
call     CreateMutexA("Local\\\\blnk-0412")
call     ExpandEnvironmentStringsA("%TEMP%\\\\blnk_stage2.bin")
call     CreateFileA("%TEMP%\\\\blnk_stage2.bin", access 80000000, disposition 3)
\`\`\`

Your \`CreateFileA\` line shows the real folder that \`%TEMP%\` expanded to. We put \`%TEMP%\` back in to keep it short.

Forty-four imports. The 29 from \`ucrtbase.dll\` are the C runtime every compiled program drags in. The 15 from kernel32 are the sample’s vocabulary:

\`\`\`
kernel32.dll: CloseHandle CreateFileA CreateMutexA DeleteCriticalSection EnterCriticalSection ExpandEnvironmentStringsA GetLastError InitializeCriticalSection LeaveCriticalSection ReadFile SetUnhandledExceptionFilter Sleep TlsGetValue VirtualProtect VirtualQuery
\`\`\`

Now read that list for what is missing. Nothing from \`ws2_32\`, \`wininet\`, \`winhttp\` or \`urlmon\`: this file cannot open a connection. No \`WriteFile\`, no \`CreateProcess\`, no registry: it cannot drop, start or install anything. It can take a mutex, expand an environment string, open a file and read it.

And the three calls it made say what it does with that: one mutex, one path under \`%TEMP%\`, opened for reading (access 80000000) and only if it exists (disposition 3 is OPEN_EXISTING). The file was not there, and the sample ended.

We ran it four ways to be sure, watching nothing but the exit code:

\`\`\`
no %TEMP%\\blnk_stage2.bin: exit code 3
blnk_stage2.bin starts with BLNK: exit code 4
blnk_stage2.bin starts with MZ: exit code 5
mutex Local\\blnk-0412 already taken: exit code 0
\`\`\`
`,
    },
    {
      kind: 'hex',
      title: 'Read the trace',
      intro: 'From the runs above. Decimal.',
      rounds: [
        { ask: 'How many functions does it import from kernel32?', answer: '15', hint: 'The first line of the trace.' },
        { ask: 'How big is the dump, in bytes?', answer: '106496', hint: 'The “dumped” line.' },
        { ask: 'Exit code when the stage-2 file is missing?', answer: '3', hint: 'First of the four runs.' },
        { ask: 'Exit code when another copy already holds the mutex?', answer: '0', hint: 'Last of the four runs.' },
      ],
      win: 'Behaviour, with numbers.',
    },
    {
      kind: 'quiz',
      title: 'What can it do',
      question: 'Based on the imports alone, which sentence may go into the report?',
      options: [
        'The sample downloads a second stage from the internet',
        'The sample checks for a file in %TEMP% and reads from it. It has no functions for network access, for writing files or for starting programs',
        'The sample is a keylogger',
        'The sample is harmless',
      ],
      answer: 1,
      explain: 'Capability is bounded by imports, as long as you have also checked that it does not load more by itself later. This one calls LoadLibrary only from the stub. “Harmless” is a verdict about a whole campaign, and you have seen one file of it.',
    },
    {
      kind: 'read',
      title: 'The part it did not say out loud',
      tldr: 'Two loops to 256 and a swap: RC4. The key and the encrypted block are two lea instructions away.',
      body: `
The mutex name was in no string of the file. Something decrypted it. In the dump, \`main\` at 140001000 makes one call for the compiler’s start-up, then calls 140001150, and only after that does it go near the mutex. \`python dump_dis.py sample_dump.bin 140001150 48\`:

\`\`\`
140001150  55                       push rbp
140001151  53                       push rbx
140001152  48 81 ec 08 01 00 00     sub rsp, 0x108
140001159  48 8d ac 24 80 00 00 00  lea rbp, [rsp + 0x80]
140001161  31 c0                    xor eax, eax
140001163  66 2e 0f 1f 84 00 00 00 00 00 nop word ptr cs:[rax + rax]
14000116D  0f 1f 00                 nop dword ptr [rax]
140001170  88 44 05 80              mov byte ptr [rbp + rax - 0x80], al
140001174  48 83 c0 01              add rax, 1
140001178  48 3d 00 01 00 00        cmp rax, 0x100
14000117E  75 f0                    jne 0x140001170
140001180  31 c0                    xor eax, eax
140001182  48 8d 0d 77 ce 00 00     lea rcx, [rip + 0xce77]
140001189  31 d2                    xor edx, edx
14000118B  0f 1f 44 00 00           nop dword ptr [rax + rax]
140001190  44 0f b6 44 05 80        movzx r8d, byte ptr [rbp + rax - 0x80]
140001196  44 00 c2                 add dl, r8b
140001199  41 89 c1                 mov r9d, eax
14000119C  41 83 e1 0f              and r9d, 0xf
1400011A0  41 02 14 09              add dl, byte ptr [r9 + rcx]
1400011A4  44 0f b6 ca              movzx r9d, dl
1400011A8  46 0f b6 54 0d 80        movzx r10d, byte ptr [rbp + r9 - 0x80]
1400011AE  44 88 54 05 80           mov byte ptr [rbp + rax - 0x80], r10b
1400011B3  46 88 44 0d 80           mov byte ptr [rbp + r9 - 0x80], r8b
1400011B8  48 83 c0 01              add rax, 1
1400011BC  48 3d 00 01 00 00        cmp rax, 0x100
1400011C2  75 cc                    jne 0x140001190
1400011C4  31 c0                    xor eax, eax
1400011C6  48 8d 0d 43 ce 00 00     lea rcx, [rip + 0xce43]
1400011CD  48 8d 15 5c 2e 01 00     lea rdx, [rip + 0x12e5c]
1400011D4  45 31 c0                 xor r8d, r8d
1400011D7  45 31 c9                 xor r9d, r9d
1400011DA  66 0f 1f 44 00 00        nop word ptr [rax + rax]
1400011E0  83 c0 01                 add eax, 1
1400011E3  0f b6 c0                 movzx eax, al
1400011E6  44 0f b6 54 05 80        movzx r10d, byte ptr [rbp + rax - 0x80]
1400011EC  45 00 d1                 add r9b, r10b
1400011EF  45 0f b6 d9              movzx r11d, r9b
1400011F3  42 0f b6 5c 1d 80        movzx ebx, byte ptr [rbp + r11 - 0x80]
1400011F9  88 5c 05 80              mov byte ptr [rbp + rax - 0x80], bl
1400011FD  46 88 54 1d 80           mov byte ptr [rbp + r11 - 0x80], r10b
140001202  44 02 54 05 80           add r10b, byte ptr [rbp + rax - 0x80]
140001207  45 0f b6 d2              movzx r10d, r10b
14000120B  46 0f b6 54 15 80        movzx r10d, byte ptr [rbp + r10 - 0x80]
140001211  45 32 14 08              xor r10b, byte ptr [r8 + rcx]
140001215  45 88 14 10              mov byte ptr [r8 + rdx], r10b
140001219  49 83 c0 01              add r8, 1
14000121D  49 81 f8 8a 00 00 00     cmp r8, 0x8a
\`\`\`

You do not need to follow every line. Three shapes give it away:

- a loop that writes 0, 1, 2 … into 256 bytes on the stack (\`cmp rax, 0x100\` at 140001178)
- a second loop to 256 that adds a byte of the table and a byte of something else, then swaps two table entries. The something else is indexed with \`and r9d, 0xf\`: sixteen bytes, used round and round. That is a key
- a third loop that swaps again and XORs one byte of the table into the data, \`0x8a\` times

Fill a table, stir it with a key, then stream it out: RC4. Half the commodity malware of the last twenty years hides its config this way, because it is thirty lines and needs no library.

The addresses come from the \`lea\` instructions, each one “next instruction + distance”:

- key: 140001189 + CE77
- encrypted data: 1400011CD + CE43
- where the result goes: 1400011D4 + 12E5C
`,
    },
    {
      kind: 'hex',
      title: 'Do the sums',
      intro: 'From the disassembly.',
      rounds: [
        { ask: 'Address of the key?', answer: '14000e000', hint: '140001189 + CE77.' },
        { ask: 'Address of the encrypted config?', answer: '14000e010', hint: '1400011CD + CE43.' },
        { ask: 'Address the decrypted config is written to?', answer: '140014030', hint: '1400011D4 + 12E5C.' },
        { ask: 'Length of the config in bytes? Decimal.', answer: '138', hint: '8Ah.' },
      ],
      win: 'Key, data, length. That is a decryptor.',
    },
    {
      kind: 'read',
      title: 'Take the config without running it',
      tldr: 'Key and config are in .rdata, and this packer only encrypts code. So the config comes straight out of the file on disk.',
      body: `
The dump already has the config in clear at 140014030. But a dump needs a run, and the next sample of this family may refuse to run in your VM. A decryptor that reads the file works on every copy you will ever get.

\`\`\`python
# usage: python sample_config.py dropper64.exe
# Decrypts the config of the sample straight from the file on disk. Nothing is run.
# The three numbers come from reading the RC4 function in the dump (140001150): key at 14000E000, 16 bytes;
# encrypted config at 14000E010, 8Ah bytes. Both are in .rdata, and the packer only encrypts code.
import struct, sys

data = open(sys.argv[1], 'rb').read()
pe = struct.unpack_from('<I', data, 0x3C)[0]
table = pe + 24 + struct.unpack_from('<H', data, pe + 20)[0]
def offset_of(rva):
    for i in range(struct.unpack_from('<H', data, pe + 6)[0]):
        vsize, start, rawsize, raw = struct.unpack_from('<IIII', data, table + 40 * i + 8)
        if start <= rva < start + rawsize: return raw + rva - start

key = data[offset_of(0xE000):offset_of(0xE000) + 16]
blob = data[offset_of(0xE010):offset_of(0xE010) + 0x8A]

s = list(range(256)); j = 0                              # RC4, as the sample does it
for i in range(256):
    j = (j + s[i] + key[i % 16]) & 255
    s[i], s[j] = s[j], s[i]
out = bytearray(); i = j = 0
for byte in blob:
    i = (i + 1) & 255; j = (j + s[i]) & 255
    s[i], s[j] = s[j], s[i]
    out.append(byte ^ s[(s[i] + s[j]) & 255])
print('key', key.hex(' '))
sys.stdout.write(out.decode('latin-1'))
\`\`\`

\`\`\`
key 4f 46 46 42 59 31 9c 27 d0 03 5e a1 77 e2 0b c4
c2=update.blinksoft-cdn.example:8443
uri=/api/v2/checkin
campaign=GLASS-0412
mutex=Local\\blnk-0412
stage2=%TEMP%\\blnk_stage2.bin
sleep=45
\`\`\`

Now the file talks. A server and a path it never contacts. A campaign name. The mutex and the stage-2 path you saw live. A sleep it never takes. This stage is a marker and a gate: it makes sure it runs once, and it looks whether stage 2 has arrived. The settings for talking to a server are for a part that is not in this file.
`,
    },
    {
      kind: 'upload',
      title: 'Hand in the config',
      intro: 'Decrypt it yourself and drop the text here. \`python sample_config.py dropper64.exe > config.txt\` is fine.',
      accept: '.txt,.cfg,.log',
      check: checkDropperConfig,
      hints: [
        'RC4 with the 16 bytes at 14000E000 over the 138 bytes at 14000E010.',
        'In the file, .rdata starts at offset D200 for RVA E000. So the key is at file offset D200 and the data at D210.',
        'Six lines: c2, uri, campaign, mutex, stage2, sleep.',
      ],
      win: 'Six lines of intent, extracted without a single run.',
    },
    {
      kind: 'read',
      title: 'So that others find it',
      tldr: 'Two YARA rules: one for the file as it travels, one for its code once it is unpacked. Then test them against everything you have.',
      body: `
A hash finds this one file. Change one byte and the hash is useless. A YARA rule describes what the family cannot easily change.

\`\`\`
rule BLNK_Dropper_OnDisk
{
    meta:
        description = "BLNK stage 1 as it arrives: packed, config key readable"
    strings:
        $key    = { 4F 46 46 42 59 31 9C 27 D0 03 5E A1 77 E2 0B C4 }   // RC4 key of the config
        $packer = "LENACFG!"                                             // the packer's settings block
    condition:
        uint16(0) == 0x5A4D and $key and $packer
}

rule BLNK_Dropper_Unpacked
{
    meta:
        description = "BLNK stage 1 code: memory dumps and unpacked files"
    strings:
        $ksa   = { 41 83 E1 0F 41 02 14 09 }             // and r9d, 0Fh / add dl, [r9+rcx]: RC4 key schedule, 16-byte key
        $magic = { 81 BD ?? ?? ?? ?? 42 4C 4E 4B }       // cmp dword [rbp+..], "BLNK"
        $key   = { 4F 46 46 42 59 31 9C 27 D0 03 5E A1 77 E2 0B C4 }
    condition:
        $key and $ksa and $magic
}
\`\`\`

Why two. On disk the code is encrypted, so code patterns do not exist there: the first rule uses what the packer leaves readable, the config key plus the packer’s own marker. In memory, or after unpacking, the code is there: the second rule wants the key schedule and the compare with “BLNK”.

A rule is only worth something if it stays quiet on everything else. We ran both against the sample, its dump, and every other program of this site, including the ones packed with the same packer:

\`\`\`
dropper64.exe (as it arrives): BLNK_Dropper_OnDisk
sample_dump.bin (memory): BLNK_Dropper_OnDisk, BLNK_Dropper_Unpacked
69 other programs from this site, packed ones included: no rule on any of them
\`\`\`

The dump fires both rules because the stub and its marker are still in memory next to the unpacked code. 69 other programs, several of them carrying the same packer marker, and not one hit: the key is what makes it this family.
`,
    },
    {
      kind: 'read',
      title: 'The report',
      tldr: 'What it is, what it does, what it wants, how to find it. Every line traceable to something you showed.',
      body: `
This is what kestrel gets. Short, and nothing in it that is not backed by a step above.

- “What” : 64-bit Windows program, 79360 bytes, no window. Packed with lena_pack (code encrypted, imports resolved by a stub).
- “Does” : decrypts a 138-byte config with RC4. Takes the mutex “Local\\blnk-0412” and ends if it exists. Looks for “%TEMP%\\blnk_stage2.bin”, reads its first four bytes and compares them with “BLNK”. Ends.
- “Cannot” : no network, no file writing, no process creation, no registry. 15 kernel32 imports, listed.
- “Wants” : the config names a server, update.blinksoft-cdn.example port 8443, path /api/v2/checkin, and a campaign, GLASS-0412. Not used by this stage.
- “Find it” : the mutex and the stage-2 path on a machine. The two YARA rules for files and memory.
- “Open” : what puts blnk_stage2.bin there, and what stage 2 does. Not in this sample.

The last line matters as much as the rest. An analyst who writes down where the evidence stops gets believed about everything above it.
`,
    },
    {
      kind: 'quiz',
      title: 'Choose your words',
      question: 'The config contains a server address. Which sentence is right for the report?',
      options: [
        'The sample connects to update.blinksoft-cdn.example',
        'The sample is configured with the address update.blinksoft-cdn.example:8443. This stage contains no code that connects to it',
        'The sample was written by Blinksoft',
        'The server is offline',
      ],
      answer: 1,
      explain: 'You saw a string in a config and an import list without network functions. That supports “configured with” and nothing more. A name in a config is also not an author: anyone can type any name. Reports get quoted, and the wrong verb travels.',
    },
    {
      kind: 'chat',
      title: 'Read it back',
      lines: [
        { who: 'kestrel', text: 'so. a gate with our name on it, waiting for a second file, with a campaign called GLASS and a server that says blinksoft. somebody wants people who look for our release to run this.' },
        { who: 'mov_eax', text: 'or somebody wants us to think that. the rookie wrote “configured with”, not “made by”. keep it that way until stage 2 shows up.' },
        { who: 'patchwork', text: 'rules are on every box the crew owns. the mutex check is in the nfo: if “Local\\blnk-0412” exists on your machine, you ran the fake.' },
        { who: 'kestrel', text: 'same skills, and somebody pays for this version of the job. keep that in mind.' },
      ],
    },
  ],
}
