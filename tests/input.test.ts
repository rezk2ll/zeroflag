// Answer boxes take opcodes, hex and serials: phone keyboards must leave them as typed.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Input } from '@/components/ui/input'

describe('Input', () => {
  it('turns off autocorrect, capitalisation, autocomplete and spellcheck', () => {
    const html = renderToStaticMarkup(createElement(Input))
    for (const a of ['autoCapitalize="off"', 'autoCorrect="off"', 'autoComplete="off"', 'spellCheck="false"']) expect(html).toContain(a)
  })
  it('lets a box that wants them back say so', () => {
    expect(renderToStaticMarkup(createElement(Input, { autoComplete: 'nickname' }))).toContain('autoComplete="nickname"')
  })
})
