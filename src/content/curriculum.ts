// The whole road, zero to hero. Missions marked 'soon' are planned and already have their target in the Vault where one is named.
import { bootcamp } from './missions/bootcamp'
import { classic } from './missions/classic'
import type { Act, Mission } from './types'

const soon = (id: string, title: string, brief: string, skills: string[], binary?: string, minutes = 25, xp = 250): Mission => ({
  id,
  title,
  brief,
  skills,
  binary,
  minutes,
  xp,
  status: 'soon',
})

export const ACTS: Act[] = [
  {
    id: 'boot',
    no: 0,
    title: 'Boot camp',
    era: 'In your browser',
    blurb: 'From “what is a byte” to your first crack, in a debugger that runs on this page. Nothing to install.',
    missions: bootcamp,
  },
  {
    id: 'classic',
    no: 1,
    title: 'The classic era',
    era: '2000s · x64dbg',
    blurb: 'Real programs and a real debugger. Patches, nags, trials, keyfiles, serials and keygens: the craft Lena151 taught, on 64-bit targets.',
    missions: [
      ...classic,
      soon('c05', 'Kill the nag', 'A nag screen at start and at exit, and a PE header that fights back.', ['nag removal', 'PE header'], 'registerme64.exe'),
      soon('c06', 'Make it look right', 'Crack it, then fix the title bar and the About box so nobody can tell.', ['aesthetic patching'], 'phonebook64.exe'),
      soon('c07', 'Thirty days', 'A trial that counts down. Compare a good run with a bad one and find where they split.', ['trials', 'run comparison'], 'trial64.exe'),
      soon('c08', 'Follow the API', 'When the strings are gone, break on the Windows functions the check must call.', ['API breakpoints', 'double checks'], 'cleaner64.exe'),
      soon('c09', 'Address arithmetic', 'VA, RVA and file offset: patch a program with nothing but a hex editor.', ['PE format', 'hex editing'], 'typewriter64.exe'),
      soon('c10', 'Not native', 'A .NET program doesn’t hide much. Decompile it back to source with dnSpy.', ['.NET', 'dnSpy'], 'crackme64net.exe'),
      soon('c11', 'One patch is not enough', 'A program that checks in five places. Guide it with several patches.', ['multi-patching'], 'planner64.exe'),
      soon('c12', 'Code cave', 'No room for your patch? Write it in an empty corner and jump there.', ['inline patching', 'code caves'], 'menustudio64.exe'),
    ],
  },
  {
    id: 'shells',
    no: 2,
    title: 'Shells and tricks',
    era: '2000s–2010s · packers, protectors, anti-debug',
    blurb: 'The program is wrapped, encrypted, and looks for your debugger. Unpack it, rebuild it, and switch the tricks off one by one.',
    missions: [
      soon('s01', 'Code that changes itself', 'The check is encrypted until the moment it runs.', ['self-modifying code', 'memory breakpoints'], 'smc64.exe'),
      soon('s02', 'Debugger detected', 'PEB flags, NtQueryInformationProcess, timing, hidden threads: how a program notices you, and how to stay invisible.', ['anti-debug', 'ScyllaHide', 'PEB'], 'antidebug64.exe'),
      soon('s03', 'Find the OEP', 'A packed program: let it unpack itself, stop at the original entry point, dump it.', ['unpacking', 'OEP', 'dumping'], 'unpackme64.exe', 30, 350),
      soon('s04', 'Rebuild the imports', 'The dump doesn’t run. Find the import table and repair it.', ['IAT', 'Scylla'], 'importme64.exe', 30, 350),
      soon('s05', 'Redirected', 'The protector answers API calls itself. Send them back where they belong.', ['API redirection'], 'redirectme64.exe', 35, 400),
      soon('s06', 'Stolen bytes', 'The first instructions of the program are missing. The protector took them.', ['stolen bytes'], 'stolenme64.exe', 35, 400),
      soon('s07', 'Patch it while it runs', 'Too well protected to patch on disk? Write a loader that patches it in memory.', ['loaders', 'WriteProcessMemory'], 'regclean64.exe', 30, 350),
      soon('s08', 'Phone home', 'The licence check asks a server. Fake the answer, then remove the question.', ['server checks'], 'rankspy64.exe', 30, 350),
      soon('s09', 'It checks itself', 'Change one byte and the program knows. Find the checksum, then the checksum of the checksum.', ['CRC', 'integrity checks'], 'spyguard64.exe', 35, 400),
      soon('s10', 'Polymorphic', 'The decryptor is different in every copy. Patch code that doesn’t exist yet.', ['polymorphism', 'inline patching'], 'buttonsmith64.exe', 40, 450),
      soon('s11', 'Before main', 'Code that runs before the entry point: TLS callbacks and DLL tricks.', ['TLS callbacks', 'DLLs'], 'starfield64.exe', 35, 400),
      soon('s12', 'Layers', 'A protector inside a packer, with junk code between you and the OEP. Script your way through.', ['multi-layer unpacking', 'x64dbg scripts'], 'worldclock64.exe', 50, 550),
      soon('s13', 'Hide and seek', 'Junk bytes, exception handlers as jumps, and a keyfile that contains code.', ['obfuscation', 'exception handlers'], 'hideme64.exe', 45, 500),
      soon('s14', 'Nanomites', 'The jumps are gone. A parent process debugs its own child and decides every branch.', ['nanomites', 'self-debugging'], undefined, 60, 650),
      soon('s15', 'No imports, no strings', 'APIs found by hash at run time, Windows called by raw syscall number. Nothing for your breakpoints to hold on to.', ['API hashing', 'direct syscalls'], undefined, 60, 650),
    ],
  },
  {
    id: 'decomp',
    no: 3,
    title: 'The decompiler changes everything',
    era: '2019 → today · Ghidra, scripting, automation',
    blurb: 'For decades crackers read assembly line by line. Then a free decompiler arrived. Work the modern way: read C, script the tools, and let solvers and emulators do what used to take days.',
    missions: [
      soon('d01', 'Ghidra, first contact', 'Load KeygenMe again and get its algorithm as C in five minutes.', ['Ghidra', 'decompiler'], 'keygenme64.exe', 20, 250),
      soon('d02', 'Name things', 'Rename, retype, add structs: turn decompiler noise into readable code.', ['types', 'structs', 'x64 calling convention'], 'weekplanner64.exe'),
      soon('d03', 'Keygen from pseudo-code', 'Lift a longer algorithm from the decompiler and port it to Python.', ['keygenning', 'Python'], 'timeclock64.exe', 35, 400),
      soon('d04', 'Script the tools', 'Ghidra scripts and x64dbg scripts: decrypt every string in a program with twenty lines.', ['Ghidra scripting', 'x64dbg scripts'], undefined, 40, 450),
      soon('d05', 'Hook it live', 'Change what a running program sees, with Frida, without patching a byte.', ['Frida', 'dynamic instrumentation'], undefined, 40, 450),
      soon('d06', 'Emulate the hard part', 'Cut one function out of a protected program and run it in Unicorn, with your own inputs.', ['Unicorn', 'emulation'], undefined, 45, 500),
      soon('d07', 'Let the solver do it', 'Give the check to a symbolic execution engine and ask it for the serial.', ['angr', 'Z3', 'symbolic execution'], undefined, 50, 550),
      soon('d08', 'Follow the data', 'Taint the serial and watch which instructions ever touch it. Everything else is noise.', ['taint analysis', 'tracing'], undefined, 50, 550),
      soon('d09', 'Go back in time', 'Record a run once, then debug it backwards from the badboy to the cause.', ['time-travel debugging', 'WinDbg TTD'], undefined, 40, 450),
      soon('d10', 'What did they fix?', 'Compare two versions of a program and find the one check that changed.', ['binary diffing'], undefined, 35, 400),
    ],
  },
  {
    id: 'modern',
    no: 4,
    title: 'Modern protections',
    era: '2010s → today · obfuscators, VMs, anti-tamper',
    blurb: 'How today’s protections work, and how they are beaten: public-key licences, white-box crypto, obfuscating compilers, code virtualisation, anti-tamper. On our own protectors, built on the same ideas as the commercial ones.',
    missions: [
      soon('m01', 'Why keygens died', 'A licence signed with a private key can’t be keygenned. So what do crackers do instead?', ['RSA / ECC licences', 'key replacement'], undefined, 40, 500),
      soon('m02', 'The key is in the tables', 'White-box AES: the key is dissolved into lookup tables. Get it back with fault injection.', ['white-box crypto', 'DFA'], undefined, 90, 900),
      soon('m03', 'Opaque', 'Branches that always go one way, written so nobody can tell. Prove them with a solver and delete them.', ['opaque predicates', 'SMT'], undefined, 50, 600),
      soon('m04', 'Flattened', 'Every block of the function hangs off one big switch. Recover the real control flow with a script.', ['control-flow flattening', 'deobfuscation scripts'], undefined, 75, 800),
      soon('m05', 'Arithmetic that lies', 'Mixed boolean-arithmetic turns x + y into a line of nonsense. Simplify it by synthesis.', ['MBA', 'program synthesis'], undefined, 60, 700),
      soon('m06', 'Build a VM', 'Write a small virtual-machine protector yourself. You can’t break what you don’t understand.', ['code virtualisation'], undefined, 75, 800),
      soon('m07', 'Break a VM', 'A check that runs inside a custom virtual CPU. Find the handlers, write the disassembler.', ['devirtualisation', 'handler analysis'], undefined, 90, 1000),
      soon('m08', 'Break a better VM', 'Handlers that mutate, encrypted bytecode, a VM inside a VM. Lift a trace to readable code.', ['trace lifting', 'nested VMs'], undefined, 120, 1300),
      soon('m09', 'Guards guarding guards', 'Fifty checksums that verify each other. Patch one and the rest notice. Take the whole web down.', ['anti-tamper', 'integrity webs'], undefined, 90, 1000),
      soon('m10', 'Bound to the machine', 'A licence token tied to your hardware and checked by virtualised code: the idea behind Denuvo.', ['hardware binding', 'licence tokens'], undefined, 90, 1000),
      soon('m11', 'Triggers', 'The check that fires an hour into the program, in fifty places. Find them all before they fire.', ['delayed triggers', 'coverage'], undefined, 90, 1000),
      soon('m12', 'Ring 0 is watching', 'A kernel driver that guards the program. Reverse the driver and see what it can and can’t see.', ['driver reversing', 'anti-cheat concepts'], undefined, 120, 1300),
    ],
  },
  {
    id: 'hero',
    no: 5,
    title: 'Hero',
    era: 'Capstone',
    blurb: 'Everything together, and what the skills are for outside the crew.',
    missions: [
      soon('h01', 'Operation Glasshouse', 'The capstone: our own Denuvo-style protection around a small game. Packed, virtualised, hardware-bound, guarded, with triggers.', ['everything'], undefined, 240, 2500),
      soon('h02', 'Write the protector', 'Switch sides. Build a protector and let the crew attack it.', ['protector design'], undefined, 180, 1500),
      soon('h03', 'The same skills, for good', 'Unpack a (harmless, home-made) malware sample and write the report.', ['malware analysis'], undefined, 90, 900),
      soon('h04', 'Find the bug', 'Reverse a file parser, find the memory bug, prove it.', ['vulnerability research'], undefined, 90, 900),
    ],
  },
]

export const ALL: Mission[] = ACTS.flatMap((a) => a.missions)
export const PLAYABLE = ALL.filter((m) => m.status === 'playable')
export const findMission = (id: string) => ALL.find((m) => m.id === id)
export const actOf = (id: string) => ACTS.find((a) => a.missions.some((m) => m.id === id))
export function nextMission(id: string): Mission | undefined {
  const i = PLAYABLE.findIndex((m) => m.id === id)
  return i >= 0 ? PLAYABLE[i + 1] : undefined
}
/** a mission opens when the playable one before it is done */
export function unlocked(id: string, done: Record<string, unknown>): boolean {
  const i = PLAYABLE.findIndex((m) => m.id === id)
  return i === 0 || (i > 0 && !!done[PLAYABLE[i - 1].id])
}
