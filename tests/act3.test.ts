// Act 3: the decompiler and the tools around it. What the missions quote from a tool must be that tool's real output.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { keygenmeSerial, timeclockSerial, weekplannerSerial } from '@/lib/checks'
import { d01 } from '@/content/missions/d01'
import { d02 } from '@/content/missions/d02'
import { D03_ID, d03 } from '@/content/missions/d03'

type Step = { kind: string; body?: string; rounds?: { answer: string }[] }
const answers = (m: { steps: unknown[] }) => (m.steps as Step[]).filter((s) => s.kind === 'hex').flatMap((s) => s.rounds!.map((r) => r.answer))
const fixture = (n: string) => readFileSync(`tests/fixtures/${n}`, 'utf8').replace(/\r/g, '')
/** every line of the fenced blocks with this language tag, trimmed */
const quoted = (m: { steps: unknown[] }, lang: string) =>
  (m.steps as Step[]).flatMap((s) => [...(s.body ?? '').matchAll(new RegExp('```' + lang + '\\n([\\s\\S]*?)```', 'g'))].flatMap((b) => b[1].split('\n'))).map((l) => l.trim()).filter(Boolean)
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
