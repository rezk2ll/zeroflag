// Act 3: the decompiler and the tools around it. What the missions quote from a tool must be that tool's real output.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COURIER_NOTE, checkCourier, checkNotesPoc, courierOpen, notesRun } from '@/lib/checks'
import { LOCKBOX, lockboxPinOk, lockboxVault, mazeCode, relaySerial, tumblerCheck, tumblerKey } from '@/lib/checks'
import { WHISPER_STRINGS, checkWhisperStrings, keygenmeSerial, timeclockSerial, weekplannerSerial, whisperDecrypt } from '@/lib/checks'
import { d01 } from '@/content/missions/d01'
import { d02 } from '@/content/missions/d02'
import { D03_ID, d03 } from '@/content/missions/d03'
import { d04 } from '@/content/missions/d04'
import { d05 } from '@/content/missions/d05'
import { d06 } from '@/content/missions/d06'
import { d07 } from '@/content/missions/d07'
import { d08 } from '@/content/missions/d08'
import { d09 } from '@/content/missions/d09'
import { d10 } from '@/content/missions/d10'

type Step = { kind: string; body?: string; rounds?: { answer: string }[] }
const answers = (m: { steps: unknown[] }) => (m.steps as Step[]).filter((s) => s.kind === 'hex').flatMap((s) => s.rounds!.map((r) => r.answer))
const fixture = (n: string) => readFileSync(`tests/fixtures/${n}`, 'utf8').replace(/\r/g, '')
/** every line of the fenced blocks with this language tag ('' = no tag), trimmed */
const quoted = (m: { steps: unknown[] }, lang: string) => {
  const out: string[] = []
  for (const s of m.steps as Step[]) {
    let open: string | null = null
    for (const line of (s.body ?? '').split('\n')) {
      if (line.startsWith('```')) open = open === null ? line.slice(3).trim() : null
      else if (open === lang && line.trim()) out.push(line.trim())
    }
  }
  return out
}
const hexOf = (f: Uint8Array, at: number, n: number) => [...f.slice(at, at + n)].map((b) => b.toString(16).padStart(2, '0')).join(' ')
const linesOf = (...texts: string[]) => new Set(texts.flatMap((t) => t.split('\n').map((l) => l.trim())))

describe('d01 Ghidra, first contact (keygenme64.exe)', () => {
  const before = fixture('ghidra/keygenme64_before.c')
  const after = fixture('ghidra/keygenme64_after.c')
  it('quotes only C that Ghidra really printed', () => {
    const real = linesOf(before, after)
    const q = quoted(d01, 'c')
    expect(q.length).toBeGreaterThan(30)
    for (const l of q) expect(real.has(l), l).toBe(true)
  })
  it('shows the gap and the fix as they came out', () => {
    expect(before).toContain('wsprintfA(local_88,"%u-%X");')
    expect(before).not.toContain('>> 1')
    expect(after).toContain('wsprintfA(local_88,"%u-%X",uVar36,uVar33 * 100);')
    expect(after).toContain('iVar35 = (uint)(bVar48 >> 1) + iVar35 + (uint)bVar48 * (uint)bVar48;')
    expect([before.trim().split('\n').length, after.trim().split('\n').length]).toEqual([51, 206])
  })
  it('does the sums and names the serials that the real program accepted', () => {
    expect(answers(d01)).toEqual(['9457', '19110', '37917', 'c8'])
    expect(keygenmeSerial('ab')).toBe('37917-C8')
    expect((19110 * 2) ^ 0x151).toBe(37917)
    expect(keygenmeSerial('Lena')).toBe('151013-190')
    expect(keygenmeSerial('kestrel')).toBe('584820-2BC')
    expect(keygenmeSerial('patchwork')).toBe('966753-384')
    expect(keygenmeSerial('All Reversers Everywhere')).toBe('5985057-960')
  })
})

