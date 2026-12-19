import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findBytes, parseBytes } from '@/components/HexEditor'
import { c09 } from '@/content/missions/c09'
import { c10 } from '@/content/missions/c10'

describe('hex editor', () => {
  it('reads bytes the way people type them', () => {
    expect(parseBytes('90 90')).toEqual([0x90, 0x90])
    expect(parseBytes('b801000000c3')).toEqual([0xb8, 1, 0, 0, 0, 0xc3])
    expect(parseBytes('9')).toBeNull()
    expect(parseBytes('zz')).toBeNull()
    expect(parseBytes('')).toBeNull()
  })
  it('finds bytes after the cursor, wrapping round', () => {
    const d = Uint8Array.from([1, 2, 3, 1, 2, 3])
    expect(findBytes(d, [1, 2], 1)).toBe(3)
    expect(findBytes(d, [1, 2], 4)).toBe(0)
    expect(findBytes(d, [3, 1], 0)).toBe(2)
    expect(findBytes(d, [9], 0)).toBe(-1)
    expect(findBytes(d, [3, 9], 5)).toBe(-1)
  })
  it('c10: the message box pattern has six hits, and only the nag has its own title', () => {
    const f = new Uint8Array(readFileSync('public/bin/crackme64net.exe'))
    const pat = [0x28, 0x16, 0x00, 0x00, 0x0a, 0x26]
    // the way the step says: Find, then Find again from the hit + 1, until it wraps
    const hits: number[] = []
    for (let at = findBytes(f, pat, 0); !hits.includes(at); at = findBytes(f, pat, at + 1)) hits.push(at)
    expect(hits.length).toBe(6)
    const title = (h: number) => [...f.slice(h - 5, h)].map((x) => x.toString(16).padStart(2, '0')).join(' ')
    expect(hits.map(title).filter((t) => t === '72 5f 01 00 70').length).toBe(5)
    const nag = hits.filter((h) => title(h) !== '72 5f 01 00 70')
    expect(nag.map(title)).toEqual(['72 6d 02 00 70'])
    expect(nag[0] - 10).toBe(0x68c)
    expect(f[0x68c]).toBe(0x72)
  })
  it('c10: sixteen zeros from the found ldstr pass; leaving the pop does not', () => {
    const step = c10.steps!.find((s) => s.kind === 'hexedit')!
    if (step.kind !== 'hexedit') throw new Error('no hex editor step')
    const f = new Uint8Array(readFileSync(`public/bin/${step.binary}`))
    const at = findBytes(f, [0x72, 0x2d, 0x02, 0x00, 0x70], 0)
    expect(at).toBe(0x68c)
    const popLeft = f.slice()
    popLeft.fill(0, at, at + 15)
    expect(step.check(popLeft)).toMatch(/pop/)
    f.fill(0, at, at + 16)
    expect(step.check(f)).toBeNull()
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
