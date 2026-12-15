import { describe, expect, it } from 'vitest'
import { backup, parseSave, readBackup } from '@/lib/store'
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

describe('a progress file', () => {
  const p = parseSave(JSON.stringify({ handle: 'kes', xp: 450, done: { b01: { at: '2026-12-01', hints: 0 }, b02: { at: '2026-12-02', hints: 1 } }, step: { b03: 2 } }))
  it('reads back what it saved', () => {
    const back = readBackup(backup(p))!
    expect(back.handle).toBe('kes')
    expect(back.xp).toBe(450)
    expect(back.done).toEqual(p.done)
    expect(back.step).toEqual({ b03: 2 })
  })
  it('refuses anything that is not a ZeroFlag save, so a wrong file wipes nothing', () => {
    expect(readBackup('{nope')).toBeNull()
    expect(readBackup('[]')).toBeNull()
    expect(readBackup(JSON.stringify({ handle: 'kes', xp: 450, done: {} }))).toBeNull()
    expect(readBackup(JSON.stringify({ app: 'zeroflag', xp: -5, done: {} }))).toBeNull()
    expect(readBackup(JSON.stringify({ app: 'zeroflag', xp: 10, done: 'all' }))).toBeNull()
  })
})
