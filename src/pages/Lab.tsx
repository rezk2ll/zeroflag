import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

type Row = [string, string, string?]
interface Sheet {
  id: string
  title: string
  head: string[]
  rows: Row[]
  note?: string
}

const BOX: [string, string][] = [
  ['A VM, not your daily PC', 'Windows 10 or 11, 64-bit, in VMware Workstation or VirtualBox. 4 cores and 6 GB of RAM is enough. You will run patched, packed and half-broken programs all day. Do that somewhere you can throw away.'],
  ['One install script', 'FLARE-VM is a set of install scripts from Mandiant that turns a fresh Windows into a reversing box: x64dbg, Ghidra, Detect It Easy, PE-bear, Sysinternals, dnSpyEx and a few hundred more. Run it once, go for a walk.'],
  ['Snapshot it', 'When everything is installed and set up, take a snapshot and call it `clean`. Break something, revert, carry on. That snapshot is the most useful tool on the box.'],
  ['Defender off inside the VM', 'Packers and patched files look like malware to an antivirus, because malware uses the same tricks. Inside the VM, switch Defender off, or it eats your work mid-mission.'],
  ['One work folder', '`C:\\ra`. Targets, scripts, dumps and keygens all go there. Keep an untouched copy of every target next to the one you are cutting up. The Vault always has a fresh one.'],
  ['Clipboard on', 'Copy and paste between host and VM, both ways. You will paste addresses, serials and 256-digit licences all the time.'],
]

const TOOLS: Row[] = [
  ['x64dbg', 'The debugger. Everything from Act 1 on runs through it.', 'Act 1'],
  ['Ghidra', 'Disassembler and decompiler, free. Turns a function into C you can read.', 'Act 3'],
  ['IDA Free', 'A second opinion when Ghidra’s decompiler output looks wrong.', 'Act 3'],
  ['Detect It Easy', 'First thing you run on a new target: compiler, packer, protector.', 'Act 2'],
  ['PE-bear', 'PE headers and the section table. Where a virtual address is in the file.', 'Act 1'],
  ['ImHex or HxD', 'Hex editor. For patches without a debugger and for looking at raw data.', 'Act 1'],
  ['Python 3', 'Keygens, patchers, disassemblers for VMs. With `pip install z3-solver` for the solver missions.', 'Act 1 / Act 4'],
  ['Procmon, Process Explorer', 'Which files and registry keys a program touches. How trials remember you.', 'Act 1'],
  ['dnSpyEx', '.NET decompiler and debugger in one.', 'Act 1'],
  ['Scylla', 'Dumps an unpacked program from memory and rebuilds its imports. Ships inside x64dbg.', 'Act 2'],
  ['ScyllaHide', 'Hides the debugger from anti-debug tricks. Keep it OFF while you are learning those tricks, or the lesson does nothing.', 'Act 2'],
  ['ret-sync', 'Links x64dbg and Ghidra: step in the debugger, the decompiler follows. Type `!sync` in x64dbg, Alt+S in Ghidra.', 'Act 3'],
  ['xAnalyzer', 'x64dbg plugin that writes the argument names next to every API call.', 'Act 1'],
]

