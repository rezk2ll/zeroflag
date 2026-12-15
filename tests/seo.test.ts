// The built page carries the course outline as plain HTML, for crawlers that run no script.
import { describe, expect, it } from 'vitest'
import meta from '../src/content/meta.json'
import { outline, seo } from '../vite.config'

describe('crawler outline', () => {
  it('lists every act and mission', () => {
    const html = outline(meta)
    for (const a of meta) {
      expect(html).toContain(`Act ${a.no}:`)
      for (const m of a.missions) expect(html).toContain(`<li>${m.id} `)
    }
  })
  it('escapes markup in the texts', () => {
    const html = outline([{ no: 9, title: 'a<b>', era: 'x & y', blurb: '', missions: [] }])
    expect(html).toContain('a&lt;b&gt;')
    expect(html).toContain('x &amp; y')
  })
  it('fills the root on build only', () => {
    const p = seo()
    expect(p.apply).toBe('build')
    const html = (p.transformIndexHtml as (h: string) => string)('<div id="root"></div>')
    expect(html).toMatch(/^<div id="root"><main><h1>/)
  })
})
