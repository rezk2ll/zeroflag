// Both palettes keep text readable on the backgrounds it sits on (WCAG AA, 4.5:1), and the look settings land on <html>.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { applyLook } from '../src/lib/look'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
const block = (selector: string) => {
  const at = css.indexOf(`${selector} {`)
  if (at < 0) throw new Error(`no ${selector} block`)
  return css.slice(at, css.indexOf('}', at))
}
const token = (body: string, name: string) => {
  const m = body.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))
  if (!m) throw new Error(`--${name} is not a hex colour`)
  return m[1]
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const mix = (fg: string, bg: string, a: number) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(fg.slice(i, i + 2), 16) * a + parseInt(bg.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('')

const pairs: [string, string][] = [
  ['foreground', 'background'],
  ['heading', 'background'],
  ['muted-foreground', 'background'],
  ['muted-foreground', 'muted'],
  ['card-foreground', 'card'],
  ['popover-foreground', 'popover'],
  ['primary-foreground', 'primary'],
  ['primary', 'background'],
  ['good', 'background'],
  ['destructive', 'background'],
  ['accent-foreground', 'accent'],
  // the debugger's code colours sit on the card
  ['call', 'card'],
  ['good', 'card'],
  ['primary', 'card'],
  ['destructive', 'card'],
]

describe.each([':root', '.light'])('%s palette', (selector) => {
  const body = block(selector)
  it.each(pairs)('%s on %s reads at 4.5:1 or more', (fg, bg) => {
    expect(contrast(token(body, fg), token(body, bg))).toBeGreaterThanOrEqual(4.5)
  })
  it('primary reads on its own 10% tint, the row that is up next', () => {
    const primary = token(body, 'primary')
    expect(contrast(primary, mix(primary, token(body, 'background'), 0.1))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('applyLook', () => {
  const html = () => {
    const on = new Set<string>()
    return { on, toggle: (n: string, v: boolean) => (v ? on.add(n) : on.delete(n)) }
  }
  it('is dark unless light is chosen', () => {
    const c = html()
    applyLook({ focus: false, calm: false, bigText: false, light: false }, c)
    expect([...c.on]).toEqual(['dark'])
    applyLook({ focus: false, calm: true, bigText: true, light: true }, c)
    expect([...c.on].sort()).toEqual(['big', 'calm', 'light'])
  })
})
