// Release numbers follow the day each mission was cleared, and the text progress bar stays its width.
import { describe, expect, it } from 'vitest'
import { releaseNumbers, textBar } from '../src/lib/release'

describe('releaseNumbers', () => {
  it('numbers by day cleared, then by curriculum order', () => {
    const order = ['b01', 'b02', 'b03', 'c01']
    const done = { c01: { at: '2026-12-01' }, b02: { at: '2026-12-03' }, b01: { at: '2026-12-03' } }
    expect(releaseNumbers(order, done)).toEqual({ c01: 1, b01: 2, b02: 3 })
  })
  it('skips missions that are not done', () => {
    expect(releaseNumbers(['b01'], {})).toEqual({})
  })
})

describe('textBar', () => {
  it('fills in proportion and keeps its width', () => {
    expect(textBar(0, 4)).toBe('░░░░')
    expect(textBar(50, 4)).toBe('██░░')
    expect(textBar(100, 4)).toBe('████')
    expect(textBar(140, 4)).toBe('████')
    expect(textBar(-5, 4)).toBe('░░░░')
  })
})
