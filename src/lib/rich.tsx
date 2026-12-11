import type { ReactNode } from 'react'

/** Tiny inline markup for lesson text: **bold**, `code`, and blank lines between paragraphs. */
export function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**')) return <strong key={i} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>
    if (part.startsWith('`'))
      return (
        <code key={i} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em] text-primary">
          {part.slice(1, -1)}
        </code>
      )
    return part
  })
}

export function Rich({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {text
        .trim()
        .split(/\n\s*\n/)
        .map((para, i) =>
          para.trim().startsWith('- ') ? (
            <ul key={i} className="my-3 list-disc space-y-1.5 pl-6">
              {para
                .trim()
                .split(/\n/)
                .map((li, j) => (
                  <li key={j}>{inline(li.replace(/^\s*- /, ''))}</li>
                ))}
            </ul>
          ) : (
            <p key={i} className="my-3 leading-relaxed first:mt-0 last:mb-0">
              {inline(para.replace(/\n/g, ' '))}
            </p>
          ),
        )}
    </div>
  )
}
