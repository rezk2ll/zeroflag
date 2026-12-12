// Act 3: the decompiler and the tools around it. What the missions quote from a tool must be that tool's real output.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { keygenmeSerial } from '@/lib/checks'
import { d01 } from '@/content/missions/d01'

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
