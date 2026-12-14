// Letter keys open the main pages, but never steal a key from a field, a debugger, a dialog or a mission in progress.
import { describe, expect, it } from 'vitest'
import { navTarget } from '../src/lib/navkeys'

const el = (tagName: string, inside: string[] = []) => ({ tagName, closest: (sel: string) => (inside.some((s) => sel.includes(s)) ? {} : null) })
const press = (key: string, target = el('BODY'), mods = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, target, ...mods })

describe('navTarget', () => {
  it('maps the bracketed letters to pages', () => {
    expect(navTarget(press('m'), '/vault')).toBe('/')
    expect(navTarget(press('V'), '/')).toBe('/vault')
    expect(navTarget(press('l'), '/')).toBe('/lab')
    expect(navTarget(press('r'), '/')).toBe('/about')
    expect(navTarget(press('x'), '/')).toBeNull()
  })
  it('leaves typing, shortcuts and key-reading widgets alone', () => {
    expect(navTarget(press('r', el('INPUT')), '/')).toBeNull()
    expect(navTarget(press('r', el('TEXTAREA')), '/')).toBeNull()
    expect(navTarget(press('r', undefined, { ctrlKey: true }), '/')).toBeNull()
    expect(navTarget(press('r', el('BUTTON', ['[data-keys]'])), '/')).toBeNull()
    expect(navTarget(press('r', el('DIV', ['[role="dialog"]'])), '/')).toBeNull()
    expect(navTarget(press('r', el('BUTTON')), '/')).toBe('/about')
  })
  it('is off inside a mission, where a stray key would lose the step', () => {
    expect(navTarget(press('r'), '/m/c02')).toBeNull()
    expect(navTarget(press('r', el('BUTTON')), '/m/c02')).toBeNull()
  })
})
