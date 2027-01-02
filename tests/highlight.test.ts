// Colours on the code blocks in lesson text: nothing may be lost or reordered, and the right pieces get the right colour.
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactElement, ReactNode } from 'react'
import { highlight } from '@/lib/highlight'

type Piece = [kind: string, text: string]
const pieces = (nodes: ReactNode[]): Piece[] =>
  nodes.map((n) => (typeof n === 'string' ? ['plain', n] : [(n as ReactElement<{ className: string; children: string }>).props.className, (n as ReactElement<{ children: string }>).props.children]))
const text = (nodes: ReactNode[]) => pieces(nodes).map((p) => p[1]).join('')
const coloured = (code: string, lang: string) => pieces(highlight(code, lang)).filter((p) => p[0] !== 'plain')

describe('code block colours', () => {
  it('keeps every character of every code block in every mission', () => {
    const dir = join(__dirname, '..', 'src', 'content', 'missions')
    let blocks = 0
    for (const f of readdirSync(dir)) {
      const src = readFileSync(join(dir, f), 'utf8').replaceAll('\\`', '`')
      for (const m of src.matchAll(/^```(python|c|js)\n([\s\S]*?)^```[ \t]*$/gm)) {
        blocks++
        expect(text(highlight(m[2], m[1]))).toBe(m[2])
      }
    }
    expect(blocks).toBeGreaterThan(40)
  })
  it('colours Python', () => {
    expect(coloured("for f in (a, b):  # both\n    x = bytes.fromhex('74 64') + 0x40", 'python')).toEqual([
      ['text-call', 'for'],
      ['text-call', 'in'],
      ['text-muted-foreground', '# both'],
      ['text-good', "'74 64'"],
      ['text-primary', '0x40'],
    ])
  })
  it('leaves a # inside a string alone, and a keyword inside a longer name', () => {
    expect(coloured("print('[#] import done', format_in)", 'python')).toEqual([['text-good', "'[#] import done'"]])
  })
  it('takes a b or f in front of a Python string as part of it', () => {
    expect(coloured("k = b'\\x90' ; s = f\"{k}\"", 'python')).toEqual([
      ['text-good', "b'\\x90'"],
      ['text-good', 'f"{k}"'],
    ])
  })
  it('colours C, with // and /* */ comments and #include', () => {
    expect(coloured('#include <windows.h>\nunsigned x = 0x1505; // seed\n/* two\nlines */ return "a//b";', 'c')).toEqual([
      ['text-muted-foreground', '#include'],
      ['text-call', 'unsigned'],
      ['text-primary', '0x1505'],
      ['text-muted-foreground', '// seed'],
      ['text-muted-foreground', '/* two\nlines */'],
      ['text-call', 'return'],
      ['text-good', '"a//b"'],
    ])
  })
  it('leaves a block with no language, or one we have no rules for, as it is', () => {
    expect(highlight('mov eax, 1 ; for', '')).toEqual(['mov eax, 1 ; for'])
    expect(highlight('for x in y', 'asm')).toEqual(['for x in y'])
  })
})
