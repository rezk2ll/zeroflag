import { describe, expect, it } from 'vitest'
import { ACTS as META, nextMission, unlocked } from '@/content/acts'
import { ACTS } from '@/content/curriculum'

describe('meta.json', () => {
  it('matches the curriculum without steps (run `npm run meta` after editing a mission)', () => {
    expect(META).toEqual(JSON.parse(JSON.stringify(ACTS, (k, v) => (k === 'steps' ? undefined : v))))
  })
  it('opens missions in play order', () => {
    expect(unlocked('b01', {})).toBe(true)
    expect(unlocked('b02', {})).toBe(false)
    expect(unlocked('b02', { b01: true })).toBe(true)
    expect(nextMission('b01')?.id).toBe('b02')
  })
  it('opens the first mission of each act, and nothing unplayable', () => {
    for (const a of META) expect(unlocked(a.missions.find((m) => m.status === 'playable')!.id, {})).toBe(true)
    expect(unlocked('nope', {})).toBe(false)
  })
})