const SHEETS: Sheet[] = [
  {
    id: 'keys',
    title: 'x64dbg keys',
    head: ['Key', 'What it does'],
    rows: [
      ['F9', 'Run, until a breakpoint or an exception'],
      ['F7 / F8', 'Step into / step over'],
      ['Ctrl+F9', 'Run until this function returns'],
      ['Alt+F9', 'Run back to the program’s own code, out of the DLLs'],
      ['F4', 'Run to the selected line'],
      ['F2', 'Software breakpoint on the selected line (writes a `CC` byte)'],
      ['Ctrl+F2', 'Restart the program'],
      ['Ctrl+G', 'Go to an address or expression: `140001040`, `rax`, `MessageBoxA`'],
      ['Space', 'Assemble: type a new instruction over the selected one'],
      ['Ctrl+P', 'Patches window, with **Patch File** to save the exe'],
      ['Enter', 'Follow a jump or call to its target'],
      ['* (numpad)', 'Back to RIP, the instruction that runs next'],
      ['Alt+L / Alt+C', 'Log tab / back to the CPU tab'],
      ['Alt+M / Alt+B', 'Memory map / breakpoint list'],
    ],
  },
  {
    id: 'cmds',
    title: 'x64dbg commands the missions use',
    head: ['Command', 'What it does'],
    note: 'All of these were run in x64dbg against the mission targets. Numbers are hex.',
    rows: [
      ['init "C:\\ra\\x.exe", "name serial"', 'Start a program with arguments. Works however your x64dbg is set up'],
      ['setcommandline "x.exe name serial"', 'Change the arguments of the loaded program. Only works at the very first stop (the system breakpoint)'],
      ['bp 140001040', 'Software breakpoint'],
      ['bc', 'Delete all software breakpoints'],
      ['bph 140001040, x', 'Hardware breakpoint on execute. Set it at the entry point, not at the system breakpoint'],
      ['bph 14000F000, r, 1', 'Hardware breakpoint when that byte is read or written. Stops after the instruction that did it'],
      ['bphc 14000F000', 'Remove a hardware breakpoint'],
      ['log "{x:eax} {p:[rsi+30]}"', 'Print to the Log tab. `{x:…}` hex, `{p:…}` full pointer, `dword:[…]` and `qword:[…]` read memory'],
      ['SetBreakpointCondition addr, 0', 'Make a breakpoint never stop'],
      ['SetBreakpointLog addr, "text"', '…and log on every hit instead. Together: a trace point'],
      ['byte:[1400011FC] = EB', 'Write a byte into memory'],
      ['cip = 1400011E7', 'Move the instruction pointer'],
      ['rcx = 1', 'Set a register'],
      ['sto', 'Step over, from a script'],
      ['savedata "C:\\ra\\n.bin", 14000F0A0, 80', 'Dump memory to a file: address, length'],
      ['scriptexec "C:\\ra\\trace.txt"', 'Run a script file. Scripts have variables (`$i`), `cmp`, jumps, labels, `call` and `ret`'],
    ],
  },
  {
    id: 'conv',
    title: 'Calling convention, 64-bit Windows',
    head: ['What', 'Where'],
    note: 'Stop on a call and read RCX, RDX, R8, R9: those are the arguments. Step over it and RAX is the answer. Writing a 32-bit register (EAX) clears the top half of the 64-bit one.',
    rows: [
      ['Arguments 1 to 4', 'RCX, RDX, R8, R9'],
      ['Arguments 5 and up', 'On the stack: `[rsp+20]`, `[rsp+28]`… at the `call` instruction'],
      ['Return value', 'RAX (EAX for an int or BOOL)'],
      ['A call may destroy', 'RAX, RCX, RDX, R8 to R11'],
      ['A call must keep', 'RBX, RBP, RSI, RDI, RSP, R12 to R15'],
    ],
  },
  {
    id: 'jumps',
    title: 'Jumps and their bytes',
    head: ['Jump', 'Taken when', 'Short / near bytes'],
    note: 'A jump’s distance counts from the end of the jump instruction. `test eax, eax` + `je`: jump if EAX is 0.',
    rows: [
      ['je / jz', 'ZF = 1: equal, or result zero', '74 xx / 0F 84 + 4 bytes'],
      ['jne / jnz', 'ZF = 0', '75 xx / 0F 85 + 4 bytes'],
      ['jl / jge', 'signed: less / greater or equal', '7C / 7D'],
      ['jle / jg', 'signed: less or equal / greater', '7E / 7F'],
      ['jb / jae', 'unsigned: below / above or equal', '72 / 73'],
      ['jbe / ja', 'unsigned: below or equal / above', '76 / 77'],
      ['js / jns', 'result negative / not negative', '78 / 79'],
      ['jmp', 'always', 'EB xx / E9 + 4 bytes'],
    ],
  },
  {
    id: 'ops',
    title: 'Bytes worth knowing',
    head: ['Bytes', 'Instruction'],
    rows: [
      ['90', 'nop'],
      ['C3', 'ret'],
      ['CC', 'int3: what F2 writes'],
      ['31 C0 or 33 C0', 'xor eax, eax: EAX = 0'],
      ['B8 01 00 00 00', 'mov eax, 1'],
      ['31 C0 C3', 'xor eax, eax / ret: a function that answers 0'],
      ['B8 01 00 00 00 C3', 'mov eax, 1 / ret: a function that answers 1'],
      ['B0 01', 'mov al, 1'],
      ['85 C0', 'test eax, eax'],
      ['E8 + 4 bytes', 'call, relative'],
      ['FF 15 + 4 bytes', 'call through the import table: an API call'],
      ['EB FE', 'jmp to itself: an endless loop, handy for attaching a debugger'],
    ],
  },
  {
    id: 'pe',
    title: 'Address in memory → offset in the file',
    head: ['Step', 'Value'],
    note: 'PE-bear shows the section table of any exe.',
    rows: [
      ['Formula', 'offset = VA − image base − section’s virtual address + section’s raw pointer'],
      ['Example', 'Image base `140000000`, `.text` at virtual `1000` and raw `400`'],
      ['So', 'VA `1400011A8` is file offset `11A8 − 1000 + 400` = `5A8`'],
    ],
  },
  {
    id: 'api',
    title: 'Windows functions you will break on',
    head: ['Function', 'Arguments (RCX, RDX, R8, R9)', 'Why you care'],
    note: 'Names ending in A take plain text, in W wide (UTF-16) text. Try both when a breakpoint does not hit.',
    rows: [
      ['MessageBoxA', 'window, text, caption, type', 'Goodboy and badboy messages. Break here, look who called'],
      ['GetDlgItemTextA', 'dialog, control id, buffer, max', 'The program reads what you typed. The buffer is your serial'],
      ['GetWindowTextA', 'window, buffer, max', 'Same, other way of asking'],
      ['lstrcmpA / strcmp', 'text 1, text 2', '0 means equal. The classic place to fish a serial'],
      ['lstrlenA / strlen', 'text', 'Length checks on name and serial'],
      ['wsprintfA / sprintf', 'buffer, format, values…', 'Builds the right serial as text'],
      ['CreateFileA', 'file name, access, share, …', 'Keyfiles. Returns a handle, or −1 if the file is not there'],
      ['ReadFile', 'handle, buffer, bytes to read, bytes read', 'What the keyfile check looks at'],
      ['RegOpenKeyExA / RegQueryValueExA', 'key, name, …', 'Licences and trial counters in the registry'],
      ['GetSystemTime / GetTickCount', '(time)', 'Trials, and timing checks against debuggers'],
      ['IsDebuggerPresent', 'none', 'Returns non-zero under a debugger. The first anti-debug trick everybody meets'],
      ['VirtualProtect', 'address, size, new protection, old', 'Unpackers make memory writable or executable through this'],
      ['GetModuleHandleA', 'module name, or 0 for the exe', 'Returns where the exe is loaded. Self-checking code starts here'],
    ],
  },
]

