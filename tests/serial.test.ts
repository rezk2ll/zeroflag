// A serial step accepts exactly what the real target accepts, capitals included.
import { describe, expect, it } from 'vitest'
import { PLAYABLE } from '@/content/curriculum'
import { serialMatches } from '@/lib/serial'
import type { Step } from '@/content/types'

type Serial = Extract<Step, { kind: 'serial' }>
const serialSteps = PLAYABLE.flatMap((m) => m.steps!.filter((s): s is Serial => s.kind === 'serial').map((s) => ({ id: m.id, s })))

describe('serial steps', () => {
  it('ignore case only where the target compares case-insensitively', () => {
    // d02 weekplanner64 and d03 timeclock64 upper-case the serial, d06 relay64 and s10 buttonsmith64 use lstrcmpiA,
    // the rest parse hex digits of either case (sscanf %X, strtoul, or their own hex reader)
    expect(serialSteps.filter(({ s }) => s.ignoreCase).map(({ id }) => id).sort()).toEqual(
      ['d02', 'd03', 'd06', 'd07', 'm01', 'm03', 'm04', 'm05', 'm07', 'm08', 'm12', 's01', 's02', 's10', 's14', 's15'],
    )
  })

  it('refuse a lower-cased serial when the target is case-sensitive', () => {
    for (const { id, s } of serialSteps) {
      for (const n of s.names.map((n) => (n === '@handle' ? 'kestrel' : n))) {
        const want = s.serialFor(n)
        expect(serialMatches(s, n, `  ${want} `), `${id} ${n}`).toBe(true)
        if (want.toLowerCase() !== want) expect(serialMatches(s, n, want.toLowerCase()), `${id} ${n}`).toBe(!!s.ignoreCase)
      }
    }
  })
})
