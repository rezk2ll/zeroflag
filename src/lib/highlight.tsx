import type { ReactNode } from 'react'

/** Colours for the code blocks in lesson text. Small on purpose: comments, strings, numbers and keywords, nothing that needs a parser. */

const words = (s: string) => new Set(s.split(' '))

const PY_STRING = String.raw`(?:[rbfuRBFU]{0,2})(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')`
const C_STRING = String.raw`"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'`
const NUMBER = String.raw`\b(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[uUlLfn]*\b`
const NAME = String.raw`[A-Za-z_$][\w$]*`

type Lang = { comment: string; string: string; keywords: Set<string> }

const LANGS: Record<string, Lang> = {
  python: {
    comment: String.raw`#[^\n]*`,
    string: PY_STRING,
    keywords: words(
      'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield None True False',
    ),
  },
  c: {
    comment: String.raw`\/\/[^\n]*|\/\*[\s\S]*?\*\/|^[ \t]*#[ \t]*\w+`,
    string: C_STRING,
    keywords: words(
      'auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false NULL',
    ),
  },
  js: {
    comment: String.raw`\/\/[^\n]*|\/\*[\s\S]*?\*\/`,
    string: C_STRING + '|`(?:\\\\.|[^`\\\\])*`',
    keywords: words(
      'async await break case catch class const continue default delete do else export extends finally for from function if import in instanceof let new of return static switch throw try typeof var void while yield null undefined true false this',
    ),
  },
}

const CLASS = { comment: 'text-muted-foreground', string: 'text-good', number: 'text-primary', keyword: 'text-call' }

/** The code as plain text and coloured spans. A language we have no rules for comes back unchanged. */
export function highlight(code: string, lang: string): ReactNode[] {
  const rules = LANGS[lang]
  if (!rules) return [code]
  const re = new RegExp(`(${rules.comment})|(${rules.string})|(${NUMBER})|(${NAME})`, 'gm')
  const out: ReactNode[] = []
  let last = 0
  for (const m of code.matchAll(re)) {
    const kind = m[1] !== undefined ? 'comment' : m[2] !== undefined ? 'string' : m[3] !== undefined ? 'number' : rules.keywords.has(m[0]) ? 'keyword' : null
    if (!kind) continue
    if (m.index > last) out.push(code.slice(last, m.index))
    out.push(
      <span key={m.index} className={CLASS[kind]}>
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  if (last < code.length) out.push(code.slice(last))
  return out
}
