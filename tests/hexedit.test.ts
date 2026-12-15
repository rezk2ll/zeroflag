import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseBytes } from '@/components/HexEditor'
import { c09 } from '@/content/missions/c09'

describe('hex editor', () => {
  it('reads bytes the way people type them', () => {
    expect(parseBytes('90 90')).toEqual([0x90, 0x90])
    expect(parseBytes('b801000000c3')).toEqual([0xb8, 1, 0, 0, 0, 0xc3])
    expect(parseBytes('9')).toBeNull()
    expect(parseBytes('zz')).toBeNull()
    expect(parseBytes('')).toBeNull()
  })
  it('c09: the hints, done on the real file, pass the hand-in check', () => {
    const step = c09.steps!.find((s) => s.kind === 'hexedit')!
    if (step.kind !== 'hexedit') throw new Error('no hex editor step')
    const f = new Uint8Array(readFileSync(`public/bin/${step.binary}`))
    expect([...f.subarray(0x61a, 0x61c)]).toEqual([0x74, 0x36])
    expect(step.check(f)).not.toBeNull()
    f.set([0x90, 0x90], 0x61a)
    expect(step.check(f)).toBeNull()
  })
})