/** the tool arguments ("c:...", "data:...", "proto:...", "sig:...") a mission shows */
const toolArgs = (m: { steps: unknown[] }) => (m.steps as Step[]).flatMap((s) => [...(s.body ?? '').matchAll(/"((?:c|data|proto|sig):[^"]+)"/g)].map((x) => x[1]))

describe('d02 Name things (weekplanner64.exe)', () => {
  const before = fixture('ghidra/weekplanner64_before.c')
  const after = fixture('ghidra/weekplanner64_after.c')
  it('quotes only C that Ghidra really printed', () => {
    const real = linesOf(before, after)
    const q = quoted(d02, 'c')
    expect(q.length).toBeGreaterThan(70)
    for (const l of q) expect(real.has(l), l).toBe(true)
    expect(after).toContain('pRVar2 = (Registration *)(pRVar2->name + 1);')
    expect(before).toContain('wsprintfA(local_38,"%lu");')
    expect(after).toContain('return pPVar1->k;')
  })
  it('shows the tool arguments the proof ran', () => {
    const proof = readFileSync('targets/solutions/test_weekplanner64_ghidra.py', 'utf8')
    const args = toolArgs(d02)
    expect(new Set(args).size).toBe(13)
    for (const a of args) expect(proof.includes(`'${a}'`), a).toBe(true)
  })
  it('does the sums and names serials the real program accepted', () => {
    expect(answers(d02)).toEqual(['140015104', '140015144', '80', '198', '495000', '494997'])
    expect(weekplannerSerial('abc')).toBe('WPK-494997')
    expect(weekplannerSerial('Lena')).toBe('WPK-719996')
    expect(weekplannerSerial('kestrel')).toBe('WPK-1344993')
    expect(weekplannerSerial('mov_eax')).toBe('WPK-1397493')
    expect(weekplannerSerial('patchwork')).toBe('WPK-1727491')
    expect(weekplannerSerial('Off By One')).toBe('WPK-1499992')
    expect(weekplannerSerial('OFFBYONE')).toBe('WPK-1499992')
    expect((0x61 + 0x9f) & 0xff).toBe(0)
    const exe = new Uint8Array(readFileSync('public/bin/weekplanner64.exe'))
    expect(String.fromCharCode(...exe.slice(0xd890 + 24, 0xd890 + 26))).toBe('WP')
    expect(exe[0xd890 + 28] | (exe[0xd890 + 29] << 8)).toBe(0x9c4)
  })
})

describe('d03 Keygen from pseudo-code (timeclock64.exe)', () => {
  const before = fixture('ghidra/timeclock64_before.c')
  const after = fixture('ghidra/timeclock64_after.c')
  const tool = readFileSync('targets/tools/timeclock_keygen.py', 'utf8').replace(/\r/g, '')
  it('quotes only C that Ghidra really printed', () => {
    const real = linesOf(before, after)
    const q = quoted(d03, 'c')
    expect(q.length).toBeGreaterThan(30)
    for (const l of q) expect(real.has(l), l).toBe(true)
    expect(before).toContain('FUN_140001760();')
    expect(before).toContain('wsprintfA(param_1,"%lu");')
  })
  it('prints the keygen that ran against the real program, and serves the same file', () => {
    const body = (d03.steps as Step[]).map((s) => s.body ?? '').join('\n')
    expect(body).toContain(tool)
    expect(readFileSync('public/bin/timeclock_keygen.py', 'utf8').replace(/\r/g, '')).toBe(tool)
    expect(readFileSync('public/bin/ghidra_decompile.py', 'utf8')).toBe(readFileSync('targets/tools/ghidra_decompile.py', 'utf8'))
    expect(body).toContain('538531-TC-G9PA8-F9BAS-E9F5F-MZNLF-LZSF5')
  })
  it('gives the serials the real program accepted', () => {
    expect(D03_ID).toBe('C0DE5EED')
    expect(timeclockSerial('kestrel', 'C0DE5EED')).toBe('538531-TC-G9PA8-F9BAS-E9F5F-MZNLF-LZSF5')
    expect(timeclockSerial('patchwork', '0BADF00D')).toBe('691682-TC-SLFW2-V6BP9-UGQTF-7SMFK-6UR26')
    expect(timeclockSerial('Lena', '00000000')).toBe('288284-TC-FJ2V8-GAXVM-HJTK6-JAQKK-KJL93')
    expect(timeclockSerial('abc', 'C0DE5EED').split('-')[0]).toBe('198195')
    expect(answers(d03)).toEqual(['1808', '2b5a5', '2b5e6', '6', 'g'])
    expect(3 * 0x101 + 0x1505).toBe(0x1808)
    expect(0x1505 * 0x21).toBe(0x2b5a5)
    expect(0x2b5a5 ^ 0x43).toBe(0x2b5e6)
    expect(0x5e037e6 & 0x1f).toBe(6)
  })
  it('is right about the missing mask: the letters come out the same without it', () => {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    for (const id of ['C0DE5EED', '0BADF00D', 'FFFFFFFF', '00000000']) {
      const groups: string[] = []
      for (let g = 0n; g < 5n; g++) {
        let x = g * 0x101n + 0x1505n
        for (const ch of id) x = BigInt(ch.charCodeAt(0)) ^ (x * 0x21n) // never masked
        groups.push([0n, 5n, 10n, 15n, 20n].map((s) => A[Number((x >> s) & 0x1fn)]).join(''))
      }
      expect(groups.join('-')).toBe(timeclockSerial('x', id).split('-TC-')[1])
    }
  })
})

describe('d04 Script the tools (whisper64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/whisper64.exe'))
  const text = (n: string) => readFileSync(n, 'utf8').replace(/\r/g, '')
  const body = (d04.steps as Step[]).map((s) => s.body ?? '').join('\n')
  const enc = (s: string) => new TextEncoder().encode(s)
  it('has 22 strings in the file, none readable, and the list is right', () => {
    expect(WHISPER_STRINGS.length).toBe(22)
    const raw = Buffer.from(exe).toString('latin1')
    WHISPER_STRINGS.forEach((s, i) => {
      expect(whisperDecrypt(exe, i)).toBe(s)
      expect(raw.includes(s)).toBe(false)
    })
    const gen = text('targets/whisper_gen.py')
    for (const s of WHISPER_STRINGS) expect(gen.includes(`'${s.replace(/\\/g, '\\\\')}'`), s).toBe(true)
  })
  it('prints the three scripts that were run, and serves the same files', () => {
    for (const f of ['whisper_strings.py', 'whisper_log.txt', 'whisper_all.txt']) {
      expect(body).toContain(text(`targets/tools/${f}`))
      expect(text(`public/bin/${f}`)).toBe(text(`targets/tools/${f}`))
    }
  })
  it('quotes only output the tools really gave', () => {
    const real = linesOf(fixture('whisper/whisper64_ghidra.txt'), fixture('whisper/x64dbg_log.txt'), fixture('whisper/x64dbg_all.txt'), fixture('whisper/decompile.c'))
    const scripts = linesOf(text('targets/tools/whisper_log.txt'), text('targets/tools/whisper_all.txt'))
    const q = quoted(d04, '').filter((l) => !scripts.has(l))
    expect(q.length).toBeGreaterThan(12)
    for (const l of q) expect(real.has(l), l).toBe(true)
    const c = quoted(d04, 'c')
    expect(c.length).toBeGreaterThan(18)
    for (const l of c) expect(real.has(l), l).toBe(true)
    expect(fixture('whisper/x64dbg_log.txt').trim().split('\n')).toEqual([0, 1, 2, 18].map((i) => `decrypted: "${WHISPER_STRINGS[i]}"`))
    const all = fixture('whisper/x64dbg_all.txt').split('\n').filter((l) => /^\d/.test(l))
    expect(all).toEqual(WHISPER_STRINGS.map((s, i) => `${i}  "${s.replace(/\\/g, '\\\\')}"`))
    const gh = fixture('whisper/whisper64_ghidra.txt')
    expect(gh.split('\n').filter((l) => l.includes('not a constant')).length).toBe(3)
    expect(gh.split('\n').filter((l) => l.startsWith('no constant call')).map((l) => Number(l.split(/\s+/)[3]))).toEqual([0, 1, 2, 20, 21])
  })
  it('does the hand round on the real bytes', () => {
    expect([...exe.slice(0xd680 + 12, 0xd680 + 16)]).toEqual([0x5d, 0x00, 0x0a, 0x8e])
    expect(exe[0xd410 + 0x5d]).toBe(0xf0)
    expect(0xf0 ^ 0x8e ^ 0xa5).toBe(0xdb)
    expect(((0xdb << 3) | (0xdb >> 5)) & 0xff).toBe(0xde)
    expect(0xde - 0x8e).toBe(0x50)
    expect(answers(d04)).toEqual(['8e', 'db', 'de', '50', 'tuesday-is-patch-day', '--crew-diag', 'blink-internal-7731'])
    expect([...exe.slice(0xd680 + 84, 0xd680 + 88)].slice(0, 3)).toEqual([0x51, 0x02, 0x19])
  })
  it('judges a handed-in list', () => {
    expect(checkWhisperStrings(enc(WHISPER_STRINGS.join('\n')))).toBeNull()
    expect(checkWhisperStrings(enc(fixture('whisper/x64dbg_all.txt')))).toBeNull() // doubled backslashes and all
    expect(checkWhisperStrings(enc(fixture('whisper/whisper64_ghidra.txt')))).toBeNull()
    expect(checkWhisperStrings(enc(fixture('whisper/x64dbg_log.txt')))).toMatch(/Four strings/)
    const only17 = fixture('whisper/whisper64_ghidra.txt').split('\n').filter((l) => !l.startsWith('no constant')).join('\n')
    expect(checkWhisperStrings(enc(only17))).toMatch(/17 of 22. Missing: number 0, 1, 2, 20, 21/)
    expect(checkWhisperStrings(enc('hello'))).toMatch(/Not one/)
    expect(checkWhisperStrings(exe)).toMatch(/That is the program/)
    expect(checkWhisperStrings(enc(WHISPER_STRINGS.slice(0, 21).join('\n')))).toMatch(/21 of 22. Missing: number 21\./)
  })
})

