import { describe, expect, it } from 'vitest'
import { ACTS as META, nextMission, unlocked } from '@/content/acts'
import { ACTS } from '@/content/curriculum'
import files from '@/content/files.json'
import { loadMission, missionsOf } from '@/content/load'

describe('meta.json', () => {
  it('matches the curriculum without steps (run `npm run meta` after editing a mission)', () => {
    expect(META).toEqual(JSON.parse(JSON.stringify(ACTS, (k, v) => (k === 'steps' ? undefined : v))))
  })
  it('files.json names the file of every mission (run `npm run meta` after adding one)', () => {
    const mods = import.meta.glob<Record<string, unknown>>('../src/content/missions/*.ts', { eager: true })
    const want: Record<string, string> = {}
    for (const [path, mod] of Object.entries(mods)) for (const m of missionsOf(mod)) want[m.id] = path.split('/').pop()!.slice(0, -3)
    expect(files).toEqual(want)
    expect(Object.keys(files).sort()).toEqual(META.flatMap((a) => a.missions.map((m) => m.id)).sort())
  })
  it('loads one mission with its steps, and nothing for an unknown id', async () => {
    expect((await loadMission('c06'))?.steps.length).toBeGreaterThan(3)
    expect(await loadMission('zz99')).toBeUndefined()
  })
  it('opens missions in play order', () => {
    expect(unlocked('b01', {})).toBe(true)
    expect(unlocked('b02', {})).toBe(false)
    expect(unlocked('b02', { b01: true })).toBe(true)
    expect(nextMission('b01')?.id).toBe('b02')
  })
  it('opens an act only after the last mission of the one before, and nothing unplayable', () => {
    const [boot, classic] = META
    const first = classic.missions[0].id
    expect(unlocked(first, {})).toBe(false)
    expect(unlocked(first, { [boot.missions.at(-1)!.id]: true })).toBe(true)
    expect(unlocked('nope', {})).toBe(false)
  })
})
