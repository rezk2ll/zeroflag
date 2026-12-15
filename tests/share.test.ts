// The last playable mission of an act shows a card to share the act.
import { describe, expect, it } from 'vitest'
import { ACTS } from '@/content/acts'
import { actClosedBy, shareLinks, shareText } from '@/lib/share'

describe('act share card', () => {
  it('belongs to the last playable mission of each act, and to no other', () => {
    expect(actClosedBy('b06')?.no).toBe(0)
    expect(actClosedBy('b05')).toBeUndefined()
    for (const a of ACTS) {
      const last = a.missions.filter((m) => m.status === 'playable').at(-1)
      if (last) expect(actClosedBy(last.id)).toBe(a)
    }
  })
  it('puts the text and the site into each link, encoded', () => {
    const text = shareText({ no: 1, title: 'The classic era' })
    expect(text).toContain('Act 1')
    for (const l of shareLinks(text)) expect(l.href).toContain(encodeURIComponent('https://zeroflag.ferjani.dev'))
    expect(shareLinks(text)[0].href).toContain(encodeURIComponent(text))
  })
})