describe('d05 Hook it live (lockbox64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/lockbox64.exe'))
  const text = (n: string) => readFileSync(n, 'utf8').replace(/\r/g, '')
  const body = (d05.steps as Step[]).map((s) => s.body ?? '').join('\n')
  const runs = fixture('lockbox/frida_runs.txt')
  it('prints the four scripts that were run, and serves the same files', () => {
    for (const f of ['lockbox_look.js', 'lockbox_force.js', 'lockbox_pin.js', 'lockbox_open.js']) {
      expect(body).toContain(text(`targets/tools/${f}`))
      expect(text(`public/bin/${f}`)).toBe(text(`targets/tools/${f}`))
    }
    expect(quoted(d05, 'js').length).toBeGreaterThan(50)
  })
  it('quotes only what the program and the scripts really printed', () => {
    const real = linesOf(runs.replace(/^(program|script): /gm, ''), fixture('lockbox/frida_trace.txt'))
    const q = quoted(d05, '').filter((l) => !l.startsWith('frida'))
    expect(q.length).toBeGreaterThan(12)
    for (const l of q) expect(real.has(l), l).toBe(true)
  })
  it('tells the runs as they went', () => {
    const run = (title: string) => runs.split('## ').find((r) => r.startsWith(title))!.split('\n').slice(1).filter(Boolean)
    expect(run('lockbox_force.js with the right PIN')).toEqual(['program: Lockbox 64 - Blinksoft', 'program: Vault damaged.'])
    expect(run('lockbox_open.js with PIN 00000')[1]).toBe('program: Wrong PIN.')
    expect(run('lockbox_open.js with PIN 58213')[1]).toBe(`program: ${LOCKBOX.vault}`)
    expect(run('lockbox_pin.js').at(-1)).toBe('script: PIN 58213 after 58214 calls, ...')
    expect(run('lockbox_look.js plus the year')).toContain('script: lstrcmpiA( this machine , "BLINK-QA-07" )')
    const peek = run('GetLocalTime before and after')
    expect(peek).toContain('script: stub before 48 ff 25 e9 4a 06 00 cc')
    expect(peek).toContain('script: stub after  48 ff 25 e9 4a 06 00 cc')
    expect(peek).toContain('script: real before 48 89 5c 24 08 55 48 8b')
    expect(peek.find((l) => l.startsWith('script: real after'))).toMatch(/^script: real after {2}e9 .. .. .. .. 55 48 8b$/)
    expect(peek).toContain('script: old API: undefined undefined | new API: function function')
    expect(peek).toContain('script: modules outside Windows: lockbox64.exe')
    for (const s of ['48 ff 25 e9 4a 06 00 cc', '48 89 5c 24 08 55 48 8b']) expect(body).toContain(s)
  })
  it('has one PIN, and the vault opens only with that PIN and that machine name', () => {
    expect(lockboxPinOk('58213')).toBe(true)
    let hits = 0
    for (let n = 0; n < 100000; n++) if (lockboxPinOk(String(n).padStart(5, '0'))) hits++
    expect(hits).toBe(1)
    expect(lockboxVault(exe, 0xd4c0, 'BLINK-QA-07', '58213')).toBe(LOCKBOX.vault)
    expect(lockboxVault(exe, 0xd4c0, 'blink-qa-07', '58213')).toBe(LOCKBOX.vault)
    expect(lockboxVault(exe, 0xd4c0, 'DESKTOP-1234567', '58213').startsWith('VAULT:')).toBe(false)
    expect(lockboxVault(exe, 0xd4c0, 'BLINK-QA-07', '00000').startsWith('VAULT:')).toBe(false)
    expect(Buffer.from(exe).toString('latin1').includes('BLINK-QA-07')).toBe(false)
    expect([...exe.slice(0x400, 0x404)]).toEqual([0x55, 0x56, 0x48, 0x83]) // check_pin at 140001000
    expect(answers(d05)).toEqual(['blink-qa-07', '58213', 'k7q2-mx4d-0ff1'])
  })
})

