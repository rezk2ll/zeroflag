import type { ReactNode } from 'react'
import { Reveal } from '@/components/Reveal'
import { highlight } from '@/lib/highlight'

const NOWRAP_UP_TO = 28

/** Tiny inline markup for lesson text: **bold**, `code`, {?a hint that opens on a click?}, and blank lines between paragraphs. */
export function inline(text: string): ReactNode[] {
  return text.split(/(\{\?[\s\S]+?\?\}|\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('{?')) return <Reveal key={i}>{inline(part.slice(2, -2))}</Reveal>
    if (part.startsWith('**')) return <strong key={i} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>
    if (part.startsWith('`')) {
      const code = part.slice(1, -1)
      // a short chip stays in one piece; a long one may still wrap, or it would push a phone screen wide
      return (
        <code key={i} className={`rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em] text-primary${code.length <= NOWRAP_UP_TO ? ' whitespace-nowrap' : ''}`}>
          {code}
        </code>
      )
    }
    return part
  })
}

const NUMBERED = /^1\. /

/** "1. ...", "2. ..." lines; a line that does not start with a number belongs to the item above it. */
export function numberedItems(para: string): string[] {
  const items: string[] = []
  for (const line of para.split(/\n/)) {
    const m = line.match(/^\s*\d+\. (.*)$/)
    if (m) items.push(m[1])
    else if (items.length) items[items.length - 1] += ' ' + line.trim()
  }
  return items
}

function paragraphs(text: string, key: number): ReactNode[] {
  return text
    .trim()
    .split(/\n\s*\n/)
    .filter((para) => para.trim())
    .map((para, i) =>
      para.trim().startsWith('- ') ? (
        <ul key={`${key}-${i}`} className="my-3 list-disc space-y-1.5 pl-6">
          {para
            .trim()
            .split(/\n/)
            .map((li, j) => (
              <li key={j}>{inline(li.replace(/^\s*- /, ''))}</li>
            ))}
        </ul>
      ) : NUMBERED.test(para.trim()) ? (
        <ol key={`${key}-${i}`} className="my-3 list-decimal space-y-1.5 pl-6">
          {numberedItems(para.trim()).map((li, j) => (
            <li key={j}>{inline(li)}</li>
          ))}
        </ol>
      ) : (
        <p key={`${key}-${i}`} className="my-3 leading-relaxed first:mt-0 last:mb-0">
          {inline(para.replace(/\n/g, ' '))}
        </p>
      ),
    )
}

/** Lesson text: paragraphs, "- " lists, "1. " numbered lists, and code blocks between lines of three backticks. */
export function Rich({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {/* split() with two groups gives: text, language, code, text, language, code, ... */}
      {text.split(/^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/m).map((part, i, all) =>
        i % 3 === 1 ? null : i % 3 === 2 ? (
          <pre key={i} className="my-3 overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-[13px] leading-relaxed">
            {highlight(part.replace(/\n$/, ''), all[i - 1].trim())}
          </pre>
        ) : (
          paragraphs(part, i)
        ),
      )}
    </div>
  )
}
