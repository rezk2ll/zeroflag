// Act 3: the decompiler and the tools around it. What the missions quote from a tool must be that tool's real output.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { keygenmeSerial, weekplannerSerial } from '@/lib/checks'
import { d01 } from '@/content/missions/d01'
import { d02 } from '@/content/missions/d02'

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
