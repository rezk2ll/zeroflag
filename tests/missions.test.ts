// Every playable mission must be solvable the way its text says, and the checks must agree with the real targets.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ALL, PLAYABLE } from '@/content/curriculum'
import { checkKeyfile, checkReversemePatch, keygenmeSerial, vaToOffset } from '@/lib/checks'
import { assemble, disassemble, patch, reset, run, step, type SimProgram } from '@/lib/sim'
import type { Step } from '@/content/types'

type Debug = Extract<Step, { kind: 'debug' }>
const debug = (id: string, n: number) => ALL.find((m) => m.id === id)!.steps!.filter((s): s is Debug => s.kind === 'debug')[n]
const asmAt = (p: SimProgram, addr: number, line: string, fill = true) => {
  const b = assemble(p, addr, line)
  if (typeof b === 'string') throw new Error(b)
  return patch(p, addr, b, fill)
}

describe('curriculum', () => {
  it('has unique ids and steps for every playable mission', () => {
    expect(new Set(ALL.map((m) => m.id)).size).toBe(ALL.length)
    for (const m of PLAYABLE) expect(m.steps!.length, m.id).toBeGreaterThan(2)
  })
  it('names only binaries that are in the vault', () => {
    for (const m of ALL) if (m.binary) expect(() => readFileSync(`public/bin/${m.binary}`), m.id).not.toThrow()
  })
  it('has no undecodable byte in any mission program', () => {
    for (const m of PLAYABLE)
      for (const s of m.steps!) if (s.kind === 'debug') expect(disassemble(s.program).every((d) => d.kind !== 'bad'), `${m.id} ${s.title}`).toBe(true)
  })
})

describe('boot camp', () => {
  it('b02: eax ends as 10h', () => {
    const s = debug('b02', 0)
    const end = run(s.program)
    expect(s.goal(end, s.program)).toBe(true)
    expect(end.regs.eax).toBe(0x10)
    expect(s.ask!.answer).toBe('10')
  })
  it('b03: plain run is the badboy, flipping ZF on the je gives the goodboy', () => {
    const s = debug('b03', 1)
    expect(s.goal(run(s.program), s.program)).toBe(false)
    let st = reset(s.program)
    for (let i = 0; i < 3; i++) st = step(s.program, st)
    expect(st.ip).toBe(0x40100c)
    st = { ...st, zf: true }
    while (st.status !== 'done' && st.status !== 'crashed') st = step(s.program, st)
    expect(s.goal(st, s.program)).toBe(true)
  })
  it('b04: nop, je and mov eax,1 all crack it; the original does not', () => {
    const s = debug('b04', 0)
    expect(s.goal(run(s.program), s.program)).toBe(false)
    for (const [addr, line] of [[0x401008, 'nop'], [0x401008, 'je 401011'], [0x401000, 'mov eax, 1']] as const) {
      const p = asmAt(s.program, addr, line)
      expect(s.goal(run(p), p), line).toBe(true)
    }
  })
  it('b05: replacing the call works, patching the je is refused', () => {
    const s = debug('b05', 0)
    const good = asmAt(s.program, 0x401000, 'mov eax, 1')
    expect(s.goal(run(good), good)).toBe(true)
    const lazy = asmAt(s.program, 0x401007, 'nop')
    expect(s.goal(run(lazy), lazy)).toBe(false)
  })
  it('b06: one nop without fill crashes, with fill removes the nag', () => {
    const broken = asmAt(debug('b06', 0).program, 0x401000, 'nop', false)
    expect(run(broken).status).toBe('crashed')
    expect(debug('b06', 0).goal(run(broken), broken)).toBe(true)
    const s = debug('b06', 1)
    expect(s.goal(run(s.program), s.program)).toBe(false)
    const fixed = asmAt(s.program, 0x401000, 'nop')
    expect(fixed.bytes.slice(0, 5)).toEqual([0x90, 0x90, 0x90, 0x90, 0x90])
    expect(s.goal(run(fixed), fixed)).toBe(true)
  })
})

describe('checks on the real targets', () => {
  const orig = () => new Uint8Array(readFileSync('public/bin/reverseme64.exe'))
  const put = (va: number, bytes: number[]) => {
    const f = orig()
    f.set(bytes, vaToOffset(f, va))
    return f
  }
  it('maps addresses to file offsets', () => {
    expect(vaToOffset(orig(), 0x140001040)).toBe(0x440)
  })
  it('reverseme64: the original is called unpatched', () => {
    expect(checkReversemePatch(orig())).toMatch(/unpatched/)
  })
  it('reverseme64: accepts the jmp at 140001040 and the one at 140001046', () => {
    expect(checkReversemePatch(put(0x140001040, [0xe9, 0x9a, 0x00, 0x00, 0x00]))).toBeNull()
    expect(checkReversemePatch(put(0x140001046, [0xe9, 0x94, 0x00, 0x00, 0x00, 0x90, 0x90]))).toBeNull()
  })
  it('reverseme64: explains the patches that do not work', () => {
    expect(checkReversemePatch(put(0x140001044, [0x74]))).toMatch(/next check/)
    expect(checkReversemePatch(put(0x140001044, [0x90, 0x90]))).toMatch(/first badboy/)
    expect(checkReversemePatch(put(0x140001040, [0xe9, 0x00, 0x00, 0x00, 0x00]))).toMatch(/not the goodboy/)
    expect(checkReversemePatch(new Uint8Array(64))).toMatch(/not reverseme64/)
  })
  it('keyfile rules', () => {
    const enc = (s: string) => new TextEncoder().encode(s)
    expect(checkKeyfile(enc('GGGGGGGGGGGGGGGG'))).toBeNull()
    expect(checkKeyfile(enc('GxGxGxGxGxGxGxGx'))).toBeNull()
    expect(checkKeyfile(enc('GGGGGGGG'))).toMatch(/wants more/)
    expect(checkKeyfile(enc('GGGGGGG_________'))).toMatch(/only finds 7/)
    expect(checkKeyfile(new Uint8Array([71, 71, 71, 0, 71, 71, 71, 71, 71, 71, 71, 71, 71, 71, 71, 71]))).toMatch(/only finds 3/)
  })
  it('keygenme64 serials', () => {
    expect(keygenmeSerial('Lena')).toBe('151013-190')
    expect(keygenmeSerial('lena151 fan')).toBe('927798-44C')
    expect(keygenmeSerial('AB')).toBe('17117-C8')
  })
})