describe('d06 Emulate the hard part (relay64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/relay64.exe'))
  const text = (n: string) => readFileSync(n, 'utf8').replace(/\r/g, '')
  const body = (d06.steps as Step[]).map((s) => s.body ?? '').join('\n')
  const runs = fixture('relay/emu_runs.txt').split('\n').filter(Boolean)
  const got = (args: string) => runs.find((l) => l.startsWith(`relay_emu.py ${args}  ->`))!.split('->  ')[1]
  it('prints the emulator script that ran, and serves the same file', () => {
    expect(body).toContain(text('targets/tools/relay_emu.py'))
    expect(text('public/bin/relay_emu.py')).toBe(text('targets/tools/relay_emu.py'))
  })
  it('quotes only output the script really gave', () => {
    const q = quoted(d06, '').filter((l) => !l.startsWith('140001004'))
    expect(q.length).toBe(7)
    for (const l of q) expect(runs.includes(l), l).toBe(true)
  })
  it('agrees with the emulator, which the real program agreed with', () => {
    for (const n of ['kestrel', 'mov_eax', 'patchwork', 'Lena', 'a', 'Off By One']) expect(relaySerial(n)).toBe(got(`${n} `))
    expect(relaySerial('kestrel')).toBe('F9C5-B2F9-C155')
    expect(relaySerial('kestrel', true)).toBe(got('kestrel --debugged'))
    expect(got('kestrel --no-init')).not.toBe(relaySerial('kestrel'))
    expect(got('kestrel --no-teb')).toBe('emulation stopped at 140001004: Invalid memory read (UC_ERR_READ_UNMAPPED)')
    expect(got('kestrel --no-iat')).toBe('emulation stopped at 1205C: Invalid memory fetch (UC_ERR_FETCH_UNMAPPED)')
  })
  it('has the bytes and addresses it talks about', () => {
    expect(hexOf(exe, 0x404, 9)).toBe('65 48 8b 04 25 60 00 00 00') // 140001004
    expect(hexOf(exe, 0x479, 6)).toBe('ff 15 49 0d 01 00') // 140001079
    expect(0x140001079 + 6 + 0x10d49).toBe(0x140011dc8)
    expect(hexOf(exe, 0x10fc8, 8)).toBe('5c 20 01 00 00 00 00 00') // the slot in the file
    expect(String.fromCharCode(...exe.slice(0x1125e, 0x11266))).toBe('lstrlenA')
    expect([...exe.slice(0x11830, 0x11930)].every((b) => b === 0)).toBe(true) // the table, in the file
    expect(answers(d06)).toEqual(['14000107f', '140011dc8', '1205c'])
  })
})

