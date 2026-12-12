// Act 2: server checks. Everything here was run on the real target in the lab VM by targets/solutions/test_rankspy64.py,
// with a listener on 127.0.0.1:15128 that counted the program's calls: the request text, which replies count as yes,
// the fake server printed below (targets/tools/fake_license_server.py), the hand-written ini, both bypass patches,
// the kill in three forms, and the plain loader losing the race five times out of five.
import { checkRankspyKill } from '@/lib/checks'
import type { Mission } from '../types'

export const s08: Mission = {
  id: 's08',
  title: 'Phone home',
  target: 'RankSpy 64',
  binary: 'rankspy64.exe',
  extras: ['loader64.exe'],
  minutes: 45,
  xp: 450,
  skills: ['server checks', 'protocol sniffing', 'server emulation', 'bypass vs kill', 'cached licences'],
  brief: 'The licence check is not in the program. It asks a server. Play the server, then make the program stop asking.',
  status: 'playable',
  steps: [
    {
      kind: 'chat',
      title: 'Somebody else decides',
      lines: [
        { who: 'kestrel', text: '**RankSpy 64**. you type your e-mail, it asks Blinksoft’s licence box whether that address paid. no serial, no algorithm to lift. the answer comes over a socket.' },
        { who: 'patchwork', text: 'the build we have is from their QA. it talks to a licence server on the same machine. we do not have their server.' },
        { who: 'mov_eax', text: 'you do not need it. the program only knows what arrives on the wire. find out what it wants to hear and say it. after that, find out why it asks at all.' },
      ],
    },
    {
      kind: 'read',
      title: 'What it does alone',
      tldr: 'No server: “Cannot reach the RankSpy licence server.” The program is packed with the protector you know.',
      body: `
Run \`rankspy64.exe\` in an empty folder. Title “RankSpy 64 - Not licensed”, a box for an e-mail address, **Verify**, and a greyed-out **Check rankings**.

Type \`me@example.com\`, Verify. A moment of “Contacting the licence server…”, then: **“Cannot reach the RankSpy licence server. Check your internet connection.”**

Three outcomes exist, and you have seen one: no answer. The other two are “no” and “yes”.

The file is packed: entry point \`140019000\` in \`.lena\`, same stub as the last missions, \`jmp rcx\` at \`140019622\`, OEP \`1400016B0\`. Run it under x64dbg until the window is up and the code is plain in memory. All addresses below are from the unpacked program.
`,
    },
    {
      kind: 'read',
      title: 'Where does it call',
      tldr: 'Break on `connect`. The port and the address are two constants right above it: 3B18 and 7F000001.',
      body: `
Network code on Windows goes through a handful of functions in \`ws2_32.dll\`: \`socket\`, \`connect\`, \`send\`, \`recv\`. Set a breakpoint on \`connect\`, click Verify, and return to the caller. You are inside the routine at \`140001550\`:

- \`14000156B\` \`call [WSAStartup]\`
- \`14000158B\` \`call [socket]\`
- \`1400015A8\` \`mov cx, 3B18\`
- \`1400015AC\` \`call [htons]\`: the **port**, turned into network byte order
- \`1400015B9\` \`mov ecx, 7F000001\`
- \`1400015BE\` \`call [htonl]\`: the **address**
- \`1400015E0\` \`call [connect]\`
- \`14000163B\` \`call [wsprintfA]\`: builds the request text
- \`14000164F\` \`call [send]\`
- \`140001668\` \`call [recv]\`: up to 15 bytes of answer
- \`140001676\` \`cmp byte [reply], 4F\`
- \`140001688\` \`cmp byte [reply+1], 4B\`
- \`140001695\` \`mov byte [1400150B4], 1\`: a flag. Remember it.
- \`14000169C\` \`mov edi, 2\`: return 2

The routine returns **0** when it could not connect, **1** when an answer came that does not pass the two compares, **2** when it does.

An IPv4 address is four bytes, written as four decimal numbers with dots. \`7F000001\` is \`7F.00.00.01\`.
`,
    },
    {
      kind: 'hex',
      title: 'Read the wire',
      intro: 'From the listing: port `3B18`, address `7F000001`, and the answer is compared with `4F` and `4B`.',
      rounds: [
        { ask: 'The port, in decimal?', answer: '15128', hint: '3B18 = 3×4096 + 11×256 + 1×16 + 8.' },
        { ask: 'The address, in the usual dotted form?', answer: '127.0.0.1', hint: '7F is 127. That address always means “this machine”.' },
        { ask: 'The two characters the answer must start with?', answer: 'OK', hint: 'ASCII: 4F is O, 4B is K.' },
      ],
      win: 'You know where it calls and what it wants to hear, and you have not seen a single packet yet.',
    },
    {
      kind: 'read',
      title: 'Be the server',
      tldr: 'Twelve lines of Python listen on the port, print what the client says and answer OK. The untouched program is licensed.',
      body: `
A server check trusts whatever answers on that port. So answer.

\`\`\`python
import socket

srv = socket.socket()
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(('127.0.0.1', 15128))          # the port: mov cx, 3B18      
srv.listen(5)
print('listening on 127.0.0.1:15128')
while True:
    c, _ = srv.accept()
    print('client says:', c.recv(256))
    c.sendall(b'OK\\n')                   # the two bytes the client compares: 4F 4B
    c.close()
\`\`\`

Start it, then click Verify in the **untouched** \`rankspy64.exe\`. The server prints:

\`client says: b'CHECK me@example.com RS64-1E2A7C51\\n'\`

and the program says **“RankSpy 64 - Licensed”**. Check rankings is enabled and works. Not one byte patched.

What we tried against the real program:

- the server answers \`NO\`: “This e-mail address is not registered.”
- it answers \`OKAY whatever\`: licensed. Only the first two bytes are compared.
- it answers lower-case \`ok\`: not registered.

This is **server emulation**, and it is how licence servers, game servers and activation services get replaced. For a real target the server is not on your machine, so you first send the program to yours: an entry in the \`hosts\` file, your own DNS, or a patched host name in the binary. And a vendor who has met this before makes the conversation hard to fake: TLS with a pinned certificate, or an answer **signed** with a private key that only the real server has.
`,
    },
    {
      kind: 'quiz',
      title: 'The signed answer',
      question: 'A vendor signs every server answer with a private key, and the program checks the signature with the public key built into it. What does that change for you?',
      options: [
        'Nothing: your fake server signs its answers with the public key from the program.',
        'Your fake server cannot produce an answer the program accepts, so the work moves back into the client: patch the verification or swap the public key.',
        'The program can no longer be debugged.',
      ],
      answer: 1,
      explain: 'A public key verifies and cannot sign. That is the point of it. So emulation alone is dead, and you are back to patching, which is what the rest of this mission does. You did the key swap once already, in **Why keygens died**.',
    },
    {
      kind: 'read',
      title: 'It remembers',
      tldr: 'After one yes, the program writes `rankspy.ini` and never asks again. Anybody can type that file.',
      body: `
Stop your server. Close RankSpy and start it again: **Licensed**, straight away. Your server would have printed a request, and it is not even running.

There is a new file next to the exe, \`rankspy.ini\`:

\`\`\`
[Licence]
Email=me@example.com
Status=PRO
\`\`\`

The program cached the good answer so that paying users can work offline. Delete the file, write it yourself in Notepad with any address, start the untouched program with no server anywhere: licensed, rankings work. We did exactly that.

A cached licence that is not signed, not encrypted and not tied to the machine is a hole of its own, and it is the first thing to look for in any program that phones home: what does it write after a successful check, and does it believe that file next time?

Delete \`rankspy.ini\` before you go on. From here you are a user with no server and no file.
`,
    },
    {
      kind: 'read',
      title: 'Bypass: it asks, and you ignore the answer',
      tldr: 'Two forced jumps make the program carry on after a “no”. It still calls the server every time.',
      body: `
Back in the code, after the call to the routine from before:

- \`1400013A6\` \`call 140001550\`: ask the server
- \`1400013AB\` \`cmp eax, 2\`
- \`1400013AE\` \`je 14000143E\`: yes → write \`rankspy.ini\`, register
- \`1400013B4\` \`test eax, eax\`
- \`1400013B6\` \`jne 140001486\`: no → “This e-mail address is not registered.”
- below that: no answer → “Cannot reach the RankSpy licence server.”

Force the first jump: \`je\` → \`jmp 14000143E\` (\`0F 84 8A 00 00 00\` → \`E9 8B 00 00 00 90\`). Verify with no server: a pause, then “RankSpy 64 - Licensed”. Click Check rankings: **“Your licence could not be confirmed.”**

A second check. The button handler:

- \`1400013F8\` \`cmp byte [1400150B8], 1\`: licensed?
- \`1400013FF\` \`jne 14000141B\`: no → “could not be confirmed”
- \`140001401\` \`cmp byte [1400150B0], 0\`: was the licence read from \`rankspy.ini\`?
- \`140001408\` \`jne 1400014D5\`: yes → show the rankings
- \`14000140E\` \`test byte [1400150B4], 1\`: did the server say OK in this session?
- \`140001415\` \`jne 1400014D5\`: yes → show the rankings

It asks **why** it is licensed. \`1400150B4\` is the flag from the network routine, the one set only on a real OK. Your forced jump made neither reason true. Force \`140001408\` as well (\`E9 C8 00 00 00 90\`) and the rankings show.

That is a **bypass**. We ran it against a server that says NO: licensed, rankings work, and the server logged the request. The program still phones home on every Verify, with the e-mail address in it. On a real target that request is how a vendor finds cracked copies.
`,
    },
    {
      kind: 'read',
      title: 'Kill: it never asks',
      tldr: 'Find the routine that makes the program registered, list its callers, and pick the one that runs before any server check. One `jne` at 1400012C6.',
      body: `
A program with a licence cache has, somewhere, a decision: “am I registered already? then I do not need the server”. That is the place to patch, because everything behind it is the program’s own honest path.

The good branch at \`14000143E\` ends in \`14000147F\` \`call 1400014F0\`. That routine sets \`1400150B8\`, changes the title to Licensed and enables the button. Call it the **register-me** routine. Who else calls it? In x64dbg, go to \`1400014F0\` and press \`Ctrl+R\` (find references):

- \`14000147F\`: in Verify, after the server said yes
- \`1400012CF\`: in the start-up code

The second one:

- \`1400012BE\` \`call [lstrcmpA]\`: is \`Status\` from \`rankspy.ini\` equal to \`PRO\`?
- \`1400012C4\` \`test eax, eax\`
- \`1400012C6\` \`jne 1400012D4\`: no → skip
- \`1400012C8\` \`mov byte [1400150B0], 1\`: “licence came from the file”
- \`1400012CF\` \`call 1400014F0\`: register-me

NOP the \`jne\` (\`75 0C\` → \`90 90\`) and the program takes the “I have a cached licence” path on every start, file or no file. It sets \`1400150B0\` itself, so the second check from the last step is satisfied without a patch.

We ran it with a listener on the port: licensed from the first second, rankings work, no \`rankspy.ini\` written, and **zero** requests arrived. One patch, and the bypass patches are not needed.
`,
    },
    {
      kind: 'read',
      title: 'Getting two bytes in',
      tldr: 'The file is packed. Unpack and patch, encrypt the patch, or use a loader. The plain loader is too late for this one.',
      body: `
Three deliveries, all run on the real file.

**Unpack, then patch.** The route from **Rebuild the imports**: OEP \`1400016B0\`, Scylla with IAT VA \`140012F28\`, Size \`258\` (66 functions, ws2_32 among them), Dump, Fix Dump. Then \`90 90\` at \`1400012C6\` in the dump.

**Patch the packed file.** As in the last mission: file byte XOR memory byte gives the key byte, and your byte XOR the key byte goes into the file. \`1400012C6\` is file offset \`6C6\`. The next step is that sum.

**A loader.** \`Address1=1400012C6\`, \`Expect1=75 0C\`, \`Patch1=90 90\`. This check runs at start-up, a moment after the stub hands over, and the race from the last mission is real here. We started the plain loader five times. Five times the patch landed in memory and the program said **Not licensed**, because the check had already run. With

\`\`\`
Hold=140019622
HoldBytes=48 FF E1
\`\`\`

the loader parks the stub on its last jump, patches, and lets go: licensed every time.
`,
    },
    {
      kind: 'hex',
      title: 'Encrypt the kill',
      intro: 'All numbers hex. In memory after unpacking, `1400012C6` holds `75 0C`. Open the packed file in a hex editor at offset `6C6`.',
      rounds: [
        { ask: 'The two bytes in the file at offset 6C6?', answer: '9E F6', hint: 'HxD: Ctrl+G, 6C6.' },
        { ask: 'The two key bytes? (file XOR memory)', answer: 'EB FA', hint: '9E XOR 75, F6 XOR 0C.' },
        { ask: 'The two bytes to write into the file so that memory gets `90 90`?', answer: '7B 6A', hint: '90 XOR EB, 90 XOR FA.' },
      ],
      win: 'We wrote `7B 6A` at 6C6: licensed at start, and the listener never heard from it.',
    },
    {
      kind: 'upload',
      title: 'Hand it over',
      intro: 'Upload the kill, in any of the three forms: the unpacked and patched exe, the packed exe with the encrypted patch, or a `loader.ini` that wins the race.',
      accept: '.exe,.ini,.txt',
      check: checkRankspyKill,
      hints: [
        'One patch: the `jne` at `1400012C6`, bytes `75 0C`, becomes `90 90`.',
        'Packed file: write `7B 6A` at file offset `6C6`.',
        'Loader: `Target=rankspy64.exe`, `Hold=140019622`, `HoldBytes=48 FF E1`, `Address1=1400012C6`, `Expect1=75 0C`, `Patch1=90 90`.',
      ],
      win: 'Licensed from the first second, and it tells nobody.',
    },
    {
      kind: 'chat',
      title: 'Quiet',
      lines: [
        { who: 'patchwork', text: 'ran it with a sniffer on. nothing leaves. released.' },
        { who: 'kestrel', text: 'bypass means it still asks and you ignore the answer. kill means it never asks. always go for the kill. a cracked copy that phones home with an address in the request is a present to the vendor.' },
        { who: 'mov_eax', text: 'next one looks at its own bytes before it does anything else. change one and it knows.' },
      ],
    },
  ],
}
