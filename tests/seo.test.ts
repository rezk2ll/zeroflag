// The built page carries the course outline as plain HTML, for crawlers that run no script.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import meta from '../src/content/meta.json'
import { titleFor } from '../src/lib/titles'
import { notFoundPage, outline, pages, renderPage, seo, sitemap } from '../vite.config'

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
  it('gives every mission and page its own file, title, description and canonical URL', () => {
    const ps = pages(meta)
    expect(ps.filter((p) => p.path.startsWith('/m/')).length).toBe(meta.flatMap((a) => a.missions).length)
    const home = readFileSync('index.html', 'utf8').replace('<div id="root"></div>', '<div id="root"><main>home</main></div>')
    const b01 = renderPage(home, ps.find((p) => p.path === '/m/b01')!)
    expect(b01).toContain('<title>b01 Bytes don’t lie: Act 0, Boot camp | ZeroFlag</title>')
    expect(b01).toContain('<link rel="canonical" href="https://zeroflag.ferjani.dev/m/b01"')
    expect(b01).toContain('<meta property="og:url" content="https://zeroflag.ferjani.dev/m/b01"')
    expect(b01).toMatch(/<meta name="description" content="Everything in a program is bytes/)
    expect(b01).not.toContain('<main>home</main>')
    expect(sitemap(ps)).toContain('<loc>https://zeroflag.ferjani.dev/m/h04</loc>')
  })
  it('has a not-found page that runs the app, stays out of search and out of the sitemap', () => {
    const home = readFileSync('index.html', 'utf8').replace('<div id="root"></div>', '<div id="root"><main>home</main></div>')
    const html = notFoundPage(home)
    expect(html).toContain('<title>Not found | ZeroFlag</title>')
    expect(html).toContain('<meta name="robots" content="noindex">')
    expect(html).not.toContain('rel="canonical"')
    expect(html).toContain('<script type="module"')
    expect(html).toMatch(/<h1>Nothing at this address<\/h1>/)
    expect(sitemap(pages(meta))).not.toContain('404')
  })
  it('the app retitles the tab on navigation with the title the built page has', () => {
    for (const p of pages(meta)) expect(titleFor(p.path, meta), p.path).toBe(p.title)
    expect(titleFor('/', meta)).toBe(readFileSync('index.html', 'utf8').match(/<title>([^<]*)/)![1])
    expect(titleFor('/m/c06/', meta)).toBe(titleFor('/m/c06', meta))
    expect(titleFor('/m/zz99', meta)).toBe('Not found | ZeroFlag')
  })
  it('fills the root on build only', () => {
    const p = seo()
    expect(p.apply).toBe('build')
    const html = (p.transformIndexHtml as (h: string) => string)('<div id="root"></div>')
    expect(html).toMatch(/^<div id="root"><main><h1>/)
  })
})