describe('d07 Let the solver do it (tumbler64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/tumbler64.exe'))
  const text = (n: string) => readFileSync(n, 'utf8').replace(/\r/g, '')
  const body = (d07.steps as Step[]).map((s) => s.body ?? '').join('\n')
  const runs = fixture('tumbler/runs.txt')
  const out = (cmd: string) => runs.split('> ').find((r) => r.startsWith(`python ${cmd}\n`))!.split('\n').slice(1).filter(Boolean)
  it('prints the scripts that ran, and serves the same files', () => {
    for (const f of ['tumbler_z3.py', 'tumbler_angr.py', 'tumbler_angr_main.py']) {
      if (f !== 'tumbler_angr_main.py') expect(body).toContain(text(`targets/tools/${f}`)) // that one is only run, not printed
      expect(text(`public/bin/${f}`)).toBe(text(`targets/tools/${f}`))
    }
  })
  it('quotes Ghidra and the runs as they were', () => {
    const c = linesOf(fixture('tumbler/decompile.c'))
    expect(quoted(d07, 'c').length).toBeGreaterThan(15)
    for (const l of quoted(d07, 'c')) expect(c.has(l), l).toBe(true)
    const r = linesOf(runs)
    expect(quoted(d07, '').length).toBe(13)
    for (const l of quoted(d07, '')) expect(r.has(l), l).toBe(true)
  })
  it('knows the same keys the solvers found and the program accepted', () => {
    for (const n of ['kestrel', 'mov_eax', 'patchwork', 'Lena', '"Off By One"', 'a']) {
      const [key, only] = out(`tumbler_z3.py ${n}`)
      expect(tumblerKey(n.replace(/"/g, ''))).toBe(key)
      expect(tumblerCheck(n.replace(/"/g, ''), key)).toBe(true)
      expect(only).toBe('and it is the only one')
    }
    expect(tumblerKey('kestrel')).toBe('41211F83-808234E3')
    expect(out('tumbler_angr.py tumbler64.exe kestrel')).toEqual(['paths that reached the ret: 1', '41211F83-808234E3'])
    const wrong = out('tumbler_z3.py kestrel --signed-shift')[0]
    expect(wrong).toBe('21249D6B-0F17EE8F')
    expect(tumblerCheck('kestrel', wrong)).toBe(false)
    expect(tumblerKey('LENA')).toBe(tumblerKey('Lena'))
    expect(tumblerKey('Off By One')).toBe(tumblerKey('offbyone'))
    expect(out('tumbler_angr_main.py tumbler64.exe kestrel 60').map((l) => l.trim())).toEqual(['0 s: 4 paths alive, 3 given up', '0 s: 0 paths alive, 19 given up', 'no key after 0 s'])
  })
  it('has the bytes it talks about', () => {
    expect(hexOf(exe, 0xd200, 24)).toBe('88 6a 3f 24 d3 08 a3 85 2e 8a 19 13 44 73 70 03 22 38 09 a4 d0 31 9f 29')
    expect(body + JSON.stringify(d07.steps)).toContain('88 6a 3f 24 d3 08 a3 85 2e 8a 19 13 44 73 70 03 22 38 09 a4 d0 31 9f 29')
    expect(hexOf(exe, 0x4a6, 4)).toBe('41 c1 e8 07') // shr r8d, 7 at 1400010A6
    expect(hexOf(exe, 0x4d9, 3)).toBe('0f 94 c0') // sete al
    expect(exe[0x4e2]).toBe(0xc3) // the ret the angr script stops at
    expect((0x100000000 - 0x61c8864f).toString(16)).toBe('9e3779b1')
    expect(answers(d07)).toEqual(['243f6a88', '299f31d0', '26'])
  })
})

describe('d08 Follow the data (maze64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/maze64.exe'))
  const text = (n: string) => readFileSync(n, 'utf8').replace(/\r/g, '')
  const body = (d08.steps as Step[]).map((s) => s.body ?? '').join('\n')
  const runs = fixture('maze/runs.txt')
  const chain = fixture('maze/x64dbg_chain.txt')
  const find = (hex: string) => {
    const pat = hex.split(' ').map((h) => parseInt(h, 16))
    const hits: number[] = []
    for (let i = 0; i + pat.length <= exe.length; i++) if (pat.every((b, j) => exe[i + j] === b)) hits.push(i)
    return hits
  }
  it('prints the two tools that ran, and serves the same files', () => {
    for (const f of ['maze_count.js', 'maze_sidechannel.py']) {
      expect(body).toContain(text(`targets/tools/${f}`))
      expect(text(`public/bin/${f}`)).toBe(text(`targets/tools/${f}`))
    }
  })
  it('quotes the counts as they came out', () => {
    const real = linesOf(runs)
    const q = quoted(d08, '').filter((l) => /blocks|length|code |gained/.test(l))
    expect(q.length).toBe(18)
    for (const l of q) expect(real.has(l), l).toBe(true)
    expect(runs).toContain('code GH0STW1RE after 171 runs')
    expect(runs.match(/blocks\("AAAA"\) = 551/g)!.length).toBe(2)
  })
  it('tells the x64dbg chain as it went', () => {
    for (const stop of ['1400017FB', '140001817', '140002216', '14000221E', '140002BC6']) {
      expect(chain).toContain(`run -> ${stop}`)
      expect(body).toContain(stop)
    }
    for (const cmd of ['bph 140017030, r, 1', 'bph 140017098, r, 1', 'bph 1400170C0, r, 1', 'bphc 140017030', 'bphc 140017098']) {
      expect(chain).toContain(cmd)
      expect(body).toContain(cmd)
    }
    expect(chain).toContain('rdx = 14001125D')
    expect(chain).toContain('r8 = 22')
  })
  it('has the instructions and data it shows', () => {
    expect(hexOf(exe, 0xbf4, 7)).toBe('0f b6 15 35 58 01 00') // 1400017F4 movzx edx, [140017030]
    expect(0x1400017fb + 0x15835).toBe(0x140017030)
    expect(hexOf(exe, 0xc10, 7)).toBe('44 30 c2 88 54 01 40') // xor dl, r8b; mov [rcx+rax+40], dl
    expect(hexOf(exe, 0x1610, 14)).toBe('44 0f b6 44 11 40 41 00 c0 44 88 44 11 68') // 140002210
    expect(hexOf(exe, 0x1fc0, 12)).toBe('44 0f b6 44 01 68 44 3a 04 10 75 14') // 140002BC0
    expect(0x140017058 + 0x40).toBe(0x140017098)
    expect(0x140017058 + 0x68).toBe(0x1400170c0)
    expect(0x1400010af + 0x1603d).toBe(0x1400170ec) // the flag main tests
    expect(find('c7 81 94 00 00 00 01 00 00 00').length).toBe(1) // the one write to the flag, in the checker
    expect(hexOf(exe, 0xf85d, 9)).toBe('24 49 b1 f2 ad d2 52 93 26')
    expect(mazeCode(exe, 0xf85d)).toBe('GH0STW1RE')
    const table = new DataView(exe.buffer, exe.byteOffset + 0xf630, 64 * 8)
    const handlers = Array.from({ length: 64 }, (_, i) => Number(table.getBigUint64(i * 8, true)))
    expect(new Set(handlers).size).toBe(64)
    expect([handlers[11], handlers[29], handlers[47]]).toEqual([0x1400017f0, 0x1400021f0, 0x140002ba0])
    expect(answers(d08)).toEqual(['1d', '47', '3f', '48', '22', '9', 'gh0stw1re'])
    expect((0x41 ^ 0x5a) + 7).toBe(0x22)
  })
})

describe('d09 Go back in time (courier64.exe)', () => {
  const exe = new Uint8Array(readFileSync('public/bin/courier64.exe'))
  const w1 = fixture('courier/ttd_walk1.txt')
  const w2 = fixture('courier/ttd_walk2.txt')
  const SEALED = '28ed872531fda1f4a0690ff02349c2fabb46349391318cdc551188d2e541ae1da92270f797ac0703ce5997c9f531'
  const KEY = '1b cd 47 89 e8 e8 b1 89-5d 19 c4 bc 32 73 60 57'
  const enc = (s: string) => new TextEncoder().encode(s)
  it('quotes the recorder and the debugger as they answered', () => {
    const real = linesOf(w1, w2, fixture('courier/record.txt'))
    const q = quoted(d09, '').filter((l) => !l.startsWith('tttracer.exe'))
    expect(q.length).toBeGreaterThan(60)
    for (const l of q) expect(real.has(l), l).toBe(true)
  })
  it('the key read out of the trace opens the line that run printed', () => {
    expect(w1).toContain('00000000`013ffe10  "28ed872531fda1f4a0690ff02349c2fa"')
    expect(w1).toContain('00000000`013ffe30  "bb46349391318cdc551188d2e541ae1d"')
    expect(w1).toContain('00000000`013ffe50  "a92270f797ac0703ce5997c9f531"')
    expect(w1).toContain(`00000000\`1e0b06c0  ${KEY}`)
    expect(courierOpen(KEY.replace(/[ -]/g, ''), SEALED)).toBe(COURIER_NOTE)
    expect(w1).toContain('00000000`1e0ac6f0  "drop: locker 44, north station. "')
    expect(w1).toContain('00000000`1e0ac710  "burn this note"')
    // the wipe's own record gives the key back: the Was column of rows 10..1F
    const was = [...w1.matchAll(/- 0x140001160 +- 0x0 +- 0x([0-9a-f]+) +- 0x1/g)].map((m) => m[1].padStart(2, '0')).join('')
    expect(was).toBe(KEY.replace(/[ -]/g, ''))
    expect(w2).toContain('00000000`1e0b06c0  00 00 00 00 00 00 00 00-00 00 00 00 00 00 00 00')
  })
  it('checks a hand-in the same way', () => {
    expect(checkCourier(enc(`${SEALED}\r\n${KEY}\r\n`))).toBeNull()
    expect(checkCourier(enc(`key: nothing\n${KEY.replace(/[ -]/g, '').toUpperCase()}\n\n${SEALED.toUpperCase()}`))).toBeNull()
    expect(checkCourier(enc(SEALED))).toMatch(/No key/)
    expect(checkCourier(enc(KEY))).toMatch(/No sealed line/)
    expect(checkCourier(enc(`${SEALED}\n${'00 '.repeat(16)}`))).toMatch(/after the wipe/)
    expect(checkCourier(enc(`${SEALED}\n${KEY.replace('1b', '1c')}`))).toMatch(/does not open/)
    // a line from another run (printed on the host while building) does not open with this key
    expect(checkCourier(enc(`340ff8a0adc53b8aaac59aee20052de57b8201fe0a956859ad89f78cc0f14c05379957c8b1d66b3f077374a1f269\n${KEY}`))).toMatch(/does not open/)
  })
  it('has the code it names', () => {
    expect(hexOf(exe, 0x5b3, 5)).toBe('e8 48 ff ff ff') // 1400011B3 call 140001100
    expect(0x1400011b8 - 0xb8).toBe(0x140001100)
    expect(hexOf(exe, 0x532, 4)).toBe('46 30 14 09') // 140001132 xor [rcx+r9], r10b
    for (const at of [0x400, 0x4a0, 0x500, 0x550, 0x570]) expect(exe[at]).toBe(0x55) // the five functions start with push rbp
    expect(answers(d09)).toEqual(['1b', '1400011b3', '46', '92'])
    expect(COURIER_NOTE.length).toBe(46)
  })
})

describe('d10 What did they fix? (notes64 v1.0 and v1.1)', () => {
  const old = new Uint8Array(readFileSync('public/bin/notes64_v10.exe'))
  const neu = new Uint8Array(readFileSync('public/bin/notes64_v11.exe'))
  const text = (n: string) => readFileSync(n, 'utf8').replace(/\r/g, '')
  const body = (d10.steps as Step[]).map((s) => s.body ?? '').join('\n')
  const runs = fixture('notes/runs.txt')
  const rec = (t: number, d: number[]) => [t, d.length, ...d]
  const file = (...r: number[][]) => new Uint8Array([0x42, 0x4e, 0x30, 0x31, ...r.flat()])
  const A = (n: number, c = 0x41) => Array(n).fill(c)
  it('prints the diff tool that ran, and serves it with both builds and the sample', () => {
    expect(body).toContain(text('targets/tools/ghidra_diff.py'))
    expect(text('public/bin/ghidra_diff.py')).toBe(text('targets/tools/ghidra_diff.py'))
    expect(d10.extras).toEqual(['notes64_v11.exe', 'welcome.bnote', 'ghidra_diff.py'])
  })
  it('quotes the tool and the two programs as they answered', () => {
    const real = linesOf(runs, fixture('notes/diff.txt'))
    const q = quoted(d10, '').filter((l) => !/^(1400|python |42 4e 30 31)/.test(l))
    expect(q.length).toBeGreaterThan(55)
    for (const l of q) expect(real.has(l), l).toBe(true)
  })
  it('counts the differing bytes like the proof did', () => {
    let n = 0
    for (let i = 0; i < old.length; i++) if (old[i] !== neu[i]) n++
    expect(runs).toContain(`${old.length} bytes each, ${n} bytes differ`)
    expect([old.length, neu.length, n]).toEqual([74752, 74752, 48595])
    expect(d10.brief).toContain('48,595')
  })
  it('has the instructions it shows', () => {
    expect(hexOf(old, 0x614, 8)).toBe('85 d2 74 2c 89 d0 31 d2') // v1.0 140001214: no limit
    expect(hexOf(neu, 0x614, 11)).toBe('83 fa 1f b8 1f 00 00 00 0f 42 c2') // v1.1: cmp edx,1f; mov eax,1f; cmovb eax,edx
    expect(hexOf(old, 0x61c, 7)).toBe('4c 8d 05 0d 3e 01 00') // lea r8, [140015030]
    expect(0x140001223 + 0x13e0d).toBe(0x140015030)
    expect(hexOf(old, 0x73a, 7)).toBe('83 3d 0f 3d 01 00 00') // 14000133A cmp dword [140015050], 0
    expect(0x140001341 + 0x13d0f).toBe(0x140015050)
    expect(hexOf(old, 0x717, 10)).toBe('c7 05 2f 3d 01 00 01 00 00 00') // 140001317 the one write of 1
    expect(0x140001321 + 0x13d2f).toBe(0x140015050)
    expect(0x140015050 - 0x140015030).toBe(32)
    expect(0x42424243).toBe(1111638595)
    expect(answers(d10)).toEqual(['140001210', '31', '32', '39'])
  })
  it('models both versions the way the real ones behaved', () => {
    const welcome = new Uint8Array(readFileSync('public/bin/welcome.bnote'))
    expect(hexOf(welcome, 0, 27)).toBe('42 4e 30 31 01 10 57 65 6c 63 6f 6d 65 20 74 6f 20 4e 6f 74 65 73 02 25 54 68 61')
    expect([...welcome.slice(-2)]).toEqual([4, 0])
    expect(notesRun(welcome, false)).toMatchObject({ ok: true, page: false, records: 4 })
    for (const [n, opens] of [[31, false], [32, false], [33, true], [200, true]] as const) {
      const f = file(rec(1, A(n, n === 200 ? 0x42 : 0x41)), rec(4, []))
      expect(notesRun(f, false).page, `v1.0 ${n}`).toBe(opens)
      expect(notesRun(f, true).page, `v1.1 ${n}`).toBe(false)
    }
    expect(notesRun(file(rec(1, A(200, 0x42)), rec(4, [])), false).records).toBe(1111638595)
    expect(runs).toContain('(1111638595 records)')
    expect(notesRun(file(rec(1, [...A(32), 0]), rec(4, [])), false).page).toBe(false) // byte 33 is zero
  })
  it('judges a proof file', () => {
    expect(checkNotesPoc(file(rec(1, A(33)), rec(4, [])))).toBeNull()
    expect(checkNotesPoc(file(rec(2, A(5)), rec(1, [...A(32), 7]), rec(2, A(3)), rec(4, [])))).toBeNull()
    expect(checkNotesPoc(new Uint8Array([1, 2, 3]))).toMatch(/Not a Notes file/)
    expect(checkNotesPoc(file(rec(4, [])))).toMatch(/No title/)
    expect(checkNotesPoc(file(rec(1, A(20)), rec(4, [])))).toMatch(/fits/)
    expect(checkNotesPoc(file(rec(1, A(32)), rec(4, [])))).toMatch(/terminating zero/)
    expect(checkNotesPoc(file(rec(1, [...A(32), 0]), rec(4, [])))).toMatch(/must not be zero/)
    expect(checkNotesPoc(file(rec(1, A(33))))).toMatch(/no page record/)
    expect(checkNotesPoc(file(rec(3, A(16, 0)), rec(4, [])))).toMatch(/No title/)
    expect(checkNotesPoc(new Uint8Array(readFileSync('public/bin/welcome.bnote')))).toMatch(/fits/)
  })
})
