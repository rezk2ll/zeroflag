// Release dates and streaks count the student's local day, whatever UTC says.
import { describe, expect, it } from 'vitest'

process.env.TZ = 'America/New_York'
const { localDay } = await import('../src/lib/store')

describe('localDay', () => {
  it('keeps an evening release on the local day', () => {
    const evening = new Date(2026, 11, 14, 21, 0)
    expect(evening.toISOString().slice(0, 10)).toBe('2026-12-15')
    expect(localDay(evening)).toBe('2026-12-14')
  })
  it('pads month and day', () => {
    expect(localDay(new Date(2026, 0, 5, 12))).toBe('2026-01-05')
  })
})