function render(text: string) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((part, i) =>
    part.startsWith('`') ? (
      <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">
        {part.slice(1, -1)}
      </code>
    ) : part.startsWith('**') ? (
      <strong key={i} className="text-foreground">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  )
}

export default function Lab() {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const hit = (r: Row) => !needle || r.some((c) => c?.toLowerCase().includes(needle))
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">The Lab</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          How the crew sets up a box, what is on it, and the sheet everybody keeps open on the second screen.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Build the box</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {BOX.map(([t, b]) => (
            <Card key={t}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{t}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-muted-foreground">{render(b)}</CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Set x64dbg up once</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <p>{render('**Options → Preferences → Events** decides where x64dbg stops on its own: System Breakpoint, Entry Breakpoint, TLS Callbacks. A change counts from the next restart. Many people switch the system breakpoint off, because the entry point is where the program’s own code starts.')}</p>
            <p>{render('If yours is off, `setcommandline` comes too late: by the first stop the program has already read its arguments. Start console targets with `init "C:\\ra\\x.exe", "name serial"` instead. That works with any setting.')}</p>
            <p>{render('**Options → Theme** for dark. And keep ScyllaHide on a profile that hides nothing until a mission tells you otherwise.')}</p>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">What is on it</h2>
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <tbody>
              {TOOLS.map(([name, what, from]) => (
                <tr key={name} className="border-b last:border-0">
                  <td className="w-44 px-3 py-2 align-top font-medium">{name}</td>
                  <td className="px-3 py-2 text-muted-foreground">{render(what)}</td>
                  <td className="hidden w-28 px-3 py-2 text-right align-top text-xs text-muted-foreground sm:table-cell">{from}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight">Cheat sheet</h2>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="filter: jne, hardware, RCX…" className="w-64" spellCheck={false} aria-label="Filter the cheat sheet" />
        </div>
        {SHEETS.map((s) => {
          const rows = s.rows.filter(hit)
          if (!rows.length) return null
          return (
            <div key={s.id} className="space-y-1.5">
              <h3 className="text-sm font-semibold">{s.title}</h3>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                      {s.head.map((h) => (
                        <th key={h} className="px-3 py-1.5 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r[0]} className="border-b last:border-0">
                        <td className="whitespace-nowrap px-3 py-1.5 align-top font-mono text-[13px]">{r[0]}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">{render(r[1])}</td>
                        {s.head.length > 2 && <td className="px-3 py-1.5 text-muted-foreground">{render(r[2] ?? '')}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {s.note && !needle && <p className="text-xs leading-relaxed text-muted-foreground">{render(s.note)}</p>}
            </div>
          )
        })}
      </section>
    </div>
  )
}
