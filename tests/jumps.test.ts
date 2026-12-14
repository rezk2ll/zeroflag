// The arrow gutter draws each on-screen jump from its source to its target, nested so arrows never cross.
import { describe, expect, it } from 'vitest'
import { jumpGutter, type Row } from '../src/lib/jumps'

const row = (addr: number, target: number | null = null, flow = 'next'): Row => ({ addr, target, flow })
const draw = (rows: Row[], hot: number | null = null, lanes = 2) => jumpGutter(rows, hot, lanes).map((r) => r.map((c) => c.ch).join(''))

describe('jumpGutter', () => {
  it('draws a forward jump from source to target', () => {
    expect(draw([row(1, 3, 'jcc'), row(2), row(3)])).toEqual([' ┌──', ' │  ', ' └─►'])
  })
  it('points the head at the target on a backward jump', () => {
    expect(draw([row(1), row(2, 1, 'jmp')])).toEqual([' ┌─►', ' └──'])
  })
  it('puts the longer of two overlapping jumps on the outer lane', () => {
    expect(draw([row(1, 4, 'jmp'), row(2, 3, 'jcc'), row(3), row(4)])).toEqual(['┌───', '│┌──', '│└─►', '└──►'])
  })
  it('keeps the head and corner of a jump that lands on another jump', () => {
    expect(draw([row(1, 3, 'jcc'), row(2), row(3, 6, 'jmp'), row(4), row(5), row(6)])).toEqual([' ┌──', ' │  ', '┌┴─►', '│   ', '│   ', '└──►'])
  })
  it('keeps the inner corner when two jumps share a target', () => {
    expect(draw([row(1, 4, 'jcc'), row(2, 4, 'jcc'), row(3), row(4)])).toEqual(['┌───', '│┌──', '││  ', '└┴─►'])
  })
  it('always gives the jump about to be taken a lane, even when the lanes are full', () => {
    const g = jumpGutter([row(1, 2, 'jmp'), row(2), row(3, 1, 'jmp')], 3, 1)
    expect(g.map((r) => r.map((c) => c.ch).join(''))).toEqual(['┌─►', '│  ', '└──'])
    expect(g[2][0].hot).toBe(true)
  })
  it('ignores calls and jumps that leave the screen', () => {
    expect(draw([row(1, 2, 'call'), row(2, 99, 'jmp')])).toEqual(['    ', '    '])
  })
  it('marks only the jump about to be taken as hot', () => {
    const g = jumpGutter([row(1, 2, 'jcc'), row(2), row(3, 1, 'jmp')], 1, 2)
    expect(g[0][1].hot).toBe(true)
    expect(g[2][0].hot).toBe(false)
  })
  it('drops arrows past the last lane', () => {
    expect(draw([row(1, 2, 'jmp'), row(2), row(3, 1, 'jmp')], null, 1)).toEqual(['┌──', '└─►', '   '])
  })
})
