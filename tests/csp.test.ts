// The production page only runs the app's own scripts.
import { describe, expect, it } from 'vitest'
import { CSP, csp, inlineAsset } from '../vite.config'

describe('content security policy', () => {
  it('allows no inline or evaluated script', () => {
    const script = CSP.split('; ').find((d) => d.startsWith('script-src'))
    expect(script).toBe("script-src 'self' 'wasm-unsafe-eval'")
    expect(CSP).toContain("object-src 'none'")
  })
  it('is added to the built page only', () => {
    const p = csp()
    expect(p.apply).toBe('build')
    const tags = (p.transformIndexHtml as () => { attrs: Record<string, string> }[])()
    expect(tags.find((t) => t.attrs['http-equiv'] === 'Content-Security-Policy')?.attrs.content).toBe(CSP)
  })
  it('ships fonts as files, since font-src refuses data: URLs', () => {
    expect(CSP).toContain("font-src 'self'")
    expect(inlineAsset('vt323-vietnamese-400-normal.woff2')).toBe(false)
    expect(inlineAsset('logo.svg')).toBeUndefined()
  })
})
