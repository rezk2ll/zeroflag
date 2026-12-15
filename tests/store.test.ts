import { describe, expect, it } from 'vitest'
import { parseSave } from '@/lib/store'
import { releaseNumbers } from '@/lib/release'

describe('parseSave', () => {
  it('keeps a good save as it is', () => {
    const p = parseSave(JSON.stringify({ handle: 'x', xp: 50, done: { b01: { at: '2026-12-01', hints: 2 } } }))
    expect(p.done).toEqual({ b01: { at: '2026-12-01', hints: 2 } })
    expect(p.handle).toBe('x')
  })
  it('repairs finished missions saved without a date, so the home page can still sort them', () => {
    const p = parseSave(JSON.stringify({ done: { b01: true, b02: { hints: 1 }, b03: { at: 5 } } }))
    expect(p.done).toEqual({ b01: { at: '', hints: 0 }, b02: { at: '', hints: 1 }, b03: { at: '', hints: 0 } })
    expect(releaseNumbers(['b01', 'b02', 'b03'], p.done)).toEqual({ b01: 1, b02: 2, b03: 3 })
  })
  it('starts fresh on a broken save', () => {
    expect(parseSave('{nope').done).toEqual({})
    expect(parseSave('null').done).toEqual({})
    expect(parseSave(JSON.stringify({ done: 'yes' })).done).toEqual({})
  })
})
